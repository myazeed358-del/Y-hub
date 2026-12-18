// @vitest-environment node
import {beforeEach,expect,it,vi} from 'vitest';
import {createRecordingDownloader,createRecordingFileDownloader,createRecordingViewer,RECORDING_DOWNLOAD_LIMIT} from './downloadTransport';
const id='22222222-2222-4222-8222-222222222222',endpoint='https://isolated.test/functions/v1/recording-access';
const representation='b'.repeat(43),content=new Uint8Array([1,2,3,4,5,6,7,8]);
let clock:number,issued:number,identity:string,size:string,scope:string,expiry:number,range:number;
let amend:(response:Response,init:RequestInit)=>Response;
const fetcher=vi.fn<typeof fetch>(),session=vi.fn(),progress=vi.fn();
const json=(value:unknown,status=200)=>new Response(JSON.stringify(value),{status});
const run=(signal=new AbortController().signal)=>createRecordingDownloader({endpoint,anonKey:'public-test',fetcher,session,now:()=>clock})(id,signal,progress);
beforeEach(()=>{
 clock=Date.parse('2026-12-16T00:00:00Z');issued=0;identity='user-a';size='8';scope=representation;expiry=30000;range=3;amend=r=>r;
 session.mockReset().mockImplementation(async()=>({user:identity,token:'session'}));progress.mockReset();fetcher.mockReset();
 fetcher.mockImplementation(async(input,init={})=>{
  if(init.method==='POST'){issued++;return json({ticket:`ticket${issued}.signature`,representation:scope,bytes:size,max_range_bytes:range,expires_at:new Date(clock+expiry).toISOString()});}
  const match=/bytes=(\d+)-(\d+)/.exec(new Headers(init.headers).get('Range')!)!;
  const start=Number(match[1]),end=Number(match[2]);
  return amend(new Response(content.slice(start,end+1),{status:206,headers:{'Content-Type':'video/mp4','Content-Length':String(end-start+1),'Content-Range':`bytes ${start}-${end}/${size}`,'X-Recording-Representation':scope}}),init);
 });
});
it('assembles exact contiguous ranges and reauthorizes before returning a complete Blob',async()=>{
 const blob=await run();expect(blob.type).toBe('video/mp4');expect(new Uint8Array(await blob.arrayBuffer())).toEqual(content);
 expect(issued).toBe(2);expect(progress.mock.calls.map(([p])=>p.received)).toEqual([0,3,6,8]);
 const requests=fetcher.mock.calls;
 expect(requests.filter(([,i])=>i?.method!=='POST').map(([,i])=>new Headers(i?.headers).get('Range'))).toEqual(['bytes=0-2','bytes=3-5','bytes=6-7']);
 for(const [url,init] of requests){expect(String(url)).not.toContain('session');expect(init).toMatchObject({redirect:'error',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer'});expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer session');if(init?.method==='POST')expect(JSON.parse(String(init.body))).toEqual({recording:id,download:true});}
});
it('renews proactively while retaining the original representation and offset',async()=>{
 amend=r=>{clock+=21000;return r;};await run();expect(issued).toBe(4);
 expect(fetcher.mock.calls.filter(([,i])=>i?.method!=='POST').map(([u])=>String(u).split('ticket=')[1])).toEqual(['ticket1.signature','ticket2.signature','ticket3.signature']);
});
it('renews once when a ticket expires in transit without appending the failed range',async()=>{
 let expired=false;amend=r=>{if(!expired){expired=true;return json({},401);}return r;};const blob=await run();expect(blob.size).toBe(8);expect(issued).toBe(3);expect(progress).toHaveBeenCalledTimes(4);
});
it('does not loop on repeated 401 and never retries denied/conflicting/failed ranges',async()=>{
 amend=()=>json({},401);await expect(run()).rejects.toThrow();expect(issued).toBe(2);expect(fetcher).toHaveBeenCalledTimes(4);
 for(const status of [403,409,416,500,503]){fetcher.mockClear();issued=0;amend=()=>json({},status);await expect(run()).rejects.toThrow();expect(fetcher).toHaveBeenCalledTimes(2);}
});
it.each(['scope','size','identity'])('discards accumulated bytes when %s changes on renewal',async change=>{
 amend=r=>{clock+=21000;if(change==='scope')scope='c'.repeat(43);if(change==='size')size='9';if(change==='identity')identity='user-b';return r;};
 await expect(run()).rejects.toMatchObject({code:'changed'});expect(progress).toHaveBeenCalledTimes(2);
});
it('denies changed policy at final reauthorization even after all ranges arrive',async()=>{
 const implementation=fetcher.getMockImplementation()!;fetcher.mockImplementation(async(u,i)=>i?.method==='POST'&&issued===1?json({},403):implementation(u,i));
 await expect(run()).rejects.toThrow();expect(progress).toHaveBeenLastCalledWith({received:8,total:8});
});
it('denies changed binding at final reauthorization',async()=>{
 amend=r=>{if(r.headers.get('Content-Range')==='bytes 6-7/8')scope='c'.repeat(43);return r;};await expect(run()).rejects.toMatchObject({code:'changed'});
});
it('rejects oversize files before requesting any media',async()=>{
 size=String(RECORDING_DOWNLOAD_LIMIT+1);await expect(run()).rejects.toMatchObject({code:'too_large'});expect(fetcher).toHaveBeenCalledTimes(1);
});
it.each(['0','-1','08','8\n','9007199254740992','not-a-size'])('rejects invalid metadata size %j',async value=>{size=value;await expect(run()).rejects.toThrow();expect(fetcher).toHaveBeenCalledTimes(1);});
it.each([0,-1,1048577,1.5])('rejects unsafe server range limit %s',async value=>{range=value;await expect(run()).rejects.toThrow();});
it('rejects expired tickets and does not download when logged out',async()=>{
 expiry=4000;await expect(run()).rejects.toThrow();expect(fetcher).toHaveBeenCalledTimes(1);
 fetcher.mockClear();session.mockResolvedValue(null);await expect(run()).rejects.toThrow();expect(fetcher).not.toHaveBeenCalled();
});
it.each([
 ['Content-Range','bytes 1-3/8'],['Content-Range','bytes 0-2/9'],['Content-Range','bytes 0-1/8'],
 ['Content-Length','2'],['Content-Type','text/html'],['X-Recording-Representation','c'.repeat(43)],
])('rejects mismatched response header %s=%s',async(name,value)=>{
 amend=r=>{r.headers.set(name,value);return r;};await expect(run()).rejects.toThrow();expect(progress).toHaveBeenCalledTimes(1);
});
it.each([2,4])('rejects truncated/oversized body %s and publishes no partial Blob',async length=>{
 amend=r=>new Response(new Uint8Array(length),{status:206,headers:r.headers});await expect(run()).rejects.toThrow();expect(progress).toHaveBeenCalledTimes(1);
});
it('rejects full-file responses and malformed or oversized ticket bodies',async()=>{
 amend=()=>new Response(content);await expect(run()).rejects.toThrow();
 for(const body of ['{',JSON.stringify({ticket:'https://foreign.test'}),'x'.repeat(4097)]){fetcher.mockResolvedValue(new Response(body));await expect(run()).rejects.toThrow();}
});
it('cancels a stalled stream, discards earlier parts and releases the body reader',async()=>{
 const abort=new AbortController(),cancel=vi.fn();let second!:()=>void;const ready=new Promise<void>(r=>{second=r;});let calls=0;
 amend=r=>{if(++calls!==2)return r;second();return new Response(new ReadableStream({cancel}),{status:206,headers:r.headers});};
 const promise=run(abort.signal);await ready;abort.abort();await expect(promise).rejects.toMatchObject({name:'AbortError'});expect(cancel).toHaveBeenCalledTimes(1);expect(progress.mock.calls.map(([p])=>p.received)).toEqual([0,3]);
});
it('cancels before authentication and when a pending session resolves after cancellation',async()=>{
 const abort=new AbortController();abort.abort();await expect(run(abort.signal)).rejects.toThrow();expect(session).not.toHaveBeenCalled();
 const next=new AbortController();session.mockImplementation(async()=>{next.abort();return {user:identity,token:'session'};});await expect(run(next.signal)).rejects.toThrow();expect(fetcher).not.toHaveBeenCalled();
});
it('propagates transport timeouts without retrying',async()=>{
 // Native AbortSignal.timeout is observed through the signal passed to transport;
 // no fake timer assumption is made about the browser implementation.
 fetcher.mockImplementation(async(_u,init)=>{expect(init?.signal).toBeInstanceOf(AbortSignal);throw new DOMException('Timed out','TimeoutError');});
 await expect(run()).rejects.toMatchObject({name:'TimeoutError'});expect(fetcher).toHaveBeenCalledTimes(1);
});
it('never forwards credentials to an invalid or redirected endpoint',async()=>{
 for(const invalid of ['http://isolated.test/functions/v1/recording-access',endpoint+'?token=x','https://x:y@isolated.test/functions/v1/recording-access','https://isolated.test/foreign'])await expect(createRecordingDownloader({endpoint:invalid,anonKey:'public',session,fetcher})(id,new AbortController().signal)).rejects.toThrow();
 expect(fetcher).not.toHaveBeenCalled();
 fetcher.mockResolvedValue(new Response(null,{status:302,headers:{Location:'https://foreign.test'}}));await expect(run()).rejects.toThrow();expect(fetcher).toHaveBeenCalledTimes(1);
});
const view=(signal=new AbortController().signal)=>createRecordingViewer({endpoint,anonKey:'public-test',fetcher,session,now:()=>clock})(id,signal,progress);
it('uses only view permission for media assembly and later checks, without requesting more bytes',async()=>{
 const result=await view();expect(new Uint8Array(await result.blob.arrayBuffer())).toEqual(content);fetcher.mockClear();clock+=20*60*1000;await result.authorize();
 expect(fetcher).toHaveBeenCalledTimes(1);expect(fetcher.mock.calls[0][1]?.method).toBe('POST');expect(JSON.parse(String(fetcher.mock.calls[0][1]?.body))).toEqual({recording:id,download:false});
});
it('never requests download permission for the initial player load or renewal',async()=>{
 amend=r=>{clock+=21000;return r;};await view();
 for(const [,init] of fetcher.mock.calls.filter(([,i])=>i?.method==='POST'))expect(JSON.parse(String(init?.body))).toEqual({recording:id,download:false});
});
it.each(['scope','size','identity','denied'])('rejects a retained player when %s changes after assembly',async change=>{
 const result=await view();if(change==='scope')scope='c'.repeat(43);if(change==='size')size='9';if(change==='identity')identity='user-b';if(change==='denied')fetcher.mockResolvedValue(json({},403));
 await expect(result.authorize()).rejects.toThrow();
});
it('rejects later player checks after its caller cancels without contacting the gateway',async()=>{
 const abort=new AbortController(),result=await view(abort.signal);abort.abort();fetcher.mockClear();await expect(result.authorize()).rejects.toThrow();expect(fetcher).not.toHaveBeenCalled();
});
it('does not reuse an expired assembly deadline for later player authorization',async()=>{
 const assembly=new AbortController();const timeout=vi.spyOn(AbortSignal,'timeout').mockImplementation(ms=>ms===15*60*1000?assembly.signal:new AbortController().signal);
 try{const result=await view();assembly.abort();await expect(result.authorize()).resolves.toBeUndefined();}finally{timeout.mockRestore();}
});
function stagedFile(){
 const writes:number[][]=[];
 const file={write:vi.fn(async(bytes:Uint8Array)=>{writes.push([...bytes]);}),close:vi.fn(),abort:vi.fn(async()=>{})};
 const createWritable=vi.fn(async()=>file);
 const commit=vi.fn();
 const start=(signal=new AbortController().signal)=>createRecordingFileDownloader({endpoint,anonKey:'public',fetcher,session,now:()=>clock})(id,signal,progress,{createWritable} as unknown as FileSystemFileHandle,commit);
 return {writes,file,start,commit,createWritable};
}
it('stages one verified range at a time and commits after final download authorization',async()=>{
 const f=stagedFile();f.file.close.mockImplementation(async()=>{expect(issued).toBe(2);expect(f.commit).toHaveBeenCalledOnce();});
 await f.start();expect(f.writes).toEqual([[1,2,3],[4,5,6],[7,8]]);
 expect(f.createWritable).toHaveBeenCalledWith({keepExistingData:false});expect(f.file.close).toHaveBeenCalledOnce();expect(f.file.abort).not.toHaveBeenCalled();
});
it('stops fetching ranges while the previous disk write is outstanding',async()=>{
 const f=stagedFile();let release!:()=>void;
 f.file.write.mockImplementationOnce(()=>new Promise<void>(resolve=>{release=resolve;}));
 const pending=f.start();await vi.waitFor(()=>expect(f.file.write).toHaveBeenCalledOnce());
 expect(fetcher).toHaveBeenCalledTimes(2);release();await pending;expect(f.file.close).toHaveBeenCalledOnce();
});
it.each(['denied','version','disk_full','commit_failed'])('discards staged writes on %s',async why=>{
 const f=stagedFile();
 f.file.write.mockImplementation(async bytes=>{
  if(why==='disk_full')throw new Error('disk full');
  if(bytes.at(-1)===8){if(why==='denied')fetcher.mockResolvedValue(json({},403));if(why==='version')scope='c'.repeat(43);}
 });
 if(why==='commit_failed')f.file.close.mockRejectedValue(new Error('cannot commit'));
 await expect(f.start()).rejects.toThrow();expect(f.file.abort).toHaveBeenCalledOnce();expect(f.commit).toHaveBeenCalledTimes(why==='commit_failed'?1:0);
});
it('cancels during final session lookup even when Auth never resolves',async()=>{
 const f=stagedFile(),abort=new AbortController();
 f.file.write.mockImplementation(async bytes=>{if(bytes.at(-1)===8)session.mockImplementation(()=>new Promise(()=>{}));});
 const pending=f.start(abort.signal);await vi.waitFor(()=>expect(session).toHaveBeenCalledTimes(5));abort.abort();
 await expect(pending).rejects.toThrow();expect(f.file.abort).toHaveBeenCalledOnce();expect(f.file.close).not.toHaveBeenCalled();
});
it('rejects files above the verified upload limit without opening the destination',async()=>{
 size='5000000001';const f=stagedFile();await expect(f.start()).rejects.toMatchObject({code:'too_large'});expect(f.createWritable).not.toHaveBeenCalled();
});
