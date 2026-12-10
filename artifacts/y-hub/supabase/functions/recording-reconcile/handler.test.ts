// @vitest-environment node
import {beforeEach,expect,it,vi} from 'vitest';
import {createRecordingReconcileHandler} from './handler';
const id='11111111-1111-4111-8111-111111111111',lecture='22222222-2222-4222-8222-222222222222';
const env={enabled:true,supabaseUrl:'https://db.test',serviceKey:'service-test-key',secret:'private-reconcile-secret'.repeat(2),provider:{enabled:true,url:'wss://media.test',apiKey:'test',apiSecret:'secret'.repeat(8),s3:{endpoint:'https://storage.test',region:'test',accessKey:'',secret:''}}};
const fetcher=vi.fn<typeof fetch>(),json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status});
const request=(extra:RequestInit={})=>new Request('https://edge.test',{method:'POST',headers:{Authorization:'Bearer '+env.serviceKey,'x-recording-reconcile-secret':env.secret},...extra});
const handler=()=>createRecordingReconcileHandler(env,fetcher);
beforeEach(()=>{vi.resetAllMocks();fetcher.mockResolvedValue(json(null));});
it('does no work when disabled or browser-originated',async()=>{
 expect((await createRecordingReconcileHandler({...env,enabled:false},fetcher)(request())).status).toBe(503);
 expect((await handler()(request({headers:{Origin:'https://app.test'}}))).status).toBe(403);expect(fetcher).not.toHaveBeenCalled();
});
it.each([{Authorization:'Bearer user','x-recording-reconcile-secret':env.secret},{Authorization:'Bearer '+env.serviceKey,'x-recording-reconcile-secret':'wrong'},{}])('rejects invalid scheduler credentials before networking',async headers=>{
 expect((await handler()(request({headers}))).status).toBe(403);expect(fetcher).not.toHaveBeenCalled();
});
it('rejects methods and payloads rather than accepting client-selected jobs',async()=>{
 expect((await handler()(request({method:'GET'}))).status).toBe(405);expect((await handler()(request({body:JSON.stringify({id})}))).status).toBe(400);expect(fetcher).not.toHaveBeenCalled();
});
it('returns busy without provider calls when no batch is due',async()=>{
 const result=await handler()(request());expect(result.status).toBe(200);expect(await result.json()).toEqual({busy:true});expect(fetcher).toHaveBeenCalledOnce();expect(result.headers.get('cache-control')).toBe('no-store');
});
it('runs the real coordinator and provider status transport with bounded server-only responses',async()=>{
 fetcher.mockResolvedValueOnce(json({token:id,after:null,ids:[id]})).mockResolvedValueOnce(json({id,lecture,state:'uncertain',revision:2,provider_state:'unknown',provider_id:'EG_test'})).mockResolvedValueOnce(json({items:[{egressId:'EG_test',roomName:'yhub-lecture-'+lecture,status:1}]})).mockResolvedValueOnce(json({id,lecture,state:'submitted',revision:3,provider_state:'active'})).mockResolvedValueOnce(json(null)).mockResolvedValueOnce(json(true));
 const result=await handler()(request());expect(await result.json()).toEqual({busy:false,processed:1,failed:0});
 expect(fetcher.mock.calls.map(x=>String(x[0]).split('/').at(-1))).toEqual(['claim_recording_reconciliation_batch','recording_reconciliation_snapshot','ListEgress','reconcile_recording_job','claim_closed_recording_stop','finish_recording_reconciliation_batch']);
 for(const [,init] of fetcher.mock.calls){expect(init?.signal).toBeInstanceOf(AbortSignal);expect(init?.redirect).toBe('error');}
});
it('does not advance the cursor or persist observations after cancellation',async()=>{
 const abort=new AbortController();fetcher.mockResolvedValueOnce(json({token:id,after:null,ids:[id]})).mockResolvedValueOnce(json({id,lecture,state:'uncertain',revision:2,provider_state:'unknown',provider_id:'EG_test'})).mockImplementationOnce(async()=>{abort.abort();return json({items:[]});});
 expect((await handler()(request({signal:abort.signal}))).status).toBe(503);expect(fetcher).toHaveBeenCalledTimes(3);
});
it('aborts a stalled upstream at the runtime deadline',async()=>{
 fetcher.mockImplementation(async(_url,init)=>new Promise((_resolve,reject)=>{init?.signal?.addEventListener('abort',()=>reject(new Error('cancelled')),{once:true});}));
 const result=await createRecordingReconcileHandler(env,fetcher,10)(request());expect(result.status).toBe(503);expect(fetcher).toHaveBeenCalledOnce();
});
it('reports failed observations without exposing upstream errors and saves backoff once',async()=>{
 fetcher.mockResolvedValueOnce(json({token:id,after:null,ids:[id]})).mockResolvedValueOnce(json({message:'secret'},500)).mockResolvedValueOnce(json(true));
 const result=await handler()(request());expect(result.status).toBe(503);expect(await result.json()).toEqual({busy:false,processed:0,failed:1});expect(JSON.parse(String(fetcher.mock.calls[2][1]?.body))).toEqual({p_token:id,p_failed:true});
});
it('rejects oversized upstream pages without checkpointing',async()=>{
 fetcher.mockResolvedValue(json({padding:'x'.repeat(66000)}));expect((await handler()(request())).status).toBe(503);expect(fetcher).toHaveBeenCalledOnce();
});
