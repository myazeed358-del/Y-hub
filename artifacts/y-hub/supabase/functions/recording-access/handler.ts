/** Private MP4 range gateway. No storage URL or service credential leaves this boundary. */
export type RecordingEnvironment={enabled:boolean;supabaseUrl:string;anonKey:string;serviceKey:string;ticketSecret:string;bucket:string;origins:string[]};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const isUuid=(value:unknown):value is string=>typeof value==='string'&&value.length===36&&uuid.test(value);
const encoder=new TextEncoder(),MAX_RANGE=1024*1024,TTL=30;
class Failure extends Error{constructor(readonly status:number,readonly code:string){super(code);}}
const encode=(bytes:Uint8Array)=>btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const decode=(text:string)=>Uint8Array.from(atob(text.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
async function bounded(body:ReadableStream<Uint8Array>|null,limit:number){
 if(!body)throw new Failure(503,'empty_body');
 const reader=body.getReader();const chunks:Uint8Array[]=[];let size=0;
 try{for(;;){const part=await reader.read();if(part.done)break;size+=part.value.length;if(size>limit)throw new Failure(413,'body_too_large');chunks.push(part.value);}}
 catch(error){await reader.cancel().catch(()=>{});throw error;}finally{reader.releaseLock();}
 const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}return bytes;
}
type Binding={id:string;revision:number;catalog_revision:number;bucket:string;object_key:string;bytes:string;sha256:string;object_id:string;version_id:string;etag:string};
const bindingKeys=['id','revision','catalog_revision','bucket','object_key','bytes','sha256','object_id','version_id','etag'] as const;
function validateBinding(raw:unknown,id:string,bucket:string):Binding{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw new Failure(503,'invalid_binding');
 const b=raw as Binding;
 if(Object.keys(b).sort().join()!==[...bindingKeys].sort().join()||b.id!==id||b.bucket!==bucket
 ||typeof b.sha256!=='string'||b.sha256.length!==64||!/^[0-9a-f]{64}$/.test(b.sha256)
 ||b.object_key!==`verified/${id}/${b.sha256}.mp4`
 ||typeof b.bytes!=='string'||!/^[1-9][0-9]{0,15}$/.test(b.bytes)||!Number.isSafeInteger(Number(b.bytes))||String(Number(b.bytes))!==b.bytes
 ||!isUuid(b.object_id)||!isUuid(b.version_id)
 ||typeof b.etag!=='string'||!b.etag.endsWith('"')||!/^"[\x21\x23-\x7e]{1,512}"$/.test(b.etag)
 ||![b.revision,b.catalog_revision].every(v=>Number.isInteger(v)&&v>=0&&v<=2147483647))throw new Failure(503,'invalid_binding');
 return b;
}
const fingerprint=async(b:Binding)=>encode(new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(JSON.stringify(bindingKeys.map(k=>b[k]))))));
type Ticket={v:2;user:string;recording:string;download:boolean;binding:string;issued:number;expires:number};
export function createRecordingHandler(env:RecordingEnvironment,fetcher:typeof fetch=fetch,now:()=>number=Date.now){
 const seconds=()=>Math.floor(now()/1000);
 const key=()=>crypto.subtle.importKey('raw',encoder.encode(env.ticketSecret),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
 async function sign(ticket:Ticket){const payload=encode(encoder.encode(JSON.stringify(ticket)));return payload+'.'+encode(new Uint8Array(await crypto.subtle.sign('HMAC',await key(),encoder.encode(payload))));}
 async function verify(raw:string,user:string):Promise<Ticket>{
  try{
   if(raw.length>1024||!/^[-_a-zA-Z0-9]+\.[-_a-zA-Z0-9]+$/.test(raw))throw 0;
   const [payload,signature]=raw.split('.');if(!await crypto.subtle.verify('HMAC',await key(),decode(signature),encoder.encode(payload)))throw 0;
   const t=JSON.parse(new TextDecoder().decode(decode(payload))) as Ticket;
   if(t.v!==2||t.user!==user||!isUuid(t.recording)||typeof t.download!=='boolean'||typeof t.binding!=='string'||!/^[-_a-zA-Z0-9]{43}$/.test(t.binding)||!Number.isSafeInteger(t.issued)||!Number.isSafeInteger(t.expires)||t.expires-t.issued!==TTL||t.issued>seconds()||t.expires<=seconds())throw 0;
   return t;
  }catch{throw new Failure(401,'invalid_ticket');}
 }
 return async(req:Request):Promise<Response>=>{
  const origin=req.headers.get('origin');const headers:Record<string,string>={'Cache-Control':'private, no-store','Vary':'Origin, Authorization','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
  if(origin&&env.origins.includes(origin))Object.assign(headers,{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization,apikey,content-type,range,x-client-info','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Access-Control-Expose-Headers':'Content-Range,Accept-Ranges,Content-Length,X-Recording-Representation'});
  const reply=(status:number,data:unknown)=>new Response(JSON.stringify(data),{status,headers:{...headers,'Content-Type':'application/json'}});
  try{
   if(origin&&!env.origins.includes(origin))throw new Failure(403,'origin_denied');
   if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
   if(!['GET','POST'].includes(req.method))throw new Failure(405,'method_not_allowed');
   const base=new URL(env.supabaseUrl);
   if(!env.enabled||base.protocol!=='https:'||base.username||base.password||base.search||base.hash||base.pathname!=='/'||!env.anonKey||!env.serviceKey||env.ticketSecret.length<32||env.bucket!=='lecture-recordings')throw new Failure(503,'delivery_unconfigured');
   const signal=AbortSignal.any([req.signal,AbortSignal.timeout(10000)]);
   async function remote(path:string,init:RequestInit={}){const response=await fetcher(base.origin+path,{...init,signal,redirect:'error'});if(!response.ok){await response.body?.cancel();throw new Failure(response.status===401?401:503,'upstream_unavailable');}return response;}
   async function json(path:string,init:RequestInit){const response=await remote(path,init);return JSON.parse(new TextDecoder().decode(await bounded(response.body,65536)));}
   const bearer=req.headers.get('authorization');if(!bearer||bearer.length>8192||!/^Bearer \S+$/.test(bearer))throw new Failure(401,'authentication_required');
   const user=await json('/auth/v1/user',{headers:{apikey:env.anonKey,Authorization:bearer}});
   if(!isUuid(user?.id))throw new Failure(401,'invalid_identity');
   const serviceHeaders={apikey:env.serviceKey,Authorization:'Bearer '+env.serviceKey};
   async function resolve(recording:string,download:boolean){
    const binding=await json('/rest/v1/rpc/lecture_recording_delivery',{method:'POST',headers:{...serviceHeaders,'Content-Type':'application/json'},body:JSON.stringify({p_recording:recording,p_user:user.id,p_download:download})});
    if(binding===null)throw new Failure(403,'recording_denied');
    return validateBinding(binding,recording,env.bucket);
   }
   async function privateVersionedBucket(){
    const bucket=await json('/storage/v1/bucket/'+env.bucket,{headers:serviceHeaders});
    if(bucket?.id!==env.bucket||bucket.public!==false||bucket.versioning_status!=='ENABLED')throw new Failure(503,'versioned_private_bucket_required');
   }
   async function versionInfo(binding:Binding){
    const info=await json(`/storage/v1/object/info/${env.bucket}/${binding.object_key}?versionId=${binding.version_id}`,{headers:serviceHeaders});
    if(info?.id!==binding.object_id||info.version!==binding.version_id||info.name!==binding.object_key
    ||info.bucket_id!==env.bucket||info.is_versioned!==true||info.is_delete_marker!==false
    ||info.size!==Number(binding.bytes)||info.content_type!=='video/mp4')throw new Failure(503,'invalid_version_info');
   }
   if(req.method==='POST'){
    let body;try{body=JSON.parse(new TextDecoder().decode(await bounded(req.body,2048)));}catch(error){if(error instanceof Failure)throw error;throw new Failure(400,'invalid_request');}
    if(!body||!isUuid(body.recording)||typeof body.download!=='boolean')throw new Failure(400,'invalid_request');
    const binding=await resolve(body.recording,body.download);const issued=seconds();
    const representation=await fingerprint(binding);
    return reply(200,{ticket:await sign({v:2,user:user.id,recording:body.recording,download:body.download,binding:representation,issued,expires:issued+TTL}),expires_at:new Date((issued+TTL)*1000).toISOString(),max_range_bytes:MAX_RANGE,representation,bytes:binding.bytes});
   }
   const ticket=await verify(new URL(req.url).searchParams.get('ticket')??'',user.id);
   const match=/^bytes=(\d+)-(\d+)$/.exec(req.headers.get('range')??'');
   const start=Number(match?.[1]),end=Number(match?.[2]);
   if(!match||!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||end<start||end-start+1>MAX_RANGE)throw new Failure(416,'bounded_range_required');
   const binding=await resolve(ticket.recording,ticket.download);
   if(await fingerprint(binding)!==ticket.binding)throw new Failure(409,'recording_changed');
   if(start>=Number(binding.bytes))throw new Failure(416,'bounded_range_required');
   await privateVersionedBucket();await versionInfo(binding);
   const source=await remote(`/storage/v1/object/${env.bucket}/${binding.object_key}?versionId=${binding.version_id}`,{headers:{...serviceHeaders,Range:`bytes=${start}-${end}`,'If-Match':binding.etag,'Accept-Encoding':'identity'}});
   const range=/^bytes (\d+)-(\d+)\/(\d+)$/.exec(source.headers.get('content-range')??'');
   const first=Number(range?.[1]),last=Number(range?.[2]),total=Number(range?.[3]);
   if(source.status!==206||!range||![first,last,total].every(Number.isSafeInteger)||total!==Number(binding.bytes)||total<=start||first!==start||last!==Math.min(end,total-1)||source.headers.get('etag')!==binding.etag||source.headers.get('content-length')!==String(last-first+1)||source.headers.get('content-type')?.split(';')[0]!=='video/mp4'||(source.headers.get('content-encoding')&&source.headers.get('content-encoding')!=='identity')){await source.body?.cancel();throw new Failure(503,'invalid_media_response');}
   const bytes=await bounded(source.body,MAX_RANGE);if(bytes.length!==last-first+1)throw new Failure(503,'invalid_media_length');
   // Gate again after reading so a withdrawal/deletion during I/O cannot publish bytes.
   await versionInfo(binding);await privateVersionedBucket();
   if(await fingerprint(await resolve(ticket.recording,ticket.download))!==ticket.binding)throw new Failure(409,'recording_changed');
   if(ticket.expires<=seconds())throw new Failure(401,'ticket_expired');
   return new Response(bytes,{status:206,headers:{...headers,'Content-Type':'video/mp4','Content-Length':String(bytes.length),'Content-Range':`bytes ${first}-${last}/${total}`,'Accept-Ranges':'bytes','X-Recording-Representation':ticket.binding,'Content-Disposition':`${ticket.download?'attachment':'inline'}; filename="recording.mp4"`}});
  }catch(error){return reply(error instanceof Failure?error.status:503,{error:error instanceof Failure?error.code:'delivery_unavailable'});}
 };
}
