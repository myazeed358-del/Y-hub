import {beforeEach,expect,it,vi} from 'vitest';
const {rpc,invoke}=vi.hoisted(()=>({rpc:vi.fn(),invoke:vi.fn()}));
vi.mock('@/utils/supabaseClient',()=>({supabase:{rpc,functions:{invoke}}}));
import {recordingCommands as repo} from './commands';
const id='11111111-1111-4111-8111-111111111111',lecture='22222222-2222-4222-8222-222222222222';
const job={id,lecture,state:'submitted',revision:2,provider_state:'active'};
beforeEach(()=>vi.resetAllMocks());
it('uses only caller-authorized public APIs and strips extra receipt fields',async()=>{
 rpc.mockResolvedValue({data:{...job,token:'private'},error:null});expect(await repo.latest(lecture)).toEqual(job);expect(rpc).toHaveBeenCalledWith('latest_recording_job',{p_lecture:lecture});
 invoke.mockResolvedValue({data:{job},error:null});await repo.start(lecture,id);expect(invoke).toHaveBeenLastCalledWith('recording-command',{body:{action:'start',lecture,request_id:id}});await repo.stop(id,2);expect(invoke).toHaveBeenLastCalledWith('recording-command',{body:{action:'stop',id,revision:2}});
});
it('rejects wrong scopes and malformed states',async()=>{
 rpc.mockResolvedValue({data:{...job,lecture:id},error:null});await expect(repo.latest(lecture)).rejects.toThrow();invoke.mockResolvedValue({data:{job:{...job,id:lecture}},error:null});await expect(repo.stop(id,2)).rejects.toThrow();invoke.mockResolvedValue({data:{job:{...job,state:'ready'}},error:null});await expect(repo.start(lecture,id)).rejects.toThrow();
});
it('propagates denial without retrying commands',async()=>{
 invoke.mockResolvedValue({data:null,error:new Error('denied')});await expect(repo.start(lecture,id)).rejects.toThrow('denied');expect(invoke).toHaveBeenCalledOnce();
});
