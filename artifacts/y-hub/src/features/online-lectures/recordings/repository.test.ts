import {beforeEach,expect,it,vi} from 'vitest';
const {rpc,abortSignal}=vi.hoisted(()=>({rpc:vi.fn(),abortSignal:vi.fn()}));
vi.mock('@/utils/supabaseClient',()=>({supabase:{rpc}}));
import {listRecordings,setRecordingPolicy} from './repository';
const id='11111111-1111-4111-8111-111111111111';
const row={id,lecture_id:id,lecture_title:'Lecture',state:'ready',view_enabled:false,download_enabled:false,revision:1,created_at:'2026-12-01T12:00:00Z',expires_at:'2027-04-01T12:00:00Z',expired:false};
beforeEach(()=>{vi.resetAllMocks();rpc.mockReturnValue({abortSignal});});
it('requests a bounded server page and consumes lookahead without duplicate display',async()=>{
 const rows=Array.from({length:26},(_,i)=>({...row,id:`11111111-1111-4111-8111-${String(i).padStart(12,'0')}`}));abortSignal.mockResolvedValue({data:{can_manage:true,recordings:rows},error:null});
 const signal=new AbortController().signal,result=await listRecordings(id,null,signal);expect(result.rows).toHaveLength(25);expect(result.next?.id).toBe(rows[24].id);expect(abortSignal).toHaveBeenCalledWith(signal);
 expect(rpc).toHaveBeenCalledWith('list_lecture_recordings',{p_course:id,p_before_time:null,p_before_id:null,p_limit:26});
});
it('validates policy and sends the loaded revision without an actor',async()=>{
 abortSignal.mockResolvedValue({data:{id,revision:2,view_enabled:true,download_enabled:false},error:null});await setRecordingPolicy(id,true,false,1,new AbortController().signal);
 expect(rpc).toHaveBeenCalledWith('set_lecture_recording_policy',{p_id:id,p_view:true,p_download:false,p_revision:1});
});
it('rejects download without viewing before transport',async()=>{
 await expect(setRecordingPolicy(id,false,true,1,new AbortController().signal)).rejects.toThrow();expect(rpc).not.toHaveBeenCalled();
});
it('rejects malformed responses and hides internal database errors',async()=>{
 abortSignal.mockResolvedValueOnce({data:{can_manage:true,recordings:[{...row,state:'invented'}]},error:null});await expect(listRecordings(id,null,new AbortController().signal)).rejects.toThrow();
 abortSignal.mockResolvedValueOnce({data:null,error:{message:'private SQL'}});await expect(listRecordings(id,null,new AbortController().signal)).rejects.toThrow('Recording list failed');
});
it('validates trash receipts and sends no caller-controlled actor',async()=>{
 const {setRecordingTrash}=await import('./repository');abortSignal.mockResolvedValueOnce({data:{id,revision:2,deleted_at:null},error:null});
 await setRecordingTrash(id,false,1,new AbortController().signal);expect(rpc).toHaveBeenCalledWith('set_lecture_recording_trash',{p_id:id,p_deleted:false,p_revision:1});
 abortSignal.mockResolvedValueOnce({data:{id:'22222222-2222-4222-8222-222222222222',revision:2,deleted_at:null},error:null});await expect(setRecordingTrash(id,false,1,new AbortController().signal)).rejects.toThrow();
});
