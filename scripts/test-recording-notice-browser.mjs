// Real application/CSS with intercepted Auth/data and an explicit media-provider fixture.
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const {chromium}=await import(pathToFileURL(process.env.YHUB_PLAYWRIGHT_MODULE).href);
const base=new URL('http://127.0.0.1:5175'),out='/workspace/recording-notice-screenshots';await mkdir(out,{recursive:true});
const id='11111111-1111-4111-8111-111111111111',course='22222222-2222-4222-8222-222222222222';
const user={id,email:'notice@example.invalid',aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{},created_at:'2026-01-01T00:00:00Z'};
const exp=Math.floor(Date.now()/1000)+3600,token=`${Buffer.from('{"alg":"HS256"}').toString('base64url')}.${Buffer.from(JSON.stringify({sub:id,aud:'authenticated',exp})).toString('base64url')}.synthetic`;
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
try{for(const [width,language] of [[390,'ar'],[1280,'en']]){
 const ar=language==='ar',context=await browser.newContext({viewport:{width,height:950}}),errors=[];
 await context.route('**/*',async route=>{
  const url=new URL(route.request().url());
  if(url.origin===base.origin){
   if(url.pathname.endsWith('/online-lectures/provider.ts'))return route.fulfill({contentType:'application/javascript',body:`export const livekitProvider={connect:async(url,token,update,chat,lost)=>{let recording=true;window.noticeFixture={change:value=>{recording=value;update()},lost};return {recording:()=>recording,participants:()=>[{id:'student',name:'Student',local:true,moderator:false,tracks:[]}],microphone:async()=>{},camera:async()=>{},screen:async()=>{},send:async()=>{},audio:async()=>{},disconnect:async()=>{}}}};`});
   return route.continue();
  }
  const json=data=>route.fulfill({contentType:'application/json',body:JSON.stringify(data)});
  if(url.pathname==='/auth/v1/user')return json(user);
  if(url.pathname==='/rest/v1/users')return json({...user,role:'student',major:'mathematics',full_name:'Student',full_name_ar:'طالب',full_name_en:'Student',user_number:'001234567'});
  if(url.pathname.endsWith('/my_online_lecture_sections'))return json([{id:course,title:'Fixture',section_label:'1'}]);
  if(url.pathname.endsWith('/list_lecture_recordings'))return json({can_manage:false,recordings:[]});
  if(url.pathname==='/rest/v1/academic_lectures')return json([{id,course_id:course,title:'Live fixture',starts_at:new Date().toISOString(),ends_at:new Date(Date.now()+3600000).toISOString(),cancelled:false}]);
  if(url.pathname.endsWith('/functions/v1/lecture-access'))return json({url:'wss://synthetic.test',token:'synthetic-token-more-than-20-characters',moderator:false});
  if(url.pathname.startsWith('/rest/v1/'))return json([]);return route.abort();
 });
 await context.addInitScript(({user,token,exp,language})=>{localStorage.setItem('sb-rspdfdrmswixcmpozgzr-auth-token',JSON.stringify({access_token:token,refresh_token:'synthetic',expires_at:exp,expires_in:3600,token_type:'bearer',user}));localStorage.setItem('yhub-language',language);localStorage.setItem('theme','light');},{user,token,exp,language});
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto(new URL('/online-lectures',base).href);
 await page.getByRole('option',{name:'Fixture 1',exact:true}).waitFor({state:'attached'});await page.getByLabel(ar?'الشعبة':'Section',{exact:true}).selectOption(course);await page.getByRole('button',{name:ar?'انضمام':'Join',exact:true}).click();
 const active=ar?'يجري تسجيل هذه المحاضرة. قد يُحفظ الصوت والفيديو ومشاركة الشاشة.':'This lecture is being recorded. Audio, video and screen sharing may be saved.';
 await page.getByText(active,{exact:true}).waitFor();assert.equal(await page.getByRole('status').textContent(),active);assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 await page.getByRole('region',{name:ar?'المحاضرة المباشرة':'Live lecture'}).screenshot({path:`${out}/${width}-${language}.png`});
 await page.evaluate(()=>window.noticeFixture.change(false));await page.getByText(ar?'المزود لا يبلّغ عن تسجيل جارٍ.':'The provider reports no active recording.',{exact:true}).waitFor();
 await page.evaluate(()=>window.noticeFixture.lost());await page.getByText(ar?'تعذّر تأكيد حالة التسجيل حاليًا.':'Recording status is currently unconfirmed.',{exact:true}).waitFor();
 assert.deepEqual(errors,[]);console.log(`PASS recording notice ${width}/${language}: active, inactive and disconnected states; no overflow.`);await context.close();
}}finally{await browser.close();}
