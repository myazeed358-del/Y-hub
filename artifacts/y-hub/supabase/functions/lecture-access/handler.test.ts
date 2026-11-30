// @vitest-environment node
import {beforeEach,expect,it,vi} from 'vitest';
import {createLectureHandler,signToken,type LectureEnvironment} from './handler';
const student='00000000-0000-0000-0000-000000000001',lecture='00000000-0000-0000-0000-000000000002';
const env:LectureEnvironment={supabaseUrl:'https://isolated.test',anonKey:'public-test-key',serviceKey:'private-service-test-key',livekitUrl:'wss://media.test',apiKey:'test-api',apiSecret:'test-only-secret-at-least-32-characters',reconcileSecret:'test-scheduler-secret-at-least-32-characters',origins:['https://app.test']};
const fetcher=vi.fn<typeof fetch>();
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status});
// Existing authority cases use an open host-watch fixture; dedicated tests below exercise its transport.
const fixtureFetch:typeof fetch=async(input,init)=>{const url=String(input);if(url.endsWith('begin_lecture_watch_batch'))return json([]);if(url.endsWith('begin_lecture_observation'))return json({room:'yhub-lecture-'+lecture,revision:1,closed:false});if(url.endsWith('observe_lecture_hosts'))return json({room:'yhub-lecture-'+lecture,closed:false,stale:false});return fetcher(input,init);};
const call=(body:unknown,headers:Record<string,string>={Authorization:'Bearer real-session',Origin:'https://app.test'})=>createLectureHandler(env,fixtureFetch)(new Request('https://edge.test',{method:'POST',headers,body:JSON.stringify(body)}));
beforeEach(()=>{fetcher.mockReset();fetcher.mockImplementation(async input=>String(input).endsWith('/auth/v1/user')?json({id:student}):json({identity:student,name:'Student',room:'yhub-lecture-'+lecture,moderator:false}));});
it('signs short-lived scoped tokens and ignores forged identity, room and role fields',async()=>{
 const r=await call({action:'join',lectureId:lecture,identity:'forged',room:'foreign',moderator:true});expect(r.status).toBe(200);const data=await r.json();
 const [header,payload,signature]=data.token.split('.');const claims=JSON.parse(Buffer.from(payload,'base64url').toString());
 expect(claims.sub).toBe(student);expect(claims.video.room).toBe('yhub-lecture-'+lecture);expect(claims.video.roomAdmin).toBeUndefined();expect(JSON.parse(claims.metadata).moderator).toBe(false);expect(claims.exp-claims.nbf).toBe(35);
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(env.apiSecret),{name:'HMAC',hash:'SHA-256'},false,['verify']);
 expect(await crypto.subtle.verify('HMAC',key,Buffer.from(signature,'base64url'),new TextEncoder().encode(header+'.'+payload))).toBe(true);
 expect(JSON.stringify(data)).not.toContain(env.apiSecret);expect(r.headers.get('Cache-Control')).toBe('no-store');
});
it('fails closed on missing, expired or forged Auth sessions',async()=>{
 expect((await call({action:'join',lectureId:lecture},{})).status).toBe(401);
 fetcher.mockResolvedValue(json({error:'expired'},401));expect((await call({action:'join',lectureId:lecture})).status).toBe(401);expect(fetcher).toHaveBeenCalledTimes(1);
});
it('requires the database gate even after successful native Auth verification',async()=>{
 fetcher.mockResolvedValueOnce(json({id:student})).mockResolvedValueOnce(json({message:'denied'},403));expect((await call({action:'join',lectureId:lecture})).status).toBe(403);
});
it('rejects inconsistent permission receipts instead of minting a token',async()=>{
 fetcher.mockResolvedValueOnce(json({id:student})).mockResolvedValueOnce(json({identity:'other',room:'foreign',name:'x',moderator:true}));expect((await call({action:'join',lectureId:lecture})).status).toBe(503);
});
it('denies foreign origins and unconfigured providers',async()=>{
 expect((await call({action:'join',lectureId:lecture},{Origin:'https://foreign.test'})).status).toBe(403);
 const handler=createLectureHandler({...env,apiSecret:''},fetcher);expect((await handler(new Request('https://edge.test',{method:'POST'}))).status).toBe(503);expect(fetcher).not.toHaveBeenCalled();
});
it('records a durable block before provider removal and reports disconnection pending',async()=>{
 fetcher.mockResolvedValueOnce(json({id:student})).mockResolvedValueOnce(json(lecture)).mockRejectedValueOnce(new Error('provider offline'));
 const r=await call({action:'remove',lectureId:lecture,studentId:student,reason:'conduct issue'});expect(r.status).toBe(503);expect(await r.json()).toEqual({error:'disconnect_pending',blocked:true});
 expect(String(fetcher.mock.calls[1][0])).toContain('block_lecture_participant');expect(String(fetcher.mock.calls[2][0])).toContain('RemoveParticipant');
});
it('does not contact the provider when a removal lacks database authorization',async()=>{
 fetcher.mockResolvedValueOnce(json({id:student})).mockResolvedValueOnce(json({error:'denied'},403));expect((await call({action:'remove',lectureId:lecture,studentId:student,reason:'unauthorized'})).status).toBe(403);expect(fetcher).toHaveBeenCalledTimes(2);
});
it('restricts reconciliation to scheduler credentials',async()=>{
 expect((await call({action:'reconcile'})).status).toBe(403);expect(fetcher).not.toHaveBeenCalled();
});
it('reconciles current database membership and retries failed disconnects on the next run',async()=>{
 let failing=true;
 fetcher.mockImplementation(async input=>{
  const url=String(input);if(url.endsWith('ListRooms'))return json({rooms:[{name:'yhub-lecture-'+lecture},{name:'other-app'}]});
  if(url.endsWith('ListParticipants'))return json({participants:[{identity:student}]});
  if(url.includes('lecture_participant_authority'))return json({identity:student,room:'yhub-lecture-'+lecture,allowed:false,moderator:false});
  if(url.endsWith('RemoveParticipant')){if(failing)throw new Error('offline');return json({});}throw new Error('unexpected');
 });
 const headers={'x-reconcile-secret':env.reconcileSecret};let r=await call({action:'reconcile'},headers);expect(r.status).toBe(503);expect(await r.json()).toEqual({removed:0,failed:1});
 failing=false;r=await call({action:'reconcile'},headers);expect(r.status).toBe(200);expect(await r.json()).toEqual({removed:1,failed:0});
});
it('does not disconnect an authorized current participant',async()=>{
 fetcher.mockResolvedValueOnce(json({rooms:[{name:'yhub-lecture-'+lecture}]})).mockResolvedValueOnce(json({participants:[{identity:student,metadata:'{"moderator":false}'}]})).mockResolvedValueOnce(json({identity:student,room:'yhub-lecture-'+lecture,allowed:true,moderator:false}));
 const r=await call({action:'reconcile'},{'x-reconcile-secret':env.reconcileSecret});expect(await r.json()).toEqual({removed:0,failed:0});expect(fetcher).toHaveBeenCalledTimes(3);
});
it('pins token algorithm and never accepts caller-supplied expiry or issuer',async()=>{
 const token=await signToken('trusted','test-secret',{iss:'forged',exp:999999999999},0);const data=JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString());expect(data.iss).toBe('trusted');expect(data.exp).toBe(30);
});
it.each([true,false])('updates live moderator authority to %s without restarting or changing media permissions',async moderator=>{
 fetcher.mockResolvedValueOnce(json({rooms:[{name:'yhub-lecture-'+lecture}]}))
 .mockResolvedValueOnce(json({participants:[{identity:student,metadata:JSON.stringify({moderator:!moderator})}]}))
 .mockResolvedValueOnce(json({identity:student,room:'yhub-lecture-'+lecture,allowed:true,moderator}))
 .mockResolvedValueOnce(json({}));
 const response=await call({action:'reconcile'},{'x-reconcile-secret':env.reconcileSecret});expect(response.status).toBe(200);
 expect(String(fetcher.mock.calls[3][0])).toContain('UpdateParticipant');
 expect(JSON.parse(fetcher.mock.calls[3][1]!.body as string)).toEqual({room:'yhub-lecture-'+lecture,identity:student,metadata:JSON.stringify({moderator})});
});
it('fails closed on malformed or mismatched authority receipts',async()=>{
 for(const gate of [true,{identity:'foreign',room:'yhub-lecture-'+lecture,allowed:true,moderator:true},{identity:student,room:'yhub-lecture-'+lecture,allowed:false,moderator:true}]){
  fetcher.mockReset();fetcher.mockResolvedValueOnce(json({rooms:[{name:'yhub-lecture-'+lecture}]})).mockResolvedValueOnce(json({participants:[{identity:student}]})).mockResolvedValueOnce(json(gate));
  expect((await call({action:'reconcile'},{'x-reconcile-secret':env.reconcileSecret})).status).toBe(503);expect(fetcher).toHaveBeenCalledTimes(3);
 }
});
it('reports failed authority propagation for a later scheduler retry',async()=>{
 fetcher.mockResolvedValueOnce(json({rooms:[{name:'yhub-lecture-'+lecture}]})).mockResolvedValueOnce(json({participants:[{identity:student,metadata:'bad'}]})).mockResolvedValueOnce(json({identity:student,room:'yhub-lecture-'+lecture,allowed:true,moderator:true})).mockRejectedValueOnce(new Error('provider offline'));
 const response=await call({action:'reconcile'},{'x-reconcile-secret':env.reconcileSecret});expect(response.status).toBe(503);expect(await response.json()).toEqual({removed:0,failed:1});
});
it('removes the former instructor and promotes the current one without closing the room',async()=>{
 const current='00000000-0000-0000-0000-000000000003';
 fetcher.mockImplementation(async(input,init)=>{
  const url=String(input),args=JSON.parse(init?.body as string);
  if(url.endsWith('ListRooms'))return json({rooms:[{name:'yhub-lecture-'+lecture}]});
  if(url.endsWith('ListParticipants'))return json({participants:[{identity:student,metadata:'{"moderator":true}'},{identity:current,metadata:'{"moderator":false}'}]});
  if(url.endsWith('lecture_participant_authority'))return json({identity:args.p_user,room:'yhub-lecture-'+lecture,allowed:args.p_user===current,moderator:args.p_user===current});
  if(url.endsWith('RemoveParticipant')){expect(args.identity).toBe(student);return json({});}
  if(url.endsWith('UpdateParticipant')){expect(args.identity).toBe(current);return json({});}
  throw new Error('Unexpected room destruction or media change');
 });
 const response=await call({action:'reconcile'},{'x-reconcile-secret':env.reconcileSecret});expect(response.status).toBe(200);expect(await response.json()).toEqual({removed:1,failed:0});
 expect(fetcher.mock.calls.some(([url])=>String(url).endsWith('DeleteRoom'))).toBe(false);
});
const batchFixture:typeof fetch=async(input,init)=>String(input).endsWith('begin_lecture_watch_batch')?json([]):fetcher(input,init);
const rawCall=(body:unknown,headers:Record<string,string>={Authorization:'Bearer real-session',Origin:'https://app.test'})=>createLectureHandler(env,batchFixture)(new Request('https://edge.test',{method:'POST',headers,body:JSON.stringify(body)}));
it('commits explicit closure before deleting the provider room',async()=>{
 fetcher.mockResolvedValueOnce(json({id:student})).mockResolvedValueOnce(json({room:'yhub-lecture-'+lecture,closed:true})).mockResolvedValueOnce(json({}));
 const response=await rawCall({action:'end',lectureId:lecture});expect(response.status).toBe(200);expect(await response.json()).toEqual({closed:true});
 expect(String(fetcher.mock.calls[1][0])).toContain('end_online_lecture');expect(String(fetcher.mock.calls[2][0])).toContain('DeleteRoom');
});
it('does not delete a room without an authorized matching closure receipt',async()=>{
 for(const result of [json({error:'denied'},403),json({room:'foreign',closed:true})]){
  fetcher.mockReset();fetcher.mockResolvedValueOnce(json({id:student})).mockResolvedValueOnce(result);
  expect((await rawCall({action:'end',lectureId:lecture})).status).toBeGreaterThanOrEqual(400);expect(fetcher).toHaveBeenCalledTimes(2);
 }
});
it('reports a durable closure with pending physical disconnection',async()=>{
 fetcher.mockResolvedValueOnce(json({id:student})).mockResolvedValueOnce(json({room:'yhub-lecture-'+lecture,closed:true})).mockRejectedValueOnce(new Error('provider offline'));
 const response=await rawCall({action:'end',lectureId:lecture});expect(response.status).toBe(503);expect(await response.json()).toEqual({error:'room_disconnect_pending',closed:true});
});
it('treats a confirmed missing provider room as already closed',async()=>{
 fetcher.mockResolvedValueOnce(json({id:student})).mockResolvedValueOnce(json({room:'yhub-lecture-'+lecture,closed:true})).mockResolvedValueOnce(json({code:'not_found'},404));
 expect((await rawCall({action:'end',lectureId:lecture})).status).toBe(200);
});
it('retries previously closed rooms without accepting participants or restarting grace',async()=>{
 fetcher.mockResolvedValueOnce(json({rooms:[{name:'yhub-lecture-'+lecture}]})).mockResolvedValueOnce(json({room:'yhub-lecture-'+lecture,revision:5,closed:true})).mockResolvedValueOnce(json({}));
 expect((await rawCall({action:'reconcile'},{'x-reconcile-secret':env.reconcileSecret})).status).toBe(200);
 expect(String(fetcher.mock.calls[2][0])).toContain('DeleteRoom');expect(fetcher).toHaveBeenCalledTimes(3);
});
it.each([true,false])('uses the server host observation closure=%s and skips stale snapshots',async closed=>{
 fetcher.mockResolvedValueOnce(json({rooms:[{name:'yhub-lecture-'+lecture}]})).mockResolvedValueOnce(json({room:'yhub-lecture-'+lecture,revision:7,closed:false})).mockResolvedValueOnce(json({participants:[]})).mockResolvedValueOnce(json({room:'yhub-lecture-'+lecture,closed,stale:!closed}));
 if(closed)fetcher.mockResolvedValueOnce(json({}));
 expect((await rawCall({action:'reconcile'},{'x-reconcile-secret':env.reconcileSecret})).status).toBe(200);
 expect(JSON.parse(fetcher.mock.calls[3][1]!.body as string)).toEqual({p_lecture:lecture,p_revision:7,p_present:[]});expect(fetcher).toHaveBeenCalledTimes(closed?5:4);
});
it('does not treat a failed provider read as evidence of host absence',async()=>{
 fetcher.mockResolvedValueOnce(json({rooms:[{name:'yhub-lecture-'+lecture}]})).mockResolvedValueOnce(json({room:'yhub-lecture-'+lecture,revision:7,closed:false})).mockRejectedValueOnce(new Error('timeout'));
 expect((await rawCall({action:'reconcile'},{'x-reconcile-secret':env.reconcileSecret})).status).toBe(503);expect(fetcher).toHaveBeenCalledTimes(3);
});
it('continues watching disappeared provider rooms using tickets allocated before ListRooms',async()=>{
 fetcher.mockResolvedValueOnce(json([{room:'yhub-lecture-'+lecture,revision:11,closed:false}])).mockResolvedValueOnce(json({rooms:[]})).mockResolvedValueOnce(json({room:'yhub-lecture-'+lecture,closed:true,stale:false})).mockResolvedValueOnce(json({code:'not_found'},404));
 const response=await createLectureHandler(env,fetcher)(new Request('https://edge.test',{method:'POST',headers:{'x-reconcile-secret':env.reconcileSecret},body:JSON.stringify({action:'reconcile'})}));
 expect(response.status).toBe(200);expect(String(fetcher.mock.calls[0][0])).toContain('begin_lecture_watch_batch');
 expect(JSON.parse(fetcher.mock.calls[2][1]!.body as string)).toEqual({p_lecture:lecture,p_revision:11,p_present:[]});expect(String(fetcher.mock.calls[3][0])).toContain('DeleteRoom');
});
