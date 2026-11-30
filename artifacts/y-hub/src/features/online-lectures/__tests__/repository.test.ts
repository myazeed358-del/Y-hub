import {beforeEach,expect,it,vi} from 'vitest';
const {invoke}=vi.hoisted(()=>({invoke:vi.fn()}));
vi.mock('@/utils/supabaseClient',()=>({supabase:{functions:{invoke}}}));
import {lectureAccess} from '../repository';
beforeEach(()=>vi.resetAllMocks());
it('requests explicit closure without client-supplied role or provider room',async()=>{
 invoke.mockResolvedValue({data:{closed:true},error:null});await lectureAccess.end('lecture-id');
 expect(invoke).toHaveBeenCalledWith('lecture-access',{body:{action:'end',lectureId:'lecture-id'}});
});
it('rejects an unconfirmed closure receipt',async()=>{
 invoke.mockResolvedValue({data:{closed:false},error:null});await expect(lectureAccess.end('lecture-id')).rejects.toThrow();
});
it('does not treat a pending provider disconnect error as success',async()=>{
 invoke.mockResolvedValue({data:{closed:true},error:new Error('pending')});await expect(lectureAccess.end('lecture-id')).rejects.toThrow('pending');
});
