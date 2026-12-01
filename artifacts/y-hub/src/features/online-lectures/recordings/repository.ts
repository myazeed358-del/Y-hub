import {z} from 'zod';
import {supabase} from '@/utils/supabaseClient';
const uuid=z.string().uuid();
const revision=z.number().int().nonnegative();
export const recordingSchema=z.object({id:uuid,lecture_id:uuid,lecture_title:z.string(),state:z.enum(['processing','ready','failed']),view_enabled:z.boolean(),download_enabled:z.boolean(),revision,created_at:z.string().datetime({offset:true}),expires_at:z.string().datetime({offset:true}),expired:z.boolean()});
export type Recording=z.infer<typeof recordingSchema>;
export type RecordingCursor={time:string;id:string};
export async function listRecordings(course:string,cursor:RecordingCursor|null,signal:AbortSignal){
 uuid.parse(course);
 const {data,error}=await supabase.rpc('list_lecture_recordings',{p_course:course,p_before_time:cursor?.time??null,p_before_id:cursor?.id??null,p_limit:26}).abortSignal(signal);
 if(error)throw new Error('Recording list failed');
 const result=z.object({can_manage:z.boolean(),recordings:z.array(recordingSchema).max(26)}).parse(data);
 const rows=result.recordings.slice(0,25),last=rows.at(-1);
 return {canManage:result.can_manage,rows,next:result.recordings.length>25&&last?{time:last.created_at,id:last.id}:null};
}
export async function setRecordingPolicy(id:string,view:boolean,download:boolean,expectedRevision:number,signal:AbortSignal){
 uuid.parse(id);revision.parse(expectedRevision);if(download&&!view)throw new Error('Viewing required');
 const {data,error}=await supabase.rpc('set_lecture_recording_policy',{p_id:id,p_view:view,p_download:download,p_revision:expectedRevision}).abortSignal(signal);
 if(error)throw new Error('Recording policy failed');
 return z.object({id:uuid,revision,view_enabled:z.boolean(),download_enabled:z.boolean()}).refine(result=>result.id===id).parse(data);
}
