import {createScheduledRecordingReconciler} from '../_shared/recording/coordinator.ts';
import {createRecordingProvider,type RecordingProviderConfig} from '../_shared/recording/provider.ts';
export type ReconcileEnvironment={enabled:boolean;supabaseUrl:string;serviceKey:string;secret:string;provider:RecordingProviderConfig};
async function equalSecret(a:string,b:string){
 const digest=(s:string)=>crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));
 const [left,right]=await Promise.all([digest(a),digest(b)]);let difference=0;
 const x=new Uint8Array(left),y=new Uint8Array(right);for(let i=0;i<x.length;i++)difference|=x[i]^y[i];return difference===0;
}
async function readJson(response:Response,signal:AbortSignal){
 const reader=response.body?.getReader();if(!reader)throw new Error('Empty response');
 const chunks:Uint8Array[]=[];let size=0;
 try{for(;;){signal.throwIfAborted();const part=await reader.read();signal.throwIfAborted();if(part.done)break;size+=part.value.length;if(size>65536)throw new Error('Oversized response');chunks.push(part.value);}}
 catch(error){await reader.cancel().catch(()=>{});throw error;}finally{reader.releaseLock();}
 const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}return JSON.parse(new TextDecoder().decode(bytes));
}
/** Empty server POST only. Platform JWT verification plus service bearer and dedicated secret. */
export function createRecordingReconcileHandler(env:ReconcileEnvironment,fetcher:typeof fetch=fetch,budgetMs=45000){
 return async(req:Request):Promise<Response>=>{
  const reply=(status:number,data:unknown)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
  try{
   if(req.headers.has('origin'))return reply(403,{error:'scheduler_denied'});
   if(req.method!=='POST')return reply(405,{error:'method_not_allowed'});
   const base=new URL(env.supabaseUrl);
   if(!env.enabled||!env.provider.enabled||env.secret.length<32||!env.serviceKey||base.protocol!=='https:'||base.username||base.password||base.search||base.hash||base.pathname!=='/')return reply(503,{error:'scheduler_disabled'});
   const secret=req.headers.get('x-recording-reconcile-secret')??'',bearer=req.headers.get('authorization')??'';
   if(secret.length>8192||bearer.length>8192)return reply(403,{error:'scheduler_denied'});
   const [validSecret,validBearer]=await Promise.all([equalSecret(secret,env.secret),equalSecret(bearer,'Bearer '+env.serviceKey)]);
   if(!validSecret||!validBearer)return reply(403,{error:'scheduler_denied'});
   if(req.body){await req.body.cancel();return reply(400,{error:'empty_request_required'});}
   const signal=AbortSignal.any([req.signal,AbortSignal.timeout(budgetMs)]);
   const boundedFetch:typeof fetch=async(input,init)=>{
    signal.throwIfAborted();const combined=AbortSignal.any([signal,...(init?.signal?[init.signal]:[])]);
    const response=await fetcher(input,{...init,signal:combined,redirect:'error'});
    if(combined.aborted){await response.body?.cancel();combined.throwIfAborted();}return response;
   };
   const provider=createRecordingProvider(env.provider,boundedFetch);
   const rpc=async(name:string,args:Record<string,unknown>)=>{
    signal.throwIfAborted();const response=await boundedFetch(base.origin+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:env.serviceKey,Authorization:'Bearer '+env.serviceKey,'Content-Type':'application/json'},body:JSON.stringify(args)});
    if(!response.ok){await response.body?.cancel();throw new Error('RPC unavailable');}
    return readJson(response,signal);
   };
   const result=await createScheduledRecordingReconciler(rpc,provider)();
   signal.throwIfAborted();return reply(result.busy?200:result.failed?503:200,result);
  }catch{return reply(503,{error:'reconciliation_unavailable'});}
 };
}
