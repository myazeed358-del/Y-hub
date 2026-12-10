// Real application/CSS with intercepted Auth/data and an explicit media-provider fixture.
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const {chromium}=await import(pathToFileURL(process.env.YHUB_PLAYWRIGHT_MODULE).href);
const base=new URL('http://127.0.0.1:5175'),out='/workspace/recording-controls-screenshots';await mkdir(out,{recursive:true});
const id='11111111-1111-4111-8111-111111111111',course='22222222-2222-4222-8222-222222222222';
const user={id,email:'notice@example.invalid',aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{},created_at:'2026-01-01T00:00:00Z'};
const exp=Math.floor(Date.now()/1000)+3600,token=`${Buffer.from('{"alg":"HS256"}').toString('base64url')}.${Buffer.from(JSON.stringify({sub:id,aud:'authenticated',exp})).toString('base64url')}.synthetic`;
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
try{for(const [width,language] of [[390,'ar'],[1280,'en']]){
 let job=null;const commands=[];const ar=language==='ar',context=await browser.newContext({viewport:{width,height:950}}),errors=[];
 await context.route('**/*',async route=>{
  const url=new URL(route.request().url());
  if(url.origin===base.origin){
   if(url.pathname.endsWith('/online-lectures/provider.ts'))return route.fulfill({contentType:'application/javascript',body:`export const livekitProvider={connect:async(url,token,update,chat,lost)=>{let recording=true;window.noticeFixture={change:value=>{recording=value;update()},lost};return {recording:()=>recording,participants:()=>[{id:'student',name:'Student',local:true,moderator:true,tracks:[]}],microphone:async()=>{},camera:async()=>{},screen:async()=>{},send:async()=>{},audio:async()=>{},disconnect:async()=>{}}}};`});
   return route.continue();
  }
  const json=data=>route.fulfill({contentType:'application/json',body:JSON.stringify(data)});
  if(url.pathname.endsWith('/latest_recording_job'))return json(job);
  if(url.pathname.endsWith('/functions/v1/recording-command')){const body=route.request().postDataJSON();commands.push(body);job={id:course,lecture:id,state:body.action==='start'?'submitted':'stop_dispatched',revision:2,provider_state:body.action==='start'?'active':'ending'};return json({job});}
  if(url.pathname==='/auth/v1/user')return json(user);
  if(url.pathname==='/rest/v1/users')return json({...user,role:'instructor',major:'mathematics',full_name:'Student',full_name_ar:'طالب',full_name_en:'Student',user_number:'001234567'});
  if(url.pathname.endsWith('/my_online_lecture_sections'))return json([{id:course,title:'Fixture',section_label:'1'}]);
  if(url.pathname.endsWith('/list_lecture_recordings'))return json({can_manage:true,recordings:[]});
  if(url.pathname==='/rest/v1/academic_lectures')return json([{id,course_id:course,title:'Live fixture',starts_at:new Date().toISOString(),ends_at:new Date(Date.now()+3600000).toISOString(),cancelled:false}]);
  if(url.pathname.endsWith('/functions/v1/lecture-access'))return json({url:'wss://synthetic.test',token:'synthetic-token-more-than-20-characters',moderator:true});
  if(url.pathname.startsWith('/rest/v1/'))return json([]);return route.abort();
 });
 await context.addInitScript(({user,token,exp,language})=>{localStorage.setItem('sb-rspdfdrmswixcmpozgzr-auth-token',JSON.stringify({access_token:token,refresh_token:'synthetic',expires_at:exp,expires_in:3600,token_type:'bearer',user}));localStorage.setItem('yhub-language',language);localStorage.setItem('theme','light');},{user,token,exp,language});
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto(new URL('/online-lectures',base).href);
 await page.getByRole('option',{name:'Fixture 1',exact:true}).waitFor({state:'attached'});await page.getByLabel(ar?'الشعبة':'Section',{exact:true}).selectOption(course);await page.getByRole('button',{name:ar?'انضمام':'Join',exact:true}).click();
 const start=page.getByRole('button',{name:ar?'بدء التسجيل':'Start recording',exact:true});await start.waitFor();await start.click();
 await page.getByText(ar?'قبل المزود الطلب؛ الملف ليس جاهزًا بعد':'Provider accepted the request; file not ready',{exact:true}).waitFor();assert(await start.isDisabled());assert.equal(commands.length,1);assert(commands[0].request_id);
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 await page.getByRole('region',{name:ar?'إدارة التسجيل':'Recording controls'}).screenshot({path:`${out}/${width}-${language}.png`});
 await page.getByRole('button',{name:ar?'إيقاف التسجيل':'Stop recording',exact:true}).click();await page.getByText(ar?'جارٍ التحقق من إيقاف التسجيل':'Stop awaiting confirmation',{exact:true}).waitFor();assert.equal(commands.length,2);assert.equal(commands[1].revision,2);
 await page.evaluate(()=>window.noticeFixture.lost());await page.getByRole('region',{name:ar?'إدارة التسجيل':'Recording controls'}).waitFor({state:'detached'});
 assert.deepEqual(errors,[]);console.log(`PASS recording controls ${width}/${language}: start, stop, disconnect, no overflow.`);await context.close();
}}finally{await browser.close();}
