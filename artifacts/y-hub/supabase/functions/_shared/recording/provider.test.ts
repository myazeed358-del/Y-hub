// @vitest-environment node
import {beforeEach,expect,it,vi} from 'vitest';
import {createRecordingProvider,type RecordingProviderConfig,RecordingProviderError} from './provider';
const lecture='11111111-1111-4111-8111-111111111111',recording='22222222-2222-4222-8222-222222222222',room='yhub-lecture-'+lecture,id='EG_test';
const config:RecordingProviderConfig={enabled:true,url:'wss://media.test',apiKey:'test-api',apiSecret:'test-server-secret-at-least-32-characters',s3:{endpoint:'https://storage.test/storage/v1/s3',region:'test-region',accessKey:'test-storage-key',secret:'test-storage-secret'}};
const fetcher=vi.fn<typeof fetch>();const json=(body:unknown)=>new Response(JSON.stringify(body));
const api=()=>createRecordingProvider(config,fetcher);
beforeEach(()=>{fetcher.mockReset();fetcher.mockResolvedValue(json({egressId:id,roomName:room,status:'EGRESS_STARTING'}));});
it('requests composite MP4 in the private bucket using a server-scoped grant',async()=>{
 const result=await api().start(lecture,recording);expect(result).toEqual({id,room,state:'starting'});
 const [url,init]=fetcher.mock.calls[0];expect(url).toBe('https://media.test/twirp/livekit.Egress/StartRoomCompositeEgress');expect(init?.redirect).toBe('error');
 const body=JSON.parse(String(init?.body));expect(body).toEqual({roomName:room,layout:'grid',audioOnly:false,videoOnly:false,fileOutputs:[{fileType:'MP4',filepath:recording+'.mp4',disableManifest:true,s3:{...config.s3,bucket:'lecture-recordings',forcePathStyle:true}}]});
 const token=new Headers(init?.headers).get('Authorization')!.slice(7);const [header,payload,signature]=token.split('.');const claims=JSON.parse(Buffer.from(payload,'base64url').toString());expect(claims.video).toEqual({roomRecord:true,room});expect(claims.exp-claims.nbf).toBe(35);
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(config.apiSecret),{name:'HMAC',hash:'SHA-256'},false,['verify']);expect(await crypto.subtle.verify('HMAC',key,Buffer.from(signature,'base64url'),new TextEncoder().encode(header+'.'+payload))).toBe(true);
 expect(JSON.stringify(result)).not.toContain('secret');
});
it('rechecks exact egress and room before stopping and reports ending honestly',async()=>{
 fetcher.mockResolvedValueOnce(json({items:[{egressId:id,roomName:room,status:1}]})).mockResolvedValueOnce(json({egressId:id,roomName:room,status:2}));
 const {stop}=api();expect((await stop(lecture,id)).state).toBe('ending');expect(JSON.parse(String(fetcher.mock.calls[0][1]?.body))).toEqual({roomName:room,egressId:id});expect(JSON.parse(String(fetcher.mock.calls[1][1]?.body))).toEqual({egressId:id});
});
it.each([2,3,4,5,6])('does not repeat stop for provider state %s',async status=>{
 fetcher.mockResolvedValue(json({items:[{egress_id:id,room_name:room,status}]}));await api().stop(lecture,id);expect(fetcher).toHaveBeenCalledOnce();
});
it.each([{egressId:'EG_other',roomName:room,status:1},{egressId:id,roomName:'foreign',status:1},{egressId:id,roomName:room,status:99}])('rejects mismatched provider job before mutation',async item=>{
 fetcher.mockResolvedValue(json({items:[item]}));await expect(api().stop(lecture,id)).rejects.toMatchObject({ambiguous:false});expect(fetcher).toHaveBeenCalledOnce();
});
it('does not retry an ambiguous start or expose upstream credentials',async()=>{
 fetcher.mockRejectedValue(new Error('test-storage-secret'));await expect(api().start(lecture,recording)).rejects.toMatchObject({ambiguous:true});expect(fetcher).toHaveBeenCalledOnce();
});
it('marks invalid start acknowledgements ambiguous rather than safe to repeat',async()=>{
 fetcher.mockResolvedValue(json({egressId:id,roomName:'foreign',status:1}));await expect(api().start(lecture,recording)).rejects.toMatchObject({ambiguous:true});expect(fetcher).toHaveBeenCalledOnce();
});
it('rejects disabled, insecure and malformed inputs before transport',async()=>{
 await expect(createRecordingProvider({...config,enabled:false},fetcher).start(lecture,recording)).rejects.toBeInstanceOf(RecordingProviderError);
 await expect(createRecordingProvider({...config,url:'ws://media.test'},fetcher).start(lecture,recording)).rejects.toBeInstanceOf(RecordingProviderError);
 await expect(api().start('../foreign',recording)).rejects.toBeInstanceOf(RecordingProviderError);await expect(api().stop(lecture,'foreign')).rejects.toBeInstanceOf(RecordingProviderError);expect(fetcher).not.toHaveBeenCalled();
});
it('treats missing or duplicate jobs as unknown rather than stopped',async()=>{
 for(const items of [[],[{egressId:id,roomName:room},{egressId:id,roomName:room}]]){fetcher.mockResolvedValue(json({items}));await expect(api().status(lecture,id)).rejects.toMatchObject({ambiguous:false});}
});

it('can stop an existing job after upload credentials become unavailable',async()=>{
 fetcher.mockResolvedValueOnce(json({items:[{egressId:id,roomName:room,status:1}]})).mockResolvedValueOnce(json({egressId:id,roomName:room,status:2}));
 const provider=createRecordingProvider({...config,s3:{endpoint:'',region:'',accessKey:'',secret:''}},fetcher);expect((await provider.stop(lecture,id)).state).toBe('ending');
 await expect(provider.start(lecture,recording)).rejects.toMatchObject({ambiguous:false});expect(fetcher).toHaveBeenCalledTimes(2);
});

const discoveryItem=()=>({egressId:id,roomName:room,status:1,roomComposite:{roomName:room,fileOutputs:[{filepath:recording+'.mp4',s3:{bucket:'lecture-recordings',endpoint:config.s3.endpoint}}]}});
it('discovers an ambiguous start by exact reserved output without sending a mutation',async()=>{
 fetcher.mockResolvedValue(json({items:[discoveryItem()]}));
 expect(await api().findByOutput(lecture,recording)).toEqual({id,room,state:'active'});
 expect(fetcher).toHaveBeenCalledOnce();expect(String(fetcher.mock.calls[0][0])).toContain('/ListEgress');
 expect(JSON.parse(String(fetcher.mock.calls[0][1]?.body))).toEqual({roomName:room});
});
it('supports protobuf snake-case request fields without exposing storage details',async()=>{
 const item=discoveryItem();fetcher.mockResolvedValue(json({items:[{egress_id:id,room_name:room,status:'EGRESS_COMPLETE',room_composite:{room_name:room,file_outputs:item.roomComposite.fileOutputs}}]}));
 expect(await api().findByOutput(lecture,recording)).toEqual({id,room,state:'complete'});
});
it('does not infer failure from missing or unrelated provider history',async()=>{
 for(const items of [[],[{...discoveryItem(),roomComposite:{roomName:room,fileOutputs:[{filepath:'other.mp4'}]}}],[{egressId:id,roomName:room,fileResults:[{filename:recording+'.mp4'}]}]]){
  fetcher.mockResolvedValue(json({items}));expect(await api().findByOutput(lecture,recording)).toBeNull();
 }
});
it('rejects duplicate matches rather than choosing an arbitrary recording',async()=>{
 fetcher.mockResolvedValue(json({items:[discoveryItem(),{...discoveryItem(),egressId:'EG_other'}]}));await expect(api().findByOutput(lecture,recording)).rejects.toBeInstanceOf(RecordingProviderError);
});
it.each(['bucket','endpoint','room','status','multiple'])('rejects conflicting discovery evidence: %s',async kind=>{
 const item=discoveryItem();
 if(kind==='bucket')item.roomComposite.fileOutputs[0].s3.bucket='public';
 if(kind==='endpoint')item.roomComposite.fileOutputs[0].s3.endpoint='https://foreign.test';
 if(kind==='room')item.roomName='foreign';
 if(kind==='status')item.status=99;
 if(kind==='multiple')item.roomComposite.fileOutputs.push({...item.roomComposite.fileOutputs[0],filepath:'extra.mp4'});
 fetcher.mockResolvedValue(json({items:[item]}));await expect(api().findByOutput(lecture,recording)).rejects.toBeInstanceOf(RecordingProviderError);
});
it('fails closed on unavailable history and invalid job input',async()=>{
 await expect(api().findByOutput(lecture,'bad')).rejects.toBeInstanceOf(RecordingProviderError);expect(fetcher).not.toHaveBeenCalled();
 fetcher.mockRejectedValue(new Error('private-upstream-detail'));await expect(api().findByOutput(lecture,recording)).rejects.toMatchObject({ambiguous:false});expect(fetcher).toHaveBeenCalledOnce();
});

const completedItem=()=>({...discoveryItem(),status:3,roomComposite:{roomName:room,fileOutputs:[{filepath:recording+'.mp4',fileType:'MP4',s3:{bucket:'lecture-recordings',endpoint:config.s3.endpoint}}]},fileResults:[{filename:recording+'.mp4',size:'2048',duration:'1000000000',location:'https://private.example/token'}]});
it('returns exact completed output evidence without URLs or storage credentials',async()=>{
 fetcher.mockResolvedValue(json({items:[completedItem()]}));expect(await api().completedOutput(lecture,recording,id)).toEqual({id,room,state:'complete',objectKey:recording+'.mp4',bytes:'2048',duration:'1000000000'});expect(fetcher).toHaveBeenCalledOnce();expect(JSON.parse(String(fetcher.mock.calls[0][1]?.body))).toEqual({roomName:room,egressId:id});
});
it('accepts snake-case protobuf fields and preserves int64 precision',async()=>{
 const item=completedItem();fetcher.mockResolvedValue(json({items:[{egress_id:id,room_name:room,status:'EGRESS_COMPLETE',room_composite:{room_name:room,file_outputs:[{...item.roomComposite.fileOutputs[0],fileType:1}]},file_results:[{filename:recording+'.mp4',size:'9007199254740993',duration:'9223372036854775807'}]}]}));
 expect((await api().completedOutput(lecture,recording,id)).bytes).toBe('9007199254740993');
});
it.each([0,1,2,4,5,6])('never accepts non-complete state %s as output evidence',async status=>{
 fetcher.mockResolvedValue(json({items:[{...completedItem(),status}]}));await expect(api().completedOutput(lecture,recording,id)).rejects.toBeInstanceOf(RecordingProviderError);
});
it.each(['0','-1','1.5','1e3','01','9223372036854775808','bad'])('rejects invalid reported size/duration %s',async value=>{
 for(const field of ['size','duration']){const item=completedItem();Object.assign(item.fileResults[0],{[field]:value});fetcher.mockResolvedValue(json({items:[item]}));await expect(api().completedOutput(lecture,recording,id)).rejects.toBeInstanceOf(RecordingProviderError);}
});
it.each(['filename','path','bucket','endpoint','type','room','id','duplicate','missing'])('rejects conflicting completion evidence: %s',async kind=>{
 const item=completedItem();
 if(kind==='filename')item.fileResults[0].filename='folder/'+recording+'.mp4';
 if(kind==='path')item.roomComposite.fileOutputs[0].filepath='foreign.mp4';
 if(kind==='bucket')item.roomComposite.fileOutputs[0].s3.bucket='public';
 if(kind==='endpoint')item.roomComposite.fileOutputs[0].s3.endpoint='https://foreign.test';
 if(kind==='type')item.roomComposite.fileOutputs[0].fileType='OGG';
 if(kind==='room')item.roomName='foreign';
 if(kind==='id')item.egressId='EG_foreign';
 if(kind==='duplicate')item.fileResults.push(item.fileResults[0]);
 if(kind==='missing')item.fileResults=[];
 fetcher.mockResolvedValue(json({items:[item]}));await expect(api().completedOutput(lecture,recording,id)).rejects.toBeInstanceOf(RecordingProviderError);
});
it('does not trust result location as identity or download it',async()=>{
 const item=completedItem();item.fileResults[0].filename='wrong.mp4';item.fileResults[0].location='https://storage.test/'+recording+'.mp4';fetcher.mockResolvedValue(json({items:[item]}));await expect(api().completedOutput(lecture,recording,id)).rejects.toThrow();expect(fetcher).toHaveBeenCalledOnce();
});
it('rejects rounded numeric metadata, duplicate history and invalid identifiers',async()=>{
 await expect(api().completedOutput(lecture,'invalid',id)).rejects.toThrow();expect(fetcher).not.toHaveBeenCalled();
 const item=completedItem();fetcher.mockResolvedValue(json({items:[{...item,fileResults:[{...item.fileResults[0],size:9007199254740992}]}]}));await expect(api().completedOutput(lecture,recording,id)).rejects.toThrow();
 fetcher.mockResolvedValue(json({items:[item,item]}));await expect(api().completedOutput(lecture,recording,id)).rejects.toThrow();
});
