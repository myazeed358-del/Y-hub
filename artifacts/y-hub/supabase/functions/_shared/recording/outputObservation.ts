import type {CompletedRecordingOutput} from './provider.ts';
import type {RecordingStorageProbe} from './storageProbe.ts';

type Rpc=(name:string,args:Record<string,unknown>,authority:'service')=>Promise<unknown>;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
// JavaScript's $ can match before a final line terminator. Require the entire value.
function matches(pattern:RegExp,value:unknown):value is string{
 return typeof value==='string'&&pattern.exec(value)?.[0]===value;
}
function decimal(value:unknown,min:bigint):value is string{
 return matches(/^[1-9][0-9]{0,18}$/,value)&&BigInt(value)>=min&&BigInt(value)<=9223372036854775807n;
}
/** Trusted worker only. Persists a sample observation, never catalog readiness.
 * A lost acknowledgement may be retried explicitly; identical evidence is idempotent.
 * Conflicting observations require investigation and cannot silently overwrite history. */
export function createRecordingOutputObserver(
 rpc:Rpc,
 provider:{completedOutput(lecture:string,id:string,providerId:string):Promise<CompletedRecordingOutput>},
 probe:(output:CompletedRecordingOutput,cancel?:AbortSignal)=>Promise<RecordingStorageProbe>,
){
 return async(id:string,cancel?:AbortSignal)=>{
  if(!matches(uuid,id))throw new Error('Invalid recording job');
  cancel?.throwIfAborted();
  const raw=await rpc('recording_output_snapshot',{p_id:id},'service');
  cancel?.throwIfAborted();if(raw===null)return null;
  const j=raw as {id:string;lecture:string;state:string;provider_state:string;provider_id:string;revision:number};
  if(!j||j.id!==id||!matches(uuid,j.lecture)||j.state!=='finished'||j.provider_state!=='complete'||!matches(/^EG_[A-Za-z0-9_-]{1,128}$/,j.provider_id)||!Number.isSafeInteger(j.revision)||j.revision<0)throw new Error('Invalid recording output snapshot');
  const output=await provider.completedOutput(j.lecture,id,j.provider_id);
  cancel?.throwIfAborted();
  if(!output||output.id!==j.provider_id||output.room!=='yhub-lecture-'+j.lecture||output.state!=='complete'||output.objectKey!==id+'.mp4'||!decimal(output.bytes,24n)||!decimal(output.duration,1n))throw new Error('Recording output scope mismatch');
  const sample=await probe(output,cancel);
  cancel?.throwIfAborted();
  if(!sample||sample.objectKey!==output.objectKey||sample.bytes!==output.bytes||!matches(/^"[\x21\x23-\x7e]{1,128}"$/,sample.etag)||!matches(/^[0-9a-f]{64}$/,sample.prefixSha256))throw new Error('Recording storage observation mismatch');
  const receipt=await rpc('record_recording_output_observation',{
   p_id:id,p_revision:j.revision,p_provider_id:j.provider_id,p_object_key:output.objectKey,
   p_bytes:output.bytes,p_duration_ns:output.duration,p_etag:sample.etag,p_prefix_sha256:sample.prefixSha256,
  },'service') as {id:string;revision:number;observed:boolean};
  if(!receipt||receipt.id!==id||receipt.revision!==j.revision||receipt.observed!==true)throw new Error('Invalid recording observation receipt');
  return {id,revision:j.revision,observed:true as const};
 };
}
