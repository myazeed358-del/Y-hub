// @vitest-environment node
import {beforeEach,expect,it,vi} from 'vitest';
import {createRecordingCommandHandler} from './handler';
const id='11111111-1111-4111-8111-111111111111',lecture='22222222-2222-4222-8222-222222222222';
const env={enabled:true,supabaseUrl:'https://db.test',anonKey:'public',serviceKey:'private-service',origins:['https://app.test'],provider:{enabled:true,url:'wss://media.test',apiKey:'test',apiSecret:'test'.repeat(10),s3:{endpoint:'',region:'',accessKey:'',secret:''}}};
const fetcher=vi.fn<typeof fetch>(),start=vi.fn(),stop=vi.fn();
const provider={start,stop,status:vi.fn(),findByOutput:vi.fn()};
const job={id,lecture,state:'start_queued',revision:0,provider_state:null};
const response=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status});
const request=(body:unknown={action:'start',lecture,request_id:id},headers:Record<string,string>={Authorization:'Bearer user-token',Origin:'https://app.test'})=>new Request('https://edge.test',{method:'POST',headers,body:JSON.stringify(body)});
const handler=()=>createRecordingCommandHandler(env,fetcher,provider);
beforeEach(()=>{vi.resetAllMocks();start.mockResolvedValue({id:'EG_test',room:'yhub-lecture-'+lecture,state:'active'});stop.mockResolvedValue({id:'EG_test',room:'yhub-lecture-'+lecture,state:'ending'});
 fetcher.mockImplementation(async(url)=>{
 if(String(url).endsWith('/user'))return response({id});
 if(String(url).includes('request_recording'))return response(job);
 if(String(url).endsWith('claim_recording_command'))return response({id,lecture,action:'start',token:id,provider_id:'EG_test'});
 return response({...job,state:'submitted',revision:2,dispatch_token:'must-not-leak'});
 });
});
it('reserves with caller JWT and dispatches with server credentials, returning only public fields',async()=>{
 const result=await handler()(request());expect(result.status).toBe(200);expect(start).toHaveBeenCalledOnce();expect(await result.text()).not.toContain('must-not-leak');
 expect(new Headers(fetcher.mock.calls[1][1]?.headers).get('Authorization')).toBe('Bearer user-token');expect(new Headers(fetcher.mock.calls[2][1]?.headers).get('Authorization')).toBe('Bearer private-service');expect(result.headers.get('cache-control')).toContain('no-store');
});
it('does not call upstream when disabled or origin is untrusted',async()=>{
 expect((await createRecordingCommandHandler({...env,enabled:false},fetcher,provider)(request())).status).toBe(503);
 expect((await handler()(request({}, {Origin:'https://foreign.test'}))).status).toBe(403);expect(fetcher).not.toHaveBeenCalled();
});
it('requires verified Auth before any reservation',async()=>{
 expect((await handler()(request({},{}))).status).toBe(401);expect(fetcher).not.toHaveBeenCalled();fetcher.mockResolvedValue(response({message:'private'},401));expect((await handler()(request())).status).toBe(401);expect(start).not.toHaveBeenCalled();expect(fetcher).toHaveBeenCalledOnce();
});
it.each([403,409])('propagates reservation denial %s without dispatch or secrets',async status=>{
 fetcher.mockResolvedValueOnce(response({id})).mockResolvedValueOnce(response({message:'private-service'},status));const result=await handler()(request());expect(result.status).toBe(status);expect(await result.text()).not.toContain('private-service');expect(start).not.toHaveBeenCalled();expect(fetcher).toHaveBeenCalledTimes(2);
});
it('does not expose reconciliation or accept caller-supplied provider identities',async()=>{
 for(const body of [{action:'reconcile',id},{action:'stop',id,revision:1,provider_id:'EG_fake'},{action:'start',lecture,request_id:id,user:id}])expect((await handler()(request(body))).status).toBe(400);
 expect(start).not.toHaveBeenCalled();expect(stop).not.toHaveBeenCalled();
});
it('rejects oversized bodies before reservation',async()=>{
 expect((await handler()(request({padding:'x'.repeat(3000)}))).status).toBe(413);expect(fetcher).toHaveBeenCalledOnce();
});
it('does not retry provider mutation after lost acknowledgement',async()=>{
 fetcher.mockImplementationOnce(async()=>response({id})).mockImplementationOnce(async()=>response(job)).mockImplementationOnce(async()=>response({id,lecture,action:'start',token:id,provider_id:null})).mockRejectedValueOnce(new Error('private-service'));
 const result=await handler()(request());expect(result.status).toBe(503);expect(start).toHaveBeenCalledOnce();expect(await result.text()).not.toContain('private-service');
});
it('supports stop with revision and reserved provider identity',async()=>{
 fetcher.mockResolvedValueOnce(response({id})).mockResolvedValueOnce(response({...job,state:'stop_queued'})).mockResolvedValueOnce(response({id,lecture,action:'stop',token:id,provider_id:'EG_test'})).mockResolvedValueOnce(response({...job,state:'submitted'}));
 expect((await handler()(request({action:'stop',id,revision:3}))).status).toBe(200);expect(stop).toHaveBeenCalledWith(lecture,'EG_test');expect(start).not.toHaveBeenCalled();
});
