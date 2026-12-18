// @vitest-environment node
import {expect,it} from 'vitest';
import {createRecordingHandler,type RecordingEnvironment} from './handler';
import {createRecordingDownloader,createRecordingViewer} from '../../../src/features/online-lectures/recordings/downloadTransport';
const id='22222222-2222-4222-8222-222222222222',user='11111111-1111-4111-8111-111111111111';
const env:RecordingEnvironment={enabled:true,supabaseUrl:'https://isolated.test',anonKey:'public',serviceKey:'private-service',ticketSecret:'a-dedicated-secret-at-least-thirty-two-characters',bucket:'lecture-recordings',origins:['https://app.test']};
const endpoint=env.supabaseUrl+'/functions/v1/recording-access';
it.each([...([true,false].flatMap(download=>['success','withdrawal','revision'].map(outcome=>({download,outcome})))),{download:false,outcome:'later-withdrawal'},{download:false,outcome:'later-revision'}])('runs browser transport against real gateway logic: $download / $outcome',async({download,outcome})=>{
 let clock=Date.parse('2026-12-16T00:00:00Z'),allowed=true,catalogRevision=1,gets=0;
 const bytes=new Uint8Array(1048576+17);bytes.fill(3);bytes[bytes.length-1]=9;
 const binding=()=>({id,revision:2,catalog_revision:catalogRevision,bucket:env.bucket,object_key:`verified/${id}/${'a'.repeat(64)}.mp4`,bytes:String(bytes.length),sha256:'a'.repeat(64),object_id:user,version_id:id,etag:'"stored"'});
 const json=(v:unknown)=>new Response(JSON.stringify(v));
 const upstream:typeof fetch=async(input,init)=>{
  const url=String(input),b=binding();
  if(url.endsWith('/auth/v1/user'))return json({id:user});
  if(url.endsWith('/lecture_recording_delivery')){expect(JSON.parse(String(init?.body))).toEqual({p_recording:id,p_user:user,p_download:download});return json(allowed?b:null);}
  if(url.includes('/bucket/'))return json({id:env.bucket,public:false,versioning_status:'ENABLED'});
  if(url.includes('/object/info/'))return json({id:b.object_id,version:b.version_id,name:b.object_key,bucket_id:env.bucket,size:bytes.length,content_type:'video/mp4',is_versioned:true,is_delete_marker:false});
  if(url.includes('/object/')){
   expect(new URL(url).searchParams.get('versionId')).toBe(id);expect(new Headers(init?.headers).get('If-Match')).toBe('"stored"');
   const [,start,end]=/bytes=(\d+)-(\d+)/.exec(new Headers(init?.headers).get('Range')!)!;
   return new Response(bytes.slice(Number(start),Number(end)+1),{status:206,headers:{'Content-Type':'video/mp4','Content-Length':String(Number(end)-Number(start)+1),'Content-Range':`bytes ${start}-${end}/${bytes.length}`,ETag:'"stored"'}});
  }
  throw new Error('Unexpected request');
 };
 const handler=createRecordingHandler(env,upstream,()=>clock);
 const fetcher:typeof fetch=async(input,init)=>{
  const headers=new Headers(init?.headers);headers.set('Origin','https://app.test');
  const response=await handler(new Request(String(input),{...init,headers}));
  if(init?.method!=='POST'&&response.status===206){
   gets++;expect(response.headers.get('Access-Control-Expose-Headers')).toContain('X-Recording-Representation');
   clock+=21000;if(outcome==='withdrawal')allowed=false;if(outcome==='revision')catalogRevision++;
  }
  return response;
 };
 const promise=(download?createRecordingDownloader:createRecordingViewer)({endpoint,anonKey:'public',fetcher,session:async()=>({user,token:'test-session'}),now:()=>clock})(id,new AbortController().signal);
 if(outcome==='success'||outcome.startsWith('later-')){const result=await promise,blob=result instanceof Blob?result:result.blob;expect(Buffer.from(await blob.arrayBuffer()).equals(Buffer.from(bytes))).toBe(true);expect(gets).toBe(2);if(!(result instanceof Blob)){if(outcome==='later-withdrawal')allowed=false;if(outcome==='later-revision')catalogRevision++;if(outcome==='success')await expect(result.authorize()).resolves.toBeUndefined();else await expect(result.authorize()).rejects.toThrow();expect(gets).toBe(2);}}
 else{await expect(promise).rejects.toThrow();expect(gets).toBe(1);}
});
