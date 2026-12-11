import type {CompletedRecordingOutput} from './provider.ts';
type Config={enabled:boolean;url:string;serviceKey:string};
export type RecordingStorageProbe={objectKey:string;bytes:string;etag:string;prefixSha256:string};
const uuid='[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
async function bounded(response:Response,limit:number,signal:AbortSignal){
 const reader=response.body?.getReader();if(!reader)throw new Error();const chunks:Uint8Array[]=[];let size=0;
 try{for(;;){signal.throwIfAborted();const part=await reader.read();signal.throwIfAborted();if(part.done)break;size+=part.value.length;if(size>limit)throw new Error();chunks.push(part.value);}}
 catch(error){await reader.cancel().catch(()=>{});throw error;}finally{reader.releaseLock();}
 const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}return bytes;
}
/** Read-only sample, NOT proof of full MP4 validity, playable media or permanent immutability. */
export function createRecordingStorageProbe(config:Config,fetcher:typeof fetch=fetch){
 return async(evidence:CompletedRecordingOutput,cancel?:AbortSignal):Promise<RecordingStorageProbe>=>{
  try{
   const base=new URL(config.url);
   if(!config.enabled||!config.serviceKey||base.protocol!=='https:'||base.username||base.password||base.search||base.hash||base.pathname!=='/')throw new Error();
   if(evidence.state!=='complete'||!new RegExp('^'+uuid+'\\.mp4$').test(evidence.objectKey)||!/^EG_[A-Za-zA-Z0-9_-]{1,128}$/.test(evidence.id)||!new RegExp('^yhub-lecture-'+uuid+'$').test(evidence.room)||!/^\d{1,19}$/.test(evidence.bytes)||!/^\d{1,19}$/.test(evidence.duration))throw new Error();
   const total=BigInt(evidence.bytes);if(total<24n||total>9223372036854775807n||String(total)!==evidence.bytes||BigInt(evidence.duration)<=0n||BigInt(evidence.duration)>9223372036854775807n)throw new Error();
   const signal=AbortSignal.any([AbortSignal.timeout(15000),...(cancel?[cancel]:[])]);
   const headers={apikey:config.serviceKey,Authorization:'Bearer '+config.serviceKey,'Accept-Encoding':'identity'};
   async function request(path:string,init:RequestInit={}){
    signal.throwIfAborted();const response=await fetcher(base.origin+path,{...init,headers:{...headers,...init.headers},signal,redirect:'error'});
    if(signal.aborted||!response.ok){await response.body?.cancel();throw new Error();}return response;
   }
   async function privateBucket(){const response=await request('/storage/v1/bucket/lecture-recordings');const bucket=JSON.parse(new TextDecoder().decode(await bounded(response,4096,signal)));if(bucket.id!=='lecture-recordings'||bucket.public!==false)throw new Error();}
   const path='/storage/v1/object/lecture-recordings/'+evidence.objectKey;
   function metadata(response:Response){
    const etag=response.headers.get('etag')??'';
    if(response.headers.get('content-type')?.split(';')[0]!=='video/mp4'||(response.headers.get('content-encoding')&&response.headers.get('content-encoding')!=='identity')||!/^"[\x21\x23-\x7e]{1,128}"$/.test(etag))throw new Error();return etag;
   }
   async function head(){const response=await request(path,{method:'HEAD'});try{if(response.status!==200||response.headers.get('content-length')!==evidence.bytes)throw new Error();return metadata(response);}finally{await response.body?.cancel();}}
   await privateBucket();const etag=await head();const length=Number(total<4096n?total:4096n),end=length-1;
   const sample=await request(path,{headers:{Range:`bytes=0-${end}`,'If-Match':etag}});
   try{if(sample.status!==206||metadata(sample)!==etag||sample.headers.get('content-range')!==`bytes 0-${end}/${evidence.bytes}`||sample.headers.get('content-length')!==String(length))throw new Error();}
   catch(error){await sample.body?.cancel();throw error;}
   const bytes=await bounded(sample,length,signal);if(bytes.length!==length)throw new Error();
   const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),boxSize=view.getUint32(0);
   const ascii=(offset:number)=>String.fromCharCode(...bytes.slice(offset,offset+4));
   if(ascii(4)!=='ftyp'||boxSize<16||boxSize>length||boxSize%4!==0)throw new Error();
   const brands=[ascii(8)];for(let i=16;i<boxSize;i+=4)brands.push(ascii(i));
   if(!brands.some(brand=>['isom','iso2','mp41','mp42','avc1'].includes(brand)))throw new Error();
   if(await head()!==etag)throw new Error();await privateBucket();signal.throwIfAborted();
   const hash=await crypto.subtle.digest('SHA-256',bytes);signal.throwIfAborted();
   return {objectKey:evidence.objectKey,bytes:evidence.bytes,etag,prefixSha256:Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')};
  }catch{throw new Error('Recording storage evidence unavailable');}
 };
}
