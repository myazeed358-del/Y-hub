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
