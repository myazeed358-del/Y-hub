/** Trusted scheduler runner. Persist next cursor and restart at null after each pass.
 * Insertions behind a cursor are intentionally visited on the following pass. */
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export function createRecordingReconciliationBatch(
 candidates:(after:string|null,limit:number)=>Promise<unknown>,
 reconcile:(id:string)=>Promise<unknown>,
){
 return async(after:string|null=null)=>{
  if(after!==null&&!uuid.test(after))throw new Error('Invalid reconciliation cursor');
  const ids=await candidates(after,5);
  if(!Array.isArray(ids)||ids.length>5)throw new Error('Invalid reconciliation batch');
  let previous=after;
  for(const id of ids){
   if(typeof id!=='string'||!uuid.test(id)||(previous!==null&&id<=previous))throw new Error('Invalid reconciliation batch');
   previous=id;
  }
  let processed=0,failed=0;
  // Sequential: no unbounded provider fan-out. Each reconcile obtains a fresh revision.
  for(const id of ids){try{await reconcile(id);processed++;}catch{failed++;}}
  return {processed,failed,next:ids.length===5?ids[4] as string:null};
 };
}
