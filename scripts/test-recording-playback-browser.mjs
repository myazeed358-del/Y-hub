// Local Chromium playback with an FFmpeg H.264 fixture and intercepted external requests.
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
const {chromium}=await import(process.env.YHUB_PLAYWRIGHT_MODULE?pathToFileURL(process.env.YHUB_PLAYWRIGHT_MODULE).href:'playwright-core');
const base=new URL(process.env.YHUB_BROWSER_BASE_URL||'http://127.0.0.1:5175');assert(['localhost','127.0.0.1'].includes(base.hostname));

const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
const id='11111111-1111-4111-8111-111111111111',course='22222222-2222-4222-8222-222222222222',recording='33333333-3333-4333-8333-333333333333';
const user={id,email:'download@example.invalid',aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{},created_at:'2026-01-01T00:00:00Z'};
const exp=Math.floor(Date.now()/1000)+3600,token=`${Buffer.from('{"alg":"HS256"}').toString('base64url')}.${Buffer.from(JSON.stringify({sub:id,aud:'authenticated',exp})).toString('base64url')}.synthetic`;
function makeRecording() {
 const dir=mkdtempSync(join(tmpdir(),'yhub-playback-')), file=join(dir,'fixture.mp4');
 try {
  execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-f','lavfi','-i','testsrc2=size=128x96:rate=12','-t','8','-c:v','libx264','-threads','1','-pix_fmt','yuv420p','-movflags','+faststart',file]);
  return readFileSync(file);
 } finally { rmSync(dir,{recursive:true,force:true}); }
}
const bytes=makeRecording(),scope='b'.repeat(43);
try{for(const [width,language,role] of [[390,'ar','student'],[1280,'en','instructor']]){
 const ar=language==='ar',context=await browser.newContext({viewport:{width,height:950},acceptDownloads:true});
 let mode='success',issues=0,gets=0,expired=false;const errors=[],downloads=[];
 const row={id:recording,lecture_id:id,lecture_title:ar?'تسجيل تجريبي':'Fixture recording',state:'ready',view_enabled:true,download_enabled:false,revision:1,created_at:'2026-12-01T00:00:00Z',expires_at:'2027-04-01T00:00:00Z',expired:false};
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
    assert.deepEqual(route.request().postDataJSON(),{recording,download:false});issues++;
    if(mode==='denied'&&issues>1)return json({error:'recording_denied'},403);
    return json({ticket:`ticket${issues}.signature`,expires_at:new Date(Date.now()+30000).toISOString(),max_range_bytes:8192,representation:scope,bytes:String(bytes.length)});
   }
   gets++;assert.match(url.searchParams.get('ticket'),/^ticket\d+\.signature$/);
   if(!expired){expired=true;return json({error:'ticket_expired'},401);}
   const [,start,end]=/^bytes=(\d+)-(\d+)$/.exec(route.request().headers().range);
   return route.fulfill({status:206,headers:{...cors,'Content-Type':'video/mp4','Content-Length':String(Number(end)-Number(start)+1),'Content-Range':`bytes ${start}-${end}/${bytes.length}`,'X-Recording-Representation':scope},body:bytes.subarray(Number(start),Number(end)+1)});
  }
  if(url.pathname.startsWith('/rest/v1/'))return json([]);return route.abort();
 });
 await context.addInitScript(({user,token,exp,language})=>{localStorage.setItem('sb-rspdfdrmswixcmpozgzr-auth-token',JSON.stringify({access_token:token,refresh_token:'synthetic',expires_at:exp,expires_in:3600,token_type:'bearer',user}));localStorage.setItem('yhub-language',language);localStorage.setItem('theme','light');},{user,token,exp,language});
 const page=await context.newPage();page.on('pageerror',error=>errors.push(error.message));page.on('download',download=>downloads.push(download));
 await page.goto(new URL('/online-lectures',base).href);await page.getByRole('option',{name:'Fixture section 1',exact:true}).waitFor({state:'attached'});
 const select=page.getByLabel(ar?'الشعبة':'Section',{exact:true});await select.selectOption(course);
 const catalog=page.getByRole('region',{name:ar?'تسجيلات الشعبة':'Section recordings'});
 const watch=catalog.getByRole('button',{name:ar?'مشاهدة التسجيل':'Watch recording',exact:true});
 await watch.click();
 const media=catalog.locator('video');
 await page.waitForFunction(()=>document.querySelector('video')?.readyState>=2);
 assert(await media.evaluate(v=>v.videoWidth>0 && v.duration>=5));
 const checksBeforePlay=issues;assert(gets>1);
 await media.evaluate(v=>{v.muted=true;void v.play().catch(()=>{});});
 await page.waitForFunction(()=>document.querySelector('video').currentTime>0.3);
 assert(issues>checksBeforePlay);const checksBeforeSeek=issues;
 await media.evaluate(v=>{v.currentTime=3;});
 await page.waitForFunction(()=>document.querySelector('video').currentTime>3.25);
 assert(issues>checksBeforeSeek);
 mode='denied';
 await catalog.getByRole('alert').waitFor({timeout:20000});
 assert.equal(await media.getAttribute('src'),null);
 assert.equal(downloads.length,0);assert.deepEqual(errors,[]);
 console.log('PASS playback',language,role,'decoded frames, seek, periodic revocation');
 await context.close();
}}finally{await browser.close();}
