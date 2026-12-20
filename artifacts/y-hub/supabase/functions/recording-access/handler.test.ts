// @vitest-environment node
import {beforeEach,expect,it,vi} from 'vitest';
import {createRecordingHandler,type RecordingEnvironment} from './handler';
const user='11111111-1111-4111-8111-111111111111',recording='22222222-2222-4222-8222-222222222222';
const env:RecordingEnvironment={enabled:true,supabaseUrl:'https://isolated.test',anonKey:'public-test',serviceKey:'private-test-service',ticketSecret:'dedicated-test-secret-at-least-32-characters',bucket:'lecture-recordings',origins:['https://app.test']};
const fetcher=vi.fn<typeof fetch>();let clock:number,allowed:boolean,identity:string,publicBucket:boolean,media:()=>Response,versioning:string;
let binding:Record<string,unknown>,info:()=>Record<string,unknown>;
const objectId='33333333-3333-4333-8333-333333333333',versionId='44444444-4444-4444-8444-444444444444',digest='b'.repeat(64);
const mediaHeaders={'Content-Type':'video/mp4','Content-Range':'bytes 0-3/8','Content-Length':'4',ETag:'"bound"'};
const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status});
const headers={Authorization:'Bearer test-session',Origin:'https://app.test'};
const handler=()=>createRecordingHandler(env,fetcher,()=>clock);
const issue=async(download=false)=>handler()(new Request('https://edge.test',{method:'POST',headers,body:JSON.stringify({recording,download,user:'forged',path:'foreign'})}));
const ticket=async(download=false)=>(await (await issue(download)).json()).ticket as string;
const read=(t:string,range='bytes=0-3',extra:Record<string,string>={})=>handler()(new Request('https://edge.test?ticket='+t,{headers:{...headers,Range:range,...extra}}));
beforeEach(()=>{
 clock=Date.parse('2026-12-05T00:00:00Z');allowed=true;identity=user;publicBucket=false;versioning='ENABLED';
 binding={id:recording,revision:2,catalog_revision:1,bucket:env.bucket,object_key:`verified/${recording}/${digest}.mp4`,bytes:'8',sha256:digest,object_id:objectId,version_id:versionId,etag:'"bound"'};
 info=()=>({id:binding.object_id,version:binding.version_id,name:binding.object_key,bucket_id:env.bucket,size:Number(binding.bytes),content_type:'video/mp4',is_versioned:true,is_delete_marker:false});
 media=()=>new Response(new Uint8Array([1,2,3,4]),{status:206,headers:mediaHeaders});
 fetcher.mockReset();fetcher.mockImplementation(async(input)=>{
  const url=String(input);if(url.endsWith('/auth/v1/user'))return json({id:identity});
  if(url.endsWith('/lecture_recording_delivery'))return json(allowed?binding:null);
  if(url.includes('/storage/v1/bucket/'))return json({id:env.bucket,public:publicBucket,versioning_status:versioning});
  if(url.includes('/storage/v1/object/info/'))return json(info());
  if(url.includes('/storage/v1/object/'))return media();
  throw new Error('Unexpected upstream');
 });
});
it('issues a 30-second identity-bound ticket without a storage URL or secrets',async()=>{
 const response=await issue();expect(response.status).toBe(200);const body=await response.json();const payload=JSON.parse(Buffer.from(body.ticket.split('.')[0],'base64url').toString());
 expect(payload).toMatchObject({v:2,user,recording,download:false});expect(payload.expires-payload.issued).toBe(30);expect(body.max_range_bytes).toBe(1048576);
 expect(JSON.stringify(body)).not.toContain(env.serviceKey);expect(JSON.stringify(body)).not.toContain('/storage/');expect(response.headers.get('Cache-Control')).toBe('private, no-store');
 const gate=fetcher.mock.calls.find(([url])=>String(url).includes('lecture_recording_delivery'))!;expect(JSON.parse(String(gate[1]?.body))).toEqual({p_recording:recording,p_user:user,p_download:false});
});
it('serves only a bounded range and checks current policy twice per part',async()=>{
 const t=await ticket();fetcher.mockClear();const response=await read(t);expect(response.status).toBe(206);expect([...new Uint8Array(await response.arrayBuffer())]).toEqual([1,2,3,4]);
 expect(response.headers.get('Content-Range')).toBe('bytes 0-3/8');expect(response.headers.get('Content-Disposition')).toContain('inline');
 expect(fetcher.mock.calls.filter(([u])=>String(u).includes('lecture_recording_delivery'))).toHaveLength(2);
 const storage=fetcher.mock.calls.find(([u])=>String(u).includes('/object/verified')||String(u).includes('/object/'+env.bucket))!;expect(String(storage[0])).toBe(env.supabaseUrl+'/storage/v1/object/'+env.bucket+'/'+binding.object_key+'?versionId='+versionId);expect(new Headers(storage[1]?.headers).get('If-Match')).toBe(binding.etag);expect(storage[1]?.redirect).toBe('error');
});
it('checks download policy separately and binds mode in the ticket',async()=>{
 const t=await ticket(true);const response=await read(t);expect(response.status).toBe(206);expect(response.headers.get('Content-Disposition')).toContain('attachment');
 for(const [,init] of fetcher.mock.calls.filter(([url])=>String(url).includes('lecture_recording_delivery')))expect(JSON.parse(String(init?.body)).p_download).toBe(true);
});
it('denies revoked access at issuance, renewal and every new range',async()=>{
 const t=await ticket();allowed=false;expect((await issue()).status).toBe(403);expect((await read(t)).status).toBe(403);expect(fetcher.mock.calls.some(([u])=>String(u).includes('/object/'))).toBe(false);
});
it('discards bytes when permission is withdrawn during storage I/O',async()=>{
 const t=await ticket();const original=media;media=()=>{allowed=false;return original();};const response=await read(t);expect(response.status).toBe(403);expect(await response.text()).not.toContain('private-test');
});
it('rejects another user even with a valid copied ticket',async()=>{
 const t=await ticket();identity='33333333-3333-4333-8333-333333333333';expect((await read(t)).status).toBe(401);
});
it('rejects expired tickets and expiry while fetching a part',async()=>{
 const t=await ticket();clock+=30000;expect((await read(t)).status).toBe(401);
 clock-=30000;const original=media;media=()=>{clock+=30000;return original();};expect((await read(t)).status).toBe(401);
});
it('rejects altered and malformed tickets',async()=>{
 const t=await ticket();const [payload,sig]=t.split('.');const changed=Buffer.from(JSON.stringify({...JSON.parse(Buffer.from(payload,'base64url').toString()),download:true})).toString('base64url');
 for(const value of [changed+'.'+sig,'not-a-ticket','x'.repeat(1025)])expect((await read(value)).status).toBe(401);
});
it.each(['','bytes=0-','bytes=-100','bytes=0-2,4-6','bytes=4-0','bytes=0-1048576','bytes=9007199254740992-9007199254740993'])('rejects unsafe range %s',async range=>{
 expect((await read(await ticket(),range)).status).toBe(416);
});
it('fails closed for a public bucket',async()=>{
 const t=await ticket();publicBucket=true;expect((await read(t)).status).toBe(503);expect(fetcher.mock.calls.some(([u])=>String(u).includes('/object/'))).toBe(false);
});
it.each([
 {status:200,range:'bytes 0-3/8',type:'video/mp4'},
 {status:206,range:'bytes 1-4/8',type:'video/mp4'},
 {status:206,range:'bytes 0-4/8',type:'video/mp4'},
 {status:206,range:'bytes 0-3/8',type:'text/html'},
])('rejects unexpected media response %j',async config=>{
 const t=await ticket();media=()=>new Response(new Uint8Array(4),{status:config.status,headers:{...mediaHeaders,'Content-Type':config.type,'Content-Range':config.range}});expect((await read(t)).status).toBe(503);
});
it('rejects truncated or oversized upstream bodies',async()=>{
 const t=await ticket();media=()=>new Response(new Uint8Array(3),{status:206,headers:mediaHeaders});expect((await read(t)).status).toBe(503);
 media=()=>new Response(new Uint8Array(1048577),{status:206,headers:mediaHeaders});expect((await read(t)).status).toBe(413);
});
it('allows a final shorter range only when the declared total matches it',async()=>{
 const t=await ticket();media=()=>new Response(new Uint8Array(2),{status:206,headers:{...mediaHeaders,'Content-Length':'2','Content-Range':'bytes 6-7/8'}});expect((await read(t,'bytes=6-9')).status).toBe(206);
});
it('is disabled by default configuration and refuses missing sessions and foreign origins',async()=>{
 const request=()=>new Request('https://edge.test',{method:'POST',headers,body:'{}'});
 expect((await createRecordingHandler({...env,enabled:false},fetcher)(request())).status).toBe(503);expect(fetcher).not.toHaveBeenCalled();
 expect((await handler()(new Request('https://edge.test',{method:'POST'}))).status).toBe(401);
 expect((await read('x','bytes=0-3',{Origin:'https://foreign.test'})).status).toBe(403);
 fetcher.mockResolvedValue(json({error:'expired'},401));expect((await issue()).status).toBe(401);
});
it('bounds input and sanitizes internal failures',async()=>{
 expect((await handler()(new Request('https://edge.test',{method:'POST',headers,body:'x'.repeat(2049)}))).status).toBe(413);
 fetcher.mockRejectedValue(new Error('private credential'));const response=await issue();expect(response.status).toBe(503);expect(await response.text()).toBe('{"error":"delivery_unavailable"}');
});
it('keeps the version identity and object key out of the browser ticket',async()=>{
 const response=await issue();const body=await response.json();const payload=Buffer.from(body.ticket.split('.')[0],'base64url').toString();
 expect(JSON.parse(payload).binding).toMatch(/^[-_a-zA-Z0-9]{43}$/);
 for(const privateValue of [versionId,objectId,String(binding.object_key),digest,env.serviceKey])expect(payload).not.toContain(privateValue);
});
it.each([
 {id:user},{bucket:'foreign'},{object_key:'../private.mp4'},{bytes:8},{bytes:'08'},{bytes:'8\n'},
 {bytes:'9007199254740992'},{version_id:versionId+'\n'},{object_id:'../id'},
 {sha256:digest+'\n'},{etag:'W/"bound"'},{etag:'"bound"\n'},{revision:true},{catalog_revision:-1},{extra:true},
])('rejects malformed server binding %j before issuing a ticket',async change=>{
 binding={...binding,...change};expect((await issue()).status).toBe(503);
 expect(fetcher.mock.calls.some(([u])=>String(u).includes('/storage/'))).toBe(false);
});
it('rejects a missing binding and malformed authenticated identity',async()=>{
 binding={};expect((await issue()).status).toBe(503);
 identity=user+'\n';expect((await issue()).status).toBe(401);
});
it('binds tickets to catalog revision and exact stored version before media access',async()=>{
 const t=await ticket();fetcher.mockClear();binding={...binding,catalog_revision:2};expect((await read(t)).status).toBe(409);
 expect(fetcher.mock.calls.some(([u])=>String(u).includes('/storage/'))).toBe(false);
 binding={...binding,catalog_revision:1,version_id:user};expect((await read(t)).status).toBe(409);
});
it('discards bytes if the catalog changes during the range read',async()=>{
 const t=await ticket();const original=media;media=()=>{binding={...binding,catalog_revision:2};return original();};
 expect((await read(t)).status).toBe(409);
});
it('uses a canonical fingerprint independent of JSON property order',async()=>{
 const t=await ticket();binding=Object.fromEntries(Object.entries(binding).reverse());expect((await read(t)).status).toBe(206);
});
it.each(['DISABLED','SUSPENDED',''])('refuses bucket versioning state %s',async state=>{
 const t=await ticket();versioning=state;expect((await read(t)).status).toBe(503);
 expect(fetcher.mock.calls.some(([u])=>String(u).includes('/object/'))).toBe(false);
});
it.each([
 {id:user},{version:user},{name:'wrong.mp4'},{bucket_id:'wrong'},{size:9},{size:'8'},
 {content_type:'text/html'},{is_versioned:false},{is_delete_marker:true},
])('rejects mismatched version metadata %j',async change=>{
 const t=await ticket();const original=info;info=()=>({...original(),...change});expect((await read(t)).status).toBe(503);
 expect(fetcher.mock.calls.filter(([u])=>String(u).includes('/object/'+env.bucket))).toHaveLength(0);
});
it('never falls back to current when the pinned version is missing',async()=>{
 const t=await ticket();fetcher.mockClear();const original=fetcher.getMockImplementation()!;
 fetcher.mockImplementation(async(input,init)=>String(input).includes('/object/info/')?json({error:'not_found'},404):original(input,init));
 expect((await read(t)).status).toBe(503);
 const storage=fetcher.mock.calls.filter(([u])=>String(u).includes('/object/'));expect(storage).toHaveLength(1);
 expect(String(storage[0][0])).toContain('?versionId='+versionId);
});
it('rechecks version metadata and bucket privacy after buffering bytes',async()=>{
 const t=await ticket();const original=media;const originalInfo=info;
 media=()=>{info=()=>({...originalInfo(),is_delete_marker:true});return original();};expect((await read(t)).status).toBe(503);
 info=originalInfo;media=()=>{publicBucket=true;return original();};expect((await read(t)).status).toBe(503);
 publicBucket=false;media=()=>{versioning='SUSPENDED';return original();};expect((await read(t)).status).toBe(503);
});
it.each([
 {ETag:'"different"'},{'Content-Length':'3'},{'Content-Length':'04'},
 {'Content-Range':'bytes 0-3/9'},{'Content-Encoding':'gzip'},
])('rejects changed bound range headers %j',async change=>{
 const t=await ticket();const responseHeaders=new Headers(mediaHeaders);
 for(const [name,value] of Object.entries(change))if(value!==undefined)responseHeaders.set(name,value);
 media=()=>new Response(new Uint8Array(4),{status:206,headers:responseHeaders});
 expect((await read(t)).status).toBe(503);
});
it('rejects ranges starting beyond the bound size without contacting storage',async()=>{
 const t=await ticket();fetcher.mockClear();expect((await read(t,'bytes=8-9')).status).toBe(416);
 expect(fetcher.mock.calls.some(([u])=>String(u).includes('/storage/'))).toBe(false);
});
it('rejects correctly signed legacy tickets without fixed-version scope',async()=>{
 const {createHmac}=await import('node:crypto');const t=await ticket();const payload=JSON.parse(Buffer.from(t.split('.')[0],'base64url').toString());
 payload.v=1;delete payload.binding;const encoded=Buffer.from(JSON.stringify(payload)).toString('base64url');
 const signature=createHmac('sha256',env.ticketSecret).update(encoded).digest('base64url');
 expect((await read(encoded+'.'+signature)).status).toBe(401);
});
it('exports an opaque stable representation and exact size for safe download renewal',async()=>{
 const initial=await (await issue(true)).json();expect(initial.bytes).toBe('8');
 expect(initial.representation).toBe(JSON.parse(Buffer.from(initial.ticket.split('.')[0],'base64url').toString()).binding);
 clock+=10000;const renewed=await (await issue(true)).json();expect(renewed.representation).toBe(initial.representation);expect(renewed.ticket).not.toBe(initial.ticket);
 const response=await read(renewed.ticket);expect(response.headers.get('X-Recording-Representation')).toBe(initial.representation);expect(response.headers.get('Access-Control-Expose-Headers')).toContain('X-Recording-Representation');
 binding.catalog_revision=2;expect((await (await issue(true)).json()).representation).not.toBe(initial.representation);
 for(const value of [String(binding.object_id),String(binding.version_id),String(binding.object_key),digest])expect(JSON.stringify(initial)).not.toContain(value);
});
