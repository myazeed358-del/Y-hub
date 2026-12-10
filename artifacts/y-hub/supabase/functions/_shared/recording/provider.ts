/** Server-only Egress transport. The caller MUST authorize and durably reserve each job.
 * Intentionally has no HTTP endpoint or browser control until that coordinator exists. */
export interface RecordingProviderConfig {enabled:boolean;url:string;apiKey:string;apiSecret:string;s3:{endpoint:string;region:string;accessKey:string;secret:string}}
export type RecordingState='starting'|'active'|'ending'|'complete'|'failed'|'aborted'|'limit_reached';
export interface RecordingReceipt {id:string;room:string;state:RecordingState}
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const egressId=/^EG_[a-zA-Z0-9_-]{1,128}$/;
const states:RecordingState[]=['starting','active','ending','complete','failed','aborted','limit_reached'];
const text=new TextEncoder();
const encode=(data:Uint8Array)=>btoa(Array.from(data,c=>String.fromCharCode(c)).join('')).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
export class RecordingProviderError extends Error {
 constructor(readonly ambiguous:boolean){super(ambiguous?'Recording command outcome unknown; reconcile before retry':'Recording provider unavailable or invalid');}
}
export function createRecordingProvider(config:RecordingProviderConfig,fetcher:typeof fetch=fetch){
 function room(lecture:string){if(!uuid.test(lecture))throw new RecordingProviderError(false);return 'yhub-lecture-'+lecture;}
 function configured(output:boolean){
  try{const endpoint=new URL(config.url);
   if(!config.enabled||endpoint.protocol!=='wss:'||endpoint.username||endpoint.password||endpoint.search||endpoint.hash||!config.apiKey||config.apiSecret.length<32)throw 0;
   if(output){const s3=new URL(config.s3.endpoint);if(s3.protocol!=='https:'||s3.username||s3.password||s3.search||s3.hash||!config.s3.region||!config.s3.accessKey||!config.s3.secret)throw 0;}
   endpoint.protocol='https:';return endpoint;
  }catch{throw new RecordingProviderError(false);}
 }
 async function request(method:string,body:unknown,expectedRoom:string,mutation:boolean):Promise<Record<string,unknown>>{
  const endpoint=configured(method==='StartRoomCompositeEgress');endpoint.pathname='/twirp/livekit.Egress/'+method;
  const issued=Math.floor(Date.now()/1000),header=encode(text.encode('{"alg":"HS256","typ":"JWT"}'));
  const payload=encode(text.encode(JSON.stringify({iss:config.apiKey,nbf:issued-5,exp:issued+30,video:{roomRecord:true,room:expectedRoom}})));
  const key=await crypto.subtle.importKey('raw',text.encode(config.apiSecret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const token=header+'.'+payload+'.'+encode(new Uint8Array(await crypto.subtle.sign('HMAC',key,text.encode(header+'.'+payload))));
  try{
   const response=await fetcher(endpoint.href,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(8000)});
   if(!response.ok)throw new RecordingProviderError(mutation); // Even an HTTP failure may follow an accepted command.
   const raw=await response.text();if(raw.length>65536)throw new RecordingProviderError(mutation);
   const data=JSON.parse(raw);if(!data||typeof data!=='object'||Array.isArray(data))throw new RecordingProviderError(mutation);return data;
  }catch{throw new RecordingProviderError(mutation);}
 }
 function receipt(data:Record<string,unknown>,expectedRoom:string,expectedId?:string):RecordingReceipt{
  const id=data.egressId??data.egress_id,actualRoom=data.roomName??data.room_name;
  const state=data.status??0;const index=typeof state==='number'?state:typeof state==='string'?states.indexOf(state.replace(/^EGRESS_/,'').toLowerCase() as RecordingState):-1;
  if(typeof id!=='string'||!egressId.test(id)||actualRoom!==expectedRoom||(expectedId&&id!==expectedId)||!Number.isInteger(index)||index<0||index>=states.length)throw new RecordingProviderError(false);
  return {id,room:expectedRoom,state:states[index]};
 }
 async function getStatus(lecture:string,id:string):Promise<RecordingReceipt>{
   const expectedRoom=room(lecture);if(!egressId.test(id))throw new RecordingProviderError(false);
   const data=await request('ListEgress',{roomName:expectedRoom,egressId:id},expectedRoom,false);
   if(!Array.isArray(data.items)||data.items.length!==1)throw new RecordingProviderError(false);
   return receipt(data.items[0] as Record<string,unknown>,expectedRoom,id);
 }
 return {
  async start(lecture:string,recording:string):Promise<RecordingReceipt>{
   const expectedRoom=room(lecture);if(!uuid.test(recording))throw new RecordingProviderError(false);
   const data=await request('StartRoomCompositeEgress',{roomName:expectedRoom,layout:'grid',audioOnly:false,videoOnly:false,fileOutputs:[{fileType:'MP4',filepath:recording+'.mp4',disableManifest:true,s3:{...config.s3,bucket:'lecture-recordings',forcePathStyle:true}}]},expectedRoom,true);
   try{return receipt(data,expectedRoom);}catch{throw new RecordingProviderError(true);}
  },
  status:getStatus,
  /** Read-only discovery after an ambiguous start. Null is NOT proof that start failed:
   * provider history may be delayed or expired. Never release a reservation on null. */
  async findByOutput(lecture:string,recording:string):Promise<RecordingReceipt|null>{
   const expectedRoom=room(lecture);if(!uuid.test(recording))throw new RecordingProviderError(false);
   const data=await request('ListEgress',{roomName:expectedRoom},expectedRoom,false);
   if(!Array.isArray(data.items))throw new RecordingProviderError(false);
   const matches:RecordingReceipt[]=[];
   for(const value of data.items){
    if(!value||typeof value!=='object'||Array.isArray(value))throw new RecordingProviderError(false);
    const item=value as Record<string,unknown>;
    const composite=item.roomComposite??item.room_composite;
    if(!composite||typeof composite!=='object'||Array.isArray(composite))continue;
    const requestBody=composite as Record<string,unknown>;
    const outputs=requestBody.fileOutputs??requestBody.file_outputs;
    if(!Array.isArray(outputs))continue;
    const targets=outputs.filter(output=>output&&typeof output==='object'&&output.filepath===recording+'.mp4');
    if(targets.length===0)continue;
    // Match the original request, never a result URL or a filename suffix.
    if(targets.length!==1||outputs.length!==1||(requestBody.roomName??requestBody.room_name)!==expectedRoom)throw new RecordingProviderError(false);
    const target=targets[0];
    if(!target.s3||target.s3.bucket!=='lecture-recordings'||target.s3.endpoint!==config.s3.endpoint||!config.s3.endpoint)throw new RecordingProviderError(false);
    matches.push(receipt(item,expectedRoom));
   }
   if(matches.length>1)throw new RecordingProviderError(false);
   return matches[0]??null;
  },
  async stop(lecture:string,id:string):Promise<RecordingReceipt>{
   const current=await getStatus(lecture,id);
   if(!['starting','active'].includes(current.state))return current;
   const data=await request('StopEgress',{egressId:id},current.room,true);
   try{return receipt(data,current.room,id);}catch{throw new RecordingProviderError(true);}
  },
 };
}
