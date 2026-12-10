import {createRecordingReconciliationBatch} from './batch.ts';
import type {RecordingReceipt} from './provider.ts';
/** RPC transport must use the caller's JWT for authenticated methods and a server
 * credential for service methods. Never expose this dispatcher as an unguarded API. */
type Rpc=(name:string,args:Record<string,unknown>,authority:'authenticated'|'service')=>Promise<unknown>;
type Provider={start(lecture:string,id:string):Promise<RecordingReceipt>;stop(lecture:string,id:string):Promise<RecordingReceipt>};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const states=['start_queued','start_dispatched','submitted','stop_queued','stop_dispatched','uncertain','finished','cancelled'];
export type RecordingJob={id:string;lecture:string;state:string;revision:number;provider_state:string|null};
function job(value:unknown):RecordingJob{
 const j=value as RecordingJob;if(!j||!uuid.test(j.id)||!uuid.test(j.lecture)||!states.includes(j.state)||!Number.isSafeInteger(j.revision)||j.revision<0)throw new Error('Invalid recording job receipt');
 if(j.provider_state!==null&&!['unknown','starting','active','ending','complete','failed','aborted','limit_reached'].includes(j.provider_state))throw new Error('Invalid provider state');
 return {id:j.id,lecture:j.lecture,state:j.state,revision:j.revision,provider_state:j.provider_state};
}
export function createRecordingCoordinator(rpc:Rpc,provider:Provider){
 async function dispatch(reserved:RecordingJob,action:'start'|'stop'){
  const receipt=await rpc('claim_recording_command',{p_id:reserved.id,p_action:action},'service');
  if(receipt===null){const latest=await rpc('latest_recording_job',{p_lecture:reserved.lecture},'authenticated');return latest===null?null:job(latest);}
  const ticket=receipt as {id:string;lecture:string;action:string;token:string;provider_id:string|null};
  if(ticket.id!==reserved.id||ticket.lecture!==reserved.lecture||ticket.action!==action||!uuid.test(ticket.token)||(action==='stop'&&(typeof ticket.provider_id!=='string'||!/^EG_[a-zA-Z0-9_-]{1,128}$/.test(ticket.provider_id))))throw new Error('Invalid dispatch receipt; reconciliation required');
  let result:RecordingReceipt;
  try{result=action==='start'?await provider.start(ticket.lecture,ticket.id):await provider.stop(ticket.lecture,ticket.provider_id!);
   if(result.room!=='yhub-lecture-'+ticket.lecture)throw new Error('Unexpected provider room');
  }catch{
   // Conservatively retain the reservation. Never retry a possibly accepted start.
   return job(await rpc('complete_recording_command',{p_id:ticket.id,p_token:ticket.token,p_provider_id:null,p_provider_state:'unknown'},'service'));
  }
  // An acknowledgement failure must not trigger another provider call.
  return job(await rpc('complete_recording_command',{p_id:ticket.id,p_token:ticket.token,p_provider_id:result.id,p_provider_state:result.state},'service'));
 }
 return {
  async start(lecture:string,requestId:string){
   if(!uuid.test(lecture)||!uuid.test(requestId))throw new Error('Invalid recording request');
   const reserved=job(await rpc('request_recording_start',{p_lecture:lecture,p_request:requestId},'authenticated'));
   if(reserved.lecture!==lecture)throw new Error('Invalid recording scope');return dispatch(reserved,'start');
  },
  async stop(id:string,revision:number){
   if(!uuid.test(id)||!Number.isSafeInteger(revision)||revision<0)throw new Error('Invalid recording request');
   const reserved=job(await rpc('request_recording_stop',{p_id:id,p_revision:revision},'authenticated'));
   if(reserved.id!==id)throw new Error('Invalid recording scope');return dispatch(reserved,'stop');
  },
 };
}

/** Trusted worker only. A missing provider result never changes the reservation. */
export function createRecordingReconciler(rpc:Rpc,provider:{findByOutput(lecture:string,id:string):Promise<RecordingReceipt|null>;status(lecture:string,id:string):Promise<RecordingReceipt>}){
 return async(id:string)=>{
  if(!uuid.test(id))throw new Error('Invalid recording job');
  const raw=await rpc('recording_reconciliation_snapshot',{p_id:id},'service');
  if(raw===null)return null;
  const snapshot=job(raw),providerId=(raw as {provider_id:unknown}).provider_id;
  if(snapshot.id!==id||!['start_dispatched','stop_dispatched','uncertain','submitted'].includes(snapshot.state)||(providerId!==null&&(typeof providerId!=='string'||!/^EG_[a-zA-Z0-9_-]{1,128}$/.test(providerId))))throw new Error('Invalid reconciliation snapshot');
  const result=providerId===null?await provider.findByOutput(snapshot.lecture,id):await provider.status(snapshot.lecture,providerId);
  if(result===null)return snapshot;
  if(result.room!=='yhub-lecture-'+snapshot.lecture||(providerId!==null&&result.id!==providerId))throw new Error('Provider observation scope mismatch');
  const updated=job(await rpc('reconcile_recording_job',{p_id:id,p_revision:snapshot.revision,p_provider_id:result.id,p_provider_state:result.state},'service'));
  if(updated.id!==id||updated.lecture!==snapshot.lecture)throw new Error('Invalid reconciliation result');
  return updated;
 };
}

export function createRecordingReconciliationWorker(rpc:Rpc,provider:Parameters<typeof createRecordingReconciler>[1]){
 return createRecordingReconciliationBatch(
  (after,limit)=>rpc('recording_reconciliation_candidates',{p_after:after,p_limit:limit},'service'),
  createRecordingReconciler(rpc,provider),
 );
}

/** One automatic closure stop after verified provider status. Lost claims are never reclaimed. */
export function createRecordingLifecycleReconciler(rpc:Rpc,provider:Parameters<typeof createRecordingReconciler>[1]&Pick<Provider,'stop'>){
 const reconcile=createRecordingReconciler(rpc,provider);
 return async(id:string)=>{
  const current=await reconcile(id);
  if(!current||current.state!=='submitted'||!['starting','active'].includes(current.provider_state??''))return current;
  const raw=await rpc('claim_closed_recording_stop',{p_id:id,p_revision:current.revision},'service');
  if(raw===null)return current;
  const ticket=raw as {id:string;lecture:string;token:string;provider_id:string};
  if(!ticket||ticket.id!==id||ticket.lecture!==current.lecture||!uuid.test(ticket.token)||!/^EG_[a-zA-Z0-9_-]{1,128}$/.test(ticket.provider_id))throw new Error('Invalid closure stop receipt');
  let result:RecordingReceipt;
  try{result=await provider.stop(ticket.lecture,ticket.provider_id);if(result.id!==ticket.provider_id||result.room!=='yhub-lecture-'+ticket.lecture)throw new Error('Provider scope mismatch');}
  catch{return job(await rpc('complete_recording_command',{p_id:id,p_token:ticket.token,p_provider_id:null,p_provider_state:'unknown'},'service'));}
  return job(await rpc('complete_recording_command',{p_id:id,p_token:ticket.token,p_provider_id:result.id,p_provider_state:result.state},'service'));
 };
}

/** Scheduler leases never reclaim start/stop dispatch; closure stop has its own one-time receipt. */
export function createScheduledRecordingReconciler(rpc:Rpc,provider:Parameters<typeof createRecordingLifecycleReconciler>[1]){
 return async()=>{
  const raw=await rpc('claim_recording_reconciliation_batch',{},'service');
  if(raw===null)return {busy:true};
  const ticket=raw as {token:string;after:string|null;ids:unknown};
  if(!ticket||!uuid.test(ticket.token)||(ticket.after!==null&&(typeof ticket.after!=='string'||!uuid.test(ticket.after))))throw new Error('Invalid scheduler receipt');
  const run=createRecordingReconciliationBatch(async()=>ticket.ids,createRecordingLifecycleReconciler(rpc,provider));
  const result=await run(ticket.after);
  // Failed jobs are revisited next pass. A lost completion never repeats mutations.
  const saved=await rpc('finish_recording_reconciliation_batch',{p_token:ticket.token,p_failed:result.failed>0},'service');
  if(saved!==true)throw new Error('Scheduler checkpoint unconfirmed');
  return {busy:false,processed:result.processed,failed:result.failed};
 };
}
