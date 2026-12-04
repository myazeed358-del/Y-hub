// Real React/CSS, synthetic transport only; native SQL/Auth checks live separately.
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const {chromium}=await import(process.env.YHUB_PLAYWRIGHT_MODULE?pathToFileURL(process.env.YHUB_PLAYWRIGHT_MODULE).href:'playwright-core');
const base=new URL(process.env.YHUB_BROWSER_BASE_URL||'http://127.0.0.1:5175');assert(['localhost','127.0.0.1'].includes(base.hostname));
const output='/workspace/recording-catalog-screenshots';await mkdir(output,{recursive:true});
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
const id='11111111-1111-4111-8111-111111111111',course='22222222-2222-4222-8222-222222222222',recording='33333333-3333-4333-8333-333333333333';
const user={id,email:'catalog@example.invalid',aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{},created_at:'2026-01-01T00:00:00Z'};
const exp=Math.floor(Date.now()/1000)+3600,token=`${Buffer.from('{"alg":"HS256"}').toString('base64url')}.${Buffer.from(JSON.stringify({sub:id,aud:'authenticated',exp})).toString('base64url')}.synthetic`;
try{
 for(const [width,language,role] of [[390,'ar','instructor'],[1280,'en','instructor'],[390,'ar','student']]){
  const ar=language==='ar',manager=role==='instructor',context=await browser.newContext({viewport:{width,height:950}}),errors=[],changes=[];
  let row={id:recording,lecture_id:id,lecture_title:ar?'تسجيل تجريبي':'Fixture recording',state:'ready',view_enabled:!manager,download_enabled:false,revision:1,created_at:'2026-12-01T00:00:00Z',expires_at:'2027-04-01T00:00:00Z',expired:false,deleted_at:null,restore_until:null,can_restore:false};
  await context.route('**/*',async route=>{
   const url=new URL(route.request().url());if(url.origin===base.origin)return route.continue();
   const json=data=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)});
   if(url.pathname==='/auth/v1/user')return json(user);
   if(url.pathname==='/rest/v1/users')return json({...user,role,full_name:'Catalog Tester',full_name_ar:'اختبار التسجيلات',full_name_en:'Catalog Tester',user_number:'001234567',major:'mathematics'});
   if(url.pathname.endsWith('/my_online_lecture_sections'))return json([{id:course,title:'Fixture section',section_label:'1'}]);
   if(url.pathname.endsWith('/list_lecture_recordings')){assert.equal(route.request().postDataJSON().p_course,course);return json({can_manage:manager,recordings:[row]});}
   if(url.pathname.endsWith('/set_lecture_recording_trash')){
    assert(manager);const p=route.request().postDataJSON();assert.equal(p.p_id,recording);assert.equal(p.p_revision,row.revision);
    row={...row,deleted_at:p.p_deleted?'2026-12-03T12:00:00Z':null,restore_until:p.p_deleted?'2026-12-10T12:00:00Z':null,can_restore:p.p_deleted,view_enabled:false,download_enabled:false,revision:row.revision+1};
    return json({id:row.id,revision:row.revision,deleted_at:row.deleted_at});
   }
   if(url.pathname.endsWith('/set_lecture_recording_policy')){
    assert(manager);const p=route.request().postDataJSON();assert.equal(p.p_id,recording);assert.equal(p.p_revision,row.revision);changes.push(p);
    row={...row,view_enabled:p.p_view,download_enabled:p.p_download,revision:row.revision+1};return json({id:row.id,revision:row.revision,view_enabled:row.view_enabled,download_enabled:row.download_enabled});
   }
   if(url.pathname.startsWith('/rest/v1/'))return json([]);return route.abort();
  });
  await context.addInitScript(({user,token,exp,language})=>{localStorage.setItem('sb-rspdfdrmswixcmpozgzr-auth-token',JSON.stringify({access_token:token,refresh_token:'synthetic',expires_at:exp,expires_in:3600,token_type:'bearer',user}));localStorage.setItem('yhub-language',language);localStorage.setItem('theme','light');},{user,token,exp,language});
  const page=await context.newPage();page.on('pageerror',error=>errors.push(error.message));page.on('dialog',dialog=>dialog.accept());
  await page.goto(new URL('/online-lectures',base).href);await page.getByRole('option',{name:'Fixture section 1',exact:true}).waitFor({state:'attached'});
  await page.getByLabel(ar?'الشعبة':'Section',{exact:true}).selectOption(course);
  const catalog=page.getByRole('region',{name:ar?'تسجيلات الشعبة':'Section recordings'});await catalog.getByText(row.lecture_title,{exact:true}).waitFor();
  assert.equal(await catalog.getByRole('link').count(),0);
  if(manager){
   const view=()=>catalog.getByLabel(ar?'إتاحة المشاهدة للطلاب المسجلين':'Allow viewing for enrolled students'),download=()=>catalog.getByLabel(ar?'السماح بالتنزيل':'Allow downloads');
   assert(await download().isDisabled());await view().click();await page.waitForFunction(()=>document.querySelectorAll('input[type=checkbox]:checked').length===1&&!document.querySelector('fieldset[disabled]'));
   await download().click();await page.waitForFunction(()=>document.querySelectorAll('input[type=checkbox]:checked').length===2&&!document.querySelector('fieldset[disabled]'));
   assert.equal(row.download_enabled,true);await view().click();await page.waitForFunction(()=>document.querySelectorAll('input[type=checkbox]:checked').length===0&&!document.querySelector('fieldset[disabled]'));
   assert.equal(row.download_enabled,false);assert.equal(changes.length,3);
   await catalog.getByRole('button',{name:ar?'نقل إلى السلة':'Move to trash',exact:true}).click();
   await catalog.getByText(ar?'في السلة — الوصول موقوف':'In trash — access blocked',{exact:true}).waitFor();
   assert.equal(await catalog.getByRole('checkbox').count(),0);assert(row.deleted_at);
   await catalog.screenshot({path:`${output}/${width}-${language}-trash.png`});
   await catalog.getByRole('button',{name:ar?'استعادة بشكل خاص':'Restore privately',exact:true}).click();
   await view().waitFor();assert.equal(row.deleted_at,null);assert.equal(await view().isChecked(),false);assert.equal(await download().isChecked(),false);
   row={...row,state:'failed',retry_attempts:1,retry_after:'2026-12-04T15:00:00Z',retry_needs_attention:false};
   await catalog.getByRole('button',{name:ar?'تحديث التسجيلات':'Refresh recordings',exact:true}).click();
   await catalog.getByText(ar?'محاولات إعادة المعالجة: 1/3':'Reprocessing attempts: 1/3',{exact:true}).waitFor();
   row={...row,retry_attempts:3,retry_after:null,retry_needs_attention:true};
   await catalog.getByRole('button',{name:ar?'تحديث التسجيلات':'Refresh recordings',exact:true}).click();
   await catalog.getByText(ar?'تعذرت المعالجة؛ يلزم تدخل الدكتور أو الإدارة.':'Processing failed; instructor or administrator intervention required.',{exact:true}).waitFor();

  }else assert.equal(await catalog.getByRole('checkbox').count(),0);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await catalog.screenshot({path:`${output}/${width}-${language}-${role}.png`});assert.deepEqual(errors,[]);
  console.log(`PASS recording catalog ${width}/${language}/${role}: expiry, scoped controls, download confirmation, private trash restoration and no media links.`);await context.close();
 }
}finally{await browser.close();}
