import {z} from 'zod';
import {supabase} from '@/utils/supabaseClient';
const receipt=z.object({id:z.string().uuid(),lecture:z.string().uuid(),state:z.enum(['start_queued','start_dispatched','submitted','stop_queued','stop_dispatched','uncertain','finished','cancelled']),revision:z.number().int().nonnegative(),provider_state:z.enum(['unknown','starting','active','ending','complete','failed','aborted','limit_reached']).nullable()});
export type RecordingJob=z.infer<typeof receipt>;
export const recordingCommands={
 async latest(lecture:string){const {data,error}=await supabase.rpc('latest_recording_job',{p_lecture:lecture});if(error)throw error;const job=receipt.nullable().parse(data);if(job&&job.lecture!==lecture)throw new Error('Invalid recording scope');return job;},
 async start(lecture:string,requestId:string){const {data,error}=await supabase.functions.invoke('recording-command',{body:{action:'start',lecture,request_id:requestId}});if(error)throw error;const {job}=z.object({job:receipt.nullable()}).parse(data);if(job&&job.lecture!==lecture)throw new Error('Invalid recording scope');return job;},
 async stop(id:string,revision:number){const {data,error}=await supabase.functions.invoke('recording-command',{body:{action:'stop',id,revision}});if(error)throw error;const {job}=z.object({job:receipt.nullable()}).parse(data);if(job&&job.id!==id)throw new Error('Invalid recording scope');return job;},
};
