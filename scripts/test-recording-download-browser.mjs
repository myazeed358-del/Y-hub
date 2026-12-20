// Real route/React/browser download; all Auth, database and gateway HTTP is intercepted.
// This verifies browser assembly and lifecycle, not hosted Storage or playable encoding.
import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const {chromium}=await import(process.env.YHUB_PLAYWRIGHT_MODULE?pathToFileURL(process.env.YHUB_PLAYWRIGHT_MODULE).href:'playwright-core');
const base=new URL(process.env.YHUB_BROWSER_BASE_URL||'http://127.0.0.1:5175');assert(['localhost','127.0.0.1'].includes(base.hostname));
const out='/workspace/recording-download-screenshots';await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
const id='11111111-1111-4111-8111-111111111111',course='22222222-2222-4222-8222-222222222222',recording='33333333-3333-4333-8333-333333333333';
const user={id,email:'download@example.invalid',aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{},created_at:'2026-01-01T00:00:00Z'};
const exp=Math.floor(Date.now()/1000)+3600,token=`${Buffer.from('{"alg":"HS256"}').toString('base64url')}.${Buffer.from(JSON.stringify({sub:id,aud:'authenticated',exp})).toString('base64url')}.synthetic`;
const bytes=Buffer.from('bounded fixture bytes'),scope='b'.repeat(43);
try{for(const [width,language,role] of [[390,'ar','student'],[1280,'en','instructor']]){
 const ar=language==='ar',context=await browser.newContext({viewport:{width,height:950},acceptDownloads:true});
 let mode='success',issues=0,gets=0,expired=false,release;const errors=[],downloads=[];
 const waitPending=async()=>{const deadline=Date.now()+10000;while(!release){assert(Date.now()<deadline,'gateway request did not arrive');await new Promise(r=>setTimeout(r,20));}};
 const row={id:recording,lecture_id:id,lecture_title:ar?'تسجيل تجريبي':'Fixture recording',state:'ready',view_enabled:true,download_enabled:true,revision:1,created_at:'2026-12-01T00:00:00Z',expires_at:'2027-04-01T00:00:00Z',expired:false};
 await context.route('**/*',async route=>{
  const url=new URL(route.request().url());if(url.origin===base.origin)return route.continue();
  const cors={'Access-Control-Allow-Origin':base.origin,'Access-Control-Allow-Headers':'authorization,apikey,content-type,range','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Access-Control-Expose-Headers':'Content-Range,Content-Length,X-Recording-Representation','Cache-Control':'private, no-store'};
  const json=(data,status=200)=>route.fulfill({status,headers:cors,contentType:'application/json',body:JSON.stringify(data)});
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers:cors});
  if(url.pathname==='/auth/v1/user')return json(user);
  if(url.pathname==='/rest/v1/users')return json({...user,role,full_name:'Download Tester',full_name_ar:'اختبار التنزيل',full_name_en:'Download Tester',user_number:'001234567',major:'mathematics'});
  if(url.pathname.endsWith('/my_online_lecture_sections'))return json([{id:course,title:'Fixture section',section_label:'1'}]);
  if(url.pathname.endsWith('/list_lecture_recordings'))return json({can_manage:role==='instructor',recordings:[row]});
  if(url.pathname==='/functions/v1/recording-access'){
   assert.equal(route.request().headers().authorization,'Bearer '+token);assert(!url.search.includes(token));
   if(route.request().method()==='POST'){
    assert.deepEqual(route.request().postDataJSON(),{recording,download:true});issues++;
    if(mode==='denied'&&issues>1)return json({error:'recording_denied'},403);
    return json({ticket:`ticket${issues}.signature`,expires_at:new Date(Date.now()+30000).toISOString(),max_range_bytes:8,representation:mode==='changed'&&issues>1?'c'.repeat(43):scope,bytes:String(mode==='large'?128*1024*1024+1:bytes.length)});
   }
   gets++;assert.match(url.searchParams.get('ticket'),/^ticket\d+\.signature$/);
   if(mode==='cancel'||mode==='leave'){await new Promise(resolve=>{release=resolve;});return route.abort();}
   if(!expired){expired=true;return json({error:'ticket_expired'},401);}
   const [,start,end]=/^bytes=(\d+)-(\d+)$/.exec(route.request().headers().range);
   return route.fulfill({status:206,headers:{...cors,'Content-Type':'video/mp4','Content-Length':String(Number(end)-Number(start)+1),'Content-Range':`bytes ${start}-${end}/${bytes.length}`,'X-Recording-Representation':scope},body:bytes.subarray(Number(start),Number(end)+1)});
  }
  if(url.pathname.startsWith('/rest/v1/'))return json([]);return route.abort();
 });
 await context.addInitScript(({user,token,exp,language})=>{localStorage.setItem('sb-rspdfdrmswixcmpozgzr-auth-token',JSON.stringify({access_token:token,refresh_token:'synthetic',expires_at:exp,expires_in:3600,token_type:'bearer',user}));localStorage.setItem('yhub-language',language);localStorage.setItem('theme','light');},{user,token,exp,language});
 const page=await context.newPage();page.on('pageerror',error=>errors.push(error.message));page.on('download',download=>downloads.push(download));
 // Substitute only the OS picker. Chromium stages and commits the actual file in OPFS.
 await context.addInitScript(() => {
  window.showSaveFilePicker = async () => (await navigator.storage.getDirectory()).getFileHandle('recording.mp4',{create:true});
 });
 await page.goto(new URL('/online-lectures',base).href);await page.getByRole('option',{name:'Fixture section 1',exact:true}).waitFor({state:'attached'});
 const select=page.getByLabel(ar?'الشعبة':'Section',{exact:true});await select.selectOption(course);
 const catalog=page.getByRole('region',{name:ar?'تسجيلات الشعبة':'Section recordings'});
 const button=()=>catalog.getByRole('button',{name:ar?'تنزيل التسجيل':'Download recording',exact:true});
 const refresh=()=>catalog.getByRole('button',{name:ar?'تحديث التسجيلات':'Refresh recordings',exact:true});
 await button().waitFor();const completed=page.waitForEvent('download');await button().click();const downloaded=await completed;
 assert.equal(downloaded.suggestedFilename(),'recording.mp4');assert.deepEqual(await readFile(await downloaded.path()),bytes);assert.equal(issues,3);assert.equal(gets,4);
 await catalog.getByText(ar?'جُهز الملف للتنزيل في المتصفح.':'File prepared for browser download.',{exact:true}).waitFor();assert.equal(await catalog.getByRole('link').count(),0);
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await catalog.screenshot({path:`${out}/${width}-${language}.png`});
 for(const next of ['denied','changed','large']){
  mode=next;issues=0;gets=0;expired=true;await refresh().click();await button().click();await catalog.getByRole('alert').waitFor();assert.equal(downloads.length,1);if(next==='large')assert.equal(gets,0);
 }
 const fileButton=catalog.getByRole('button',{name:ar?'حفظ في ملف (حتى 5 GB)':'Save to file (up to 5 GB)',exact:true});
 const diskBytes=()=>page.evaluate(async()=>Array.from(new Uint8Array(await (await (await (await navigator.storage.getDirectory()).getFileHandle('recording.mp4')).getFile()).arrayBuffer())));
 await page.evaluate(async()=>{
  const handle=await (await navigator.storage.getDirectory()).getFileHandle('recording.mp4',{create:true});
  const writer=await handle.createWritable();await writer.write('original');await writer.close();
 });
 mode='denied';issues=0;gets=0;await refresh().click();await fileButton.click();await catalog.getByRole('alert').waitFor();
 assert.deepEqual(await diskBytes(),[...Buffer.from('original')]);assert(gets>0);
 mode='success';issues=0;gets=0;await fileButton.click();await catalog.getByText(ar?'حُفظ التسجيل في الملف الذي اخترته.':'Recording saved to the selected file.',{exact:true}).waitFor();
 assert.deepEqual(await diskBytes(),[...bytes]);assert.equal(downloads.length,1);
 if(!ar){
  // Exercise the memory boundary with generated ranges. Verify size and content on disk.
  const largeResult=await page.evaluate(async()=>{
   const {createRecordingFileDownloader,RECORDING_DOWNLOAD_LIMIT}=await import('/src/features/online-lectures/recordings/downloadTransport.ts');
   const total=RECORDING_DOWNLOAD_LIMIT+17,chunk=1024*1024,scope='b'.repeat(43);
   const root=await navigator.storage.getDirectory(),handle=await root.getFileHandle('large.mp4',{create:true});let ranges=0;
   try {
    const fetcher=async(_url,init)=>{
     if(init.method==='POST')return Response.json({ticket:'fixture.signature',expires_at:new Date(Date.now()+30000).toISOString(),representation:scope,bytes:String(total),max_range_bytes:chunk});
     const [,first,last]=/bytes=(\d+)-(\d+)/.exec(new Headers(init.headers).get('range'));const size=Number(last)-Number(first)+1;
     const data=new Uint8Array(size).fill(++ranges);
     return new Response(data,{status:206,headers:{'Content-Type':'video/mp4','Content-Length':String(size),'Content-Range':`bytes ${first}-${last}/${total}`,'X-Recording-Representation':scope}});
    };
    await createRecordingFileDownloader({endpoint:'https://fixture.invalid/functions/v1/recording-access',anonKey:'fixture',session:async()=>({user:'fixture',token:'fixture'}),fetcher})('33333333-3333-4333-8333-333333333333',new AbortController().signal,()=>{},handle,()=>{});
    const file=await handle.getFile();return [file.size,ranges,new Uint8Array(await file.slice(0,1).arrayBuffer())[0],new Uint8Array(await file.slice(-1).arrayBuffer())[0]];
   }finally{await root.removeEntry('large.mp4');}
  });
  assert.deepEqual(largeResult,[128*1024*1024+17,129,1,129]);
 }
 mode='cancel';issues=0;gets=0;release=undefined;await refresh().click();await button().click();
 await page.waitForFunction(()=>document.querySelector('[aria-busy="true"]')!==null);await waitPending();
 await catalog.getByRole('button',{name:ar?'إلغاء التنزيل':'Cancel download',exact:true}).click();release();
 await catalog.getByText(ar?'أُلغي التنزيل.':'Download cancelled.',{exact:true}).waitFor();assert.equal(downloads.length,1);
 mode='leave';release=undefined;await button().click();await waitPending();await select.selectOption('');release();await catalog.waitFor({state:'detached'});assert.equal(downloads.length,1);
 assert.deepEqual(errors,[]);console.log(`PASS download ${width}/${language}/${role}: exact saved bytes, 401 renewal, final denial/change, size limit, cancel, section departure, no overflow.`);await context.close();
}}finally{await browser.close();}
