// @vitest-environment node
import {beforeEach,expect,it,vi} from 'vitest';
import {createRecordingCoordinator} from './coordinator';
const id='11111111-1111-4111-8111-111111111111',lecture='22222222-2222-4222-8222-222222222222',token='33333333-3333-4333-8333-333333333333';
const reserved={id,lecture,state:'start_queued',revision:0,provider_state:null};
const rpc=vi.fn(),start=vi.fn(),stop=vi.fn();const controller=()=>createRecordingCoordinator(rpc,{start,stop});
beforeEach(()=>{vi.resetAllMocks();rpc.mockImplementation(async(name,args)=>{
 if(name.startsWith('request_'))return reserved;
 if(name==='claim_recording_command')return {id,lecture,action:args.p_action,token,provider_id:'EG_test'};
 if(name==='latest_recording_job')return {...reserved,state:'start_dispatched'};
 return {...reserved,state:args.p_provider_state==='unknown'?'uncertain':'submitted',revision:2};
 });start.mockResolvedValue({id:'EG_test',room:'yhub-lecture-'+lecture,state:'starting'});stop.mockResolvedValue({id:'EG_test',room:'yhub-lecture-'+lecture,state:'ending'});
});
it('reserves with caller authority before a one-time service dispatch and acknowledgement',async()=>{
 expect((await controller().start(lecture,id))?.state).toBe('submitted');expect(rpc.mock.calls.map(x=>[x[0],x[2]])).toEqual([['request_recording_start','authenticated'],['claim_recording_command','service'],['complete_recording_command','service']]);expect(start).toHaveBeenCalledWith(lecture,id);
});
it('never contacts provider after a denied reservation',async()=>{
 rpc.mockRejectedValue(new Error('denied'));await expect(controller().start(lecture,id)).rejects.toThrow();expect(start).not.toHaveBeenCalled();
});
it('does not replay a consumed dispatch claim',async()=>{
 rpc.mockResolvedValueOnce(reserved).mockResolvedValueOnce(null).mockResolvedValueOnce({...reserved,state:'start_dispatched'});
 expect((await controller().start(lecture,id))?.state).toBe('start_dispatched');expect(start).not.toHaveBeenCalled();
});
it('records uncertain outcome after provider failure without retry',async()=>{
 start.mockRejectedValue(new Error('private provider message'));expect((await controller().start(lecture,id))?.state).toBe('uncertain');expect(start).toHaveBeenCalledOnce();expect(rpc.mock.calls.at(-1)?.[1]).toMatchObject({p_provider_state:'unknown',p_provider_id:null});
});
it('does not repeat provider mutation after acknowledgement loss',async()=>{
 rpc.mockResolvedValueOnce(reserved).mockResolvedValueOnce({id,lecture,action:'start',token,provider_id:null}).mockRejectedValueOnce(new Error('ack unavailable'));
 await expect(controller().start(lecture,id)).rejects.toThrow('ack unavailable');expect(start).toHaveBeenCalledOnce();expect(rpc).toHaveBeenCalledTimes(3);
});
it('uses the reserved provider identity for stop rather than a client-supplied identity',async()=>{
 await controller().stop(id,4);expect(rpc.mock.calls[0]).toEqual(['request_recording_stop',{p_id:id,p_revision:4},'authenticated']);expect(stop).toHaveBeenCalledWith(lecture,'EG_test');
});
it('rejects a mismatched dispatch scope without calling the provider',async()=>{
 rpc.mockResolvedValueOnce(reserved).mockResolvedValueOnce({id,lecture:id,action:'start',token});await expect(controller().start(lecture,id)).rejects.toThrow();expect(start).not.toHaveBeenCalled();
});

it('returns only public receipt fields even when transport includes unexpected secrets',async()=>{
 rpc.mockResolvedValueOnce({...reserved,dispatch_token:'private'}).mockResolvedValueOnce(null).mockResolvedValueOnce({...reserved,dispatch_token:'private'});
 expect(await controller().start(lecture,id)).toEqual(reserved);
});

import {createRecordingReconciler} from './coordinator';
const findByOutput=vi.fn(),status=vi.fn();
const reconcile=()=>createRecordingReconciler(rpc,{findByOutput,status});
const observed={id,lecture,state:'uncertain',revision:2,provider_state:'unknown',provider_id:null};
it('persists discovered identity with the snapshot revision through service authority',async()=>{
 rpc.mockResolvedValueOnce(observed).mockResolvedValueOnce({...reserved,state:'submitted',revision:3});findByOutput.mockResolvedValue({id:'EG_found',room:'yhub-lecture-'+lecture,state:'active'});
 await reconcile()(id);expect(findByOutput).toHaveBeenCalledWith(lecture,id);expect(rpc.mock.calls[1]).toEqual(['reconcile_recording_job',{p_id:id,p_revision:2,p_provider_id:'EG_found',p_provider_state:'active'},'service']);
});
it('keeps a reservation unchanged when history has no match',async()=>{
 rpc.mockResolvedValueOnce(observed);findByOutput.mockResolvedValue(null);expect((await reconcile()(id))?.state).toBe('uncertain');expect(rpc).toHaveBeenCalledOnce();
});
it('queries the exact known provider identity instead of searching again',async()=>{
 rpc.mockResolvedValueOnce({...observed,provider_id:'EG_known'}).mockResolvedValueOnce({...reserved,state:'finished',revision:3});status.mockResolvedValue({id:'EG_known',room:'yhub-lecture-'+lecture,state:'complete'});
 await reconcile()(id);expect(status).toHaveBeenCalledWith(lecture,'EG_known');expect(findByOutput).not.toHaveBeenCalled();
});
it('does not write or retry after unavailable history',async()=>{
 rpc.mockResolvedValueOnce(observed);findByOutput.mockRejectedValue(new Error('unavailable'));await expect(reconcile()(id)).rejects.toThrow('unavailable');expect(rpc).toHaveBeenCalledOnce();
});
it('does not retry stale persistence with a newer revision',async()=>{
 rpc.mockResolvedValueOnce(observed).mockRejectedValueOnce(new Error('stale'));findByOutput.mockResolvedValue({id:'EG_found',room:'yhub-lecture-'+lecture,state:'active'});
 await expect(reconcile()(id)).rejects.toThrow('stale');expect(rpc).toHaveBeenCalledTimes(2);expect(findByOutput).toHaveBeenCalledOnce();
});
it('rejects an observation for another room before persistence',async()=>{
 rpc.mockResolvedValueOnce(observed);findByOutput.mockResolvedValue({id:'EG_found',room:'foreign',state:'active'});await expect(reconcile()(id)).rejects.toThrow();expect(rpc).toHaveBeenCalledOnce();
});
it('does nothing when the job is no longer eligible',async()=>{
 rpc.mockResolvedValueOnce(null);expect(await reconcile()(id)).toBeNull();expect(findByOutput).not.toHaveBeenCalled();expect(status).not.toHaveBeenCalled();
});

import {createRecordingReconciliationWorker} from './coordinator';
it('wires bounded candidate scanning to fresh service reconciliation snapshots',async()=>{
 rpc.mockResolvedValueOnce([id]).mockResolvedValueOnce(null);
 expect(await createRecordingReconciliationWorker(rpc,{findByOutput,status})()).toEqual({processed:1,failed:0,next:null});
 expect(rpc.mock.calls).toEqual([['recording_reconciliation_candidates',{p_after:null,p_limit:5},'service'],['recording_reconciliation_snapshot',{p_id:id},'service']]);expect(findByOutput).not.toHaveBeenCalled();
});

import {createScheduledRecordingReconciler} from './coordinator';
const scheduled=()=>createScheduledRecordingReconciler(rpc,{findByOutput,status,stop});
it('does no work when the scheduler lease is busy or not due',async()=>{
 rpc.mockResolvedValueOnce(null);expect(await scheduled()()).toEqual({busy:true});expect(rpc).toHaveBeenCalledOnce();
});
it('finishes the leased page using its private token without exposing it',async()=>{
 rpc.mockResolvedValueOnce({token,after:null,ids:[id]}).mockResolvedValueOnce(null).mockResolvedValueOnce(true);
 expect(await scheduled()()).toEqual({busy:false,processed:1,failed:0});expect(rpc.mock.calls[2]).toEqual(['finish_recording_reconciliation_batch',{p_token:token,p_failed:false},'service']);
});
it('checkpoints a page with failed observations and requests backoff',async()=>{
 rpc.mockResolvedValueOnce({token,after:null,ids:[id]}).mockRejectedValueOnce(new Error('private')).mockResolvedValueOnce(true);
 expect(await scheduled()()).toEqual({busy:false,processed:0,failed:1});expect(rpc.mock.calls[2][1]).toEqual({p_token:token,p_failed:true});
});
it('does not checkpoint an invalid leased page',async()=>{
 rpc.mockResolvedValueOnce({token,after:null,ids:['bad']});await expect(scheduled()()).rejects.toThrow();expect(rpc).toHaveBeenCalledOnce();
});
it('does not retry after a lost scheduler checkpoint acknowledgement',async()=>{
 rpc.mockResolvedValueOnce({token,after:null,ids:[]}).mockRejectedValueOnce(new Error('lost'));await expect(scheduled()()).rejects.toThrow('lost');expect(rpc).toHaveBeenCalledTimes(2);
});

import {createRecordingLifecycleReconciler} from './coordinator';
const lifecycle=()=>createRecordingLifecycleReconciler(rpc,{findByOutput,status,stop});
function closedFixture(){rpc.mockResolvedValueOnce({...observed,provider_id:'EG_test'}).mockResolvedValueOnce({...reserved,state:'submitted',provider_state:'active',revision:3}).mockResolvedValueOnce({id,lecture,token,provider_id:'EG_test'});status.mockResolvedValue({id:'EG_test',room:'yhub-lecture-'+lecture,state:'active'});}
it('claims closure stop after persisting verified status and acknowledges it once',async()=>{
 closedFixture();rpc.mockResolvedValueOnce({...reserved,state:'submitted',provider_state:'ending',revision:5});await lifecycle()(id);expect(stop).toHaveBeenCalledWith(lecture,'EG_test');expect(rpc.mock.calls[2]).toEqual(['claim_closed_recording_stop',{p_id:id,p_revision:3},'service']);expect(rpc.mock.calls[3][0]).toBe('complete_recording_command');
});
it('does not stop an open or previously claimed recording',async()=>{
 rpc.mockResolvedValueOnce({...observed,provider_id:'EG_test'}).mockResolvedValueOnce({...reserved,state:'submitted',provider_state:'active',revision:3}).mockResolvedValueOnce(null);status.mockResolvedValue({id:'EG_test',room:'yhub-lecture-'+lecture,state:'active'});await lifecycle()(id);expect(stop).not.toHaveBeenCalled();
});
it('keeps a failed closure stop uncertain without repeating the provider command',async()=>{
 closedFixture();stop.mockRejectedValue(new Error('unknown'));rpc.mockResolvedValueOnce({...reserved,state:'uncertain',provider_state:'unknown',revision:5});expect((await lifecycle()(id))?.state).toBe('uncertain');expect(stop).toHaveBeenCalledOnce();expect(rpc.mock.calls[3][1]).toMatchObject({p_provider_id:null,p_provider_state:'unknown'});
});
it('does not repeat closure stop when its acknowledgement is lost',async()=>{
 closedFixture();rpc.mockRejectedValueOnce(new Error('lost'));await expect(lifecycle()(id)).rejects.toThrow('lost');expect(stop).toHaveBeenCalledOnce();expect(rpc).toHaveBeenCalledTimes(4);
});
