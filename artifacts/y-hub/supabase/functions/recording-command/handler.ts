import {createRecordingCoordinator} from '../_shared/recording/coordinator.ts';
import {createRecordingProvider,type RecordingProviderConfig} from '../_shared/recording/provider.ts';
type Environment={enabled:boolean;supabaseUrl:string;anonKey:string;serviceKey:string;origins:string[];provider:RecordingProviderConfig};
class Failure extends Error{constructor(readonly status:number,readonly code:string){super(code);}}
async function json(body:ReadableStream<Uint8Array>|null,limit:number):Promise<unknown>{
 if(!body)throw new Failure(400,'invalid_request');
 const reader=body.getReader();const chunks:Uint8Array[]=[];let size=0;
 try{for(;;){const next=await reader.read();if(next.done)break;size+=next.value.length;if(size>limit)throw new Failure(413,'body_too_large');chunks.push(next.value);}}
 catch(error){await reader.cancel().catch(()=>{});throw error;}finally{reader.releaseLock();}
 const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
 try{return JSON.parse(new TextDecoder().decode(bytes));}catch{throw new Failure(400,'invalid_json');}
}
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** Opt-in command boundary; caller JWT authorizes reservation before any service dispatch. */
export function createRecordingCommandHandler(env:Environment,fetcher:typeof fetch=fetch,provider:Pick<ReturnType<typeof createRecordingProvider>,'start'|'stop'>=createRecordingProvider(env.provider,fetcher)){
 return async(req:Request):Promise<Response>=>{
  const origin=req.headers.get('origin');const headers:Record<string,string>={'Cache-Control':'private, no-store','Vary':'Origin, Authorization','X-Content-Type-Options':'nosniff'};
  if(origin&&env.origins.includes(origin))Object.assign(headers,{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization,apikey,content-type,x-client-info','Access-Control-Allow-Methods':'POST,OPTIONS'});
  const reply=(status:number,data:unknown)=>new Response(JSON.stringify(data),{status,headers:{...headers,'Content-Type':'application/json'}});
  try{
   if(origin&&!env.origins.includes(origin))throw new Failure(403,'origin_denied');
   if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
   if(req.method!=='POST')throw new Failure(405,'method_not_allowed');
   const base=new URL(env.supabaseUrl);
   if(!env.enabled||base.protocol!=='https:'||base.username||base.password||base.search||base.hash||base.pathname!=='/'||!env.anonKey||!env.serviceKey)throw new Failure(503,'commands_disabled');
   const bearer=req.headers.get('authorization');if(!bearer||bearer.length>8192||!/^Bearer \S+$/.test(bearer))throw new Failure(401,'authentication_required');
   const signal=AbortSignal.any([req.signal,AbortSignal.timeout(25000)]);
   async function remote(path:string,init:RequestInit){
    const response=await fetcher(base.origin+path,{...init,signal,redirect:'error'});
    if(!response.ok){await response.body?.cancel();throw new Failure([401,403,409].includes(response.status)?response.status:503,'command_unavailable');}
    return json(response.body,65536);
   }
   const user=await remote('/auth/v1/user',{headers:{apikey:env.anonKey,Authorization:bearer}}) as {id?:string};
   if(!user||typeof user.id!=='string'||!uuid.test(user.id))throw new Failure(401,'invalid_identity');
   const body=await json(req.body,2048) as Record<string,unknown>;
   if(!body||Array.isArray(body)||typeof body!=='object')throw new Failure(400,'invalid_request');
   const keys=Object.keys(body).sort().join(',');
   if(body.action==='start'){
    if(keys!=='action,lecture,request_id'||typeof body.lecture!=='string'||!uuid.test(body.lecture)||typeof body.request_id!=='string'||!uuid.test(body.request_id))throw new Failure(400,'invalid_request');
   }else if(body.action==='stop'){
    if(keys!=='action,id,revision'||typeof body.id!=='string'||!uuid.test(body.id)||!Number.isSafeInteger(body.revision)||Number(body.revision)<0)throw new Failure(400,'invalid_request');
   }else throw new Failure(400,'invalid_action');
   const coordinator=createRecordingCoordinator(async(name,args,authority)=>remote('/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:authority==='service'?env.serviceKey:env.anonKey,Authorization:authority==='service'?'Bearer '+env.serviceKey:bearer,'Content-Type':'application/json'},body:JSON.stringify(args)}),provider);
   const result=body.action==='start'?await coordinator.start(body.lecture as string,body.request_id as string):await coordinator.stop(body.id as string,body.revision as number);
   return reply(200,{job:result});
  }catch(error){return reply(error instanceof Failure?error.status:503,{error:error instanceof Failure?error.code:'command_outcome_unknown'});}
 };
}
