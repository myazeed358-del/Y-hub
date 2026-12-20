import {useEffect,useRef,useState} from 'react';
import {Button} from '@workspace/y-hub-ds/components/ui/button';
import {listRecordings,setRecordingPolicy,setRecordingTrash,type Recording,type RecordingCursor} from './repository';
import {canSaveRecordingFile,downloadRecordingFile,downloadRecording,saveRecording} from './download';
import {RecordingDownloadError,type DownloadProgress} from './downloadTransport';
import {RecordingPlayer} from './RecordingPlayer';
export function RecordingCatalog({course,ar}:{course:string;ar:boolean}){
 const [page,setPage]=useState<Awaited<ReturnType<typeof listRecordings>>|null>(null);
 const [cursor,setCursor]=useState<RecordingCursor|null>(null),[refresh,setRefresh]=useState(0);
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(false);
 const controller=useRef<AbortController|null>(null),working=useRef(false);
 const downloadController=useRef<AbortController|null>(null),saved=useRef<(()=>void)|null>(null);
 const [download,setDownload]=useState<{id:string;progress:DownloadProgress|null}|null>(null);
 const [downloadNotice,setDownloadNotice]=useState<'failed'|'too_large'|'prepared'|'cancelled'|'saved'|'file_too_large'|null>(null);
 const downloadsEnabled=import.meta.env.VITE_RECORDING_DOWNLOADS_ENABLED==='true';
 const fileSupported=downloadsEnabled&&canSaveRecordingFile();
 const finalizing=useRef(false);
 const [saving,setSaving]=useState(false);
 const playbackEnabled=import.meta.env.VITE_RECORDING_PLAYBACK_ENABLED==='true';
 const [player,setPlayer]=useState<string|null>(null),playerOpen=useRef(false);
 function closePlayer(){playerOpen.current=false;setPlayer(null);}
 function openPlayer(row:Recording){
  if(!playbackEnabled||playerOpen.current||working.current||loading||error||!page||row.deleted_at||row.expired||row.state!=='ready'||(!page.canManage&&!row.view_enabled))return;
  playerOpen.current=true;setPlayer(row.id);saved.current?.();saved.current=null;
 }
 useEffect(()=>{
  const abort=new AbortController();controller.current=abort;setLoading(true);setError(false);setPage(null);working.current=false;setBusy(false);
  setDownload(null);setDownloadNotice(null);setSaving(false);finalizing.current=false;closePlayer();
  void listRecordings(course,cursor,abort.signal).then(result=>{if(!abort.signal.aborted)setPage(result);},()=>{if(!abort.signal.aborted)setError(true);}).finally(()=>{if(!abort.signal.aborted)setLoading(false);});
  return()=>{abort.abort();downloadController.current?.abort();downloadController.current=null;saved.current?.();saved.current=null;};
 },[course,cursor,refresh]);
 function cancelDownload(){
  if(finalizing.current)return;
  downloadController.current?.abort();downloadController.current=null;
  working.current=false;setBusy(false);setDownload(null);setDownloadNotice('cancelled');
 }
 async function startDownload(row:Recording,toFile=false){
  if(!downloadsEnabled||playerOpen.current||working.current||loading||error||!page||row.deleted_at||row.expired||row.state!=='ready'||!row.download_enabled||(!page.canManage&&!row.view_enabled))return;
  const abort=new AbortController();downloadController.current=abort;working.current=true;
  setBusy(true);setDownload({id:row.id,progress:null});setDownloadNotice(null);saved.current?.();saved.current=null;
  try{
   const current=()=>downloadController.current===abort&&!abort.signal.aborted;
   const report=(progress:DownloadProgress)=>{if(current())setDownload({id:row.id,progress});};
   if(toFile){
    await downloadRecordingFile(row.id,abort.signal,report,()=>{if(current()){finalizing.current=true;setSaving(true);}});
    if(current())setDownloadNotice('saved');
   }else{
    const blob=await downloadRecording(row.id,abort.signal,report);
    if(current()){saved.current=saveRecording(blob);setDownloadNotice('prepared');}
   }
  }catch(failure){
   if(downloadController.current===abort&&!abort.signal.aborted){
    if(failure instanceof DOMException&&failure.name==='AbortError')setDownloadNotice('cancelled');
    else if(failure instanceof RecordingDownloadError&&failure.code==='too_large')setDownloadNotice(toFile?'file_too_large':'too_large');
    else setDownloadNotice('failed');
   }
  }
  finally{if(downloadController.current===abort){downloadController.current=null;working.current=false;finalizing.current=false;setSaving(false);setBusy(false);setDownload(null);}}
 }
 async function change(row:Recording,view:boolean,download:boolean){
  const abort=controller.current;if(!abort||abort.signal.aborted||working.current||!page?.canManage||error||row.deleted_at||row.expired||row.state!=='ready')return;
  if(download&&!row.download_enabled&&!window.confirm(ar?'السماح بالتنزيل؟ لا يمكن سحب النسخ التي حُفظت خارج المنصة.':'Allow downloads? Copies saved outside the platform cannot be recalled.'))return;
  closePlayer();
  working.current=true;setBusy(true);
  try{await setRecordingPolicy(row.id,view,download,row.revision,abort.signal);if(!abort.signal.aborted)setRefresh(v=>v+1);}
  catch{if(!abort.signal.aborted){setError(true);setPage(null);}}
  finally{if(!abort.signal.aborted){working.current=false;setBusy(false);}}
 }
 async function trash(row:Recording){
  const abort=controller.current;if(!abort||abort.signal.aborted||working.current||!page?.canManage||error||(row.deleted_at&&!row.can_restore))return;
  const deleted=!row.deleted_at;
  if(deleted&&!window.confirm(ar?'نقل التسجيل إلى السلة؟ يتوقف الوصول فورًا، ويمكن استعادته خلال 7 أيام أو قبل انتهاء الوصول، أيهما أقرب.':'Move recording to trash? Access stops immediately. Restore within 7 days or before access expires, whichever comes first.'))return;
  closePlayer();
  working.current=true;setBusy(true);
  try{await setRecordingTrash(row.id,deleted,row.revision,abort.signal);if(!abort.signal.aborted)setRefresh(v=>v+1);}
  catch{if(!abort.signal.aborted){setError(true);setPage(null);}}
  finally{if(!abort.signal.aborted){working.current=false;setBusy(false);}}
 }
 const states={processing:ar?'قيد المعالجة':'Processing',ready:ar?'تمت المعالجة':'Processed',failed:ar?'فشلت المعالجة':'Processing failed'};
 return <section className="space-y-3 rounded-xl border border-border p-4" aria-label={ar?'تسجيلات الشعبة':'Section recordings'} aria-busy={loading||busy}>
  <h2 className="font-semibold">{ar?'تسجيلات الشعبة':'Section recordings'}</h2>
  <p className="text-sm text-muted-foreground">{playbackEnabled?(ar?'المشاهدة للتسجيلات المتاحة حتى 128 MiB. يتوقف المشغل عند تعذر تأكيد الصلاحية أو الاتصال. التنزيل يحتاج إذنًا منفصلًا، والأوقات بالتوقيت العالمي UTC.':'Playback supports available recordings up to 128 MiB. The player stops if access or connectivity cannot be confirmed. Downloads need separate permission. Times are UTC.'):downloadsEnabled?(ar?'التشغيل غير متاح حاليًا. التنزيل في الذاكرة حتى 128 MiB؛ النسخ المحفوظة خارج المنصة لا يمكن سحبها. الأوقات بالتوقيت العالمي UTC.':'Playback is not available yet. In-memory downloads support up to 128 MiB; saved copies cannot be recalled. Times are UTC.'):(ar?'التسجيل والتشغيل غير متاحين حاليًا. التنزيل معطّل افتراضيًا، والأوقات أدناه بالتوقيت العالمي UTC.':'Recording and playback are not available yet. Downloads are disabled by default. Times below are UTC.')}</p>
  {downloadNotice&&<p role={downloadNotice==='failed'||downloadNotice==='too_large'||downloadNotice==='file_too_large'?'alert':'status'}>{downloadNotice==='saved'?(ar?'حُفظ التسجيل في الملف الذي اخترته.':'Recording saved to the selected file.'):downloadNotice==='file_too_large'?(ar?'يتجاوز التسجيل حد الحفظ البالغ 5 GB.':'This recording exceeds the 5 GB file limit.'):downloadNotice==='too_large'?(ar?'التسجيل أكبر من حد التنزيل الحالي (128 MiB).':'This recording exceeds the current download limit (128 MiB).'):downloadNotice==='failed'?(ar?'تعذر إكمال التنزيل. حدّث التسجيلات للتحقق من الصلاحيات ثم أعد المحاولة.':'Download could not be completed. Refresh recordings to check access, then try again.'):downloadNotice==='cancelled'?(ar?'أُلغي التنزيل.':'Download cancelled.'):(ar?'جُهز الملف للتنزيل في المتصفح.':'File prepared for browser download.')}</p>}
  {loading&&<p role="status">{ar?'جارٍ تحميل التسجيلات…':'Loading recordings…'}</p>}
  {error&&<p role="alert">{ar?'تعذر تأكيد الطلب. حدّث للتحقق من الصلاحيات والحالة الحالية قبل إعادة المحاولة.':'Request not confirmed. Refresh to verify current access and state before retrying.'}</p>}
  {page&&!page.rows.length&&<p>{ar?'لا توجد تسجيلات متاحة.':'No available recordings.'}</p>}
  {page?.rows.map(row=><article key={row.id} className="space-y-2 rounded-lg border p-3">
   <h3 className="break-words font-medium">{row.lecture_title}</h3><p>{row.deleted_at?(ar?'في السلة — الوصول موقوف':'In trash — access blocked'):row.expired?(ar?'انتهت مدة الوصول':'Access expired'):states[row.state]}</p>
   {!row.deleted_at&&row.retry_needs_attention&&<p role="status">{ar?'تعذرت المعالجة؛ يلزم تدخل الدكتور أو الإدارة.':'Processing failed; instructor or administrator intervention required.'}</p>}
   {!row.deleted_at&&row.retry_after&&<p>{ar?'في انتظار عامل المعالجة؛ أقرب محاولة: ':'Awaiting processing worker; earliest retry: '}<time dateTime={row.retry_after}>{new Intl.DateTimeFormat(ar?'ar':'en',{dateStyle:'medium',timeStyle:'short',timeZone:'UTC'}).format(new Date(row.retry_after))}</time></p>}
   {page.canManage&&row.retry_attempts>0&&<p>{ar?'محاولات إعادة المعالجة: ':'Reprocessing attempts: '}{row.retry_attempts}/3</p>}
   <p className="text-sm">{ar?'أُضيف: ':'Added: '}<time dateTime={row.created_at}>{new Intl.DateTimeFormat(ar?'ar':'en',{dateStyle:'medium',timeStyle:'medium',timeZone:'UTC'}).format(new Date(row.created_at))}</time></p>
   <p className="text-sm">{ar?'انتهاء الوصول: ':'Access expires: '}<time dateTime={row.expires_at}>{new Intl.DateTimeFormat(ar?'ar':'en',{dateStyle:'medium',timeStyle:'short',timeZone:'UTC'}).format(new Date(row.expires_at))}</time></p>
   {playbackEnabled&&!row.deleted_at&&!row.expired&&row.state==='ready'&&(page.canManage||row.view_enabled)&&<Button type="button" variant="outline" disabled={busy||loading||error||player!==null} onClick={()=>openPlayer(row)}>{ar?'مشاهدة التسجيل':'Watch recording'}</Button>}
   {player===row.id&&<RecordingPlayer key={`${course}:${row.id}:${row.revision}`} recording={row.id} ar={ar} onClose={closePlayer}/>}
   {downloadsEnabled&&!row.deleted_at&&!row.expired&&row.state==='ready'&&row.download_enabled&&(page.canManage||row.view_enabled)&&<><Button type="button" variant="outline" disabled={busy||loading||error||player!==null} onClick={()=>void startDownload(row)}>{ar?'تنزيل التسجيل':'Download recording'}</Button>
    {fileSupported&&<Button type="button" variant="outline" disabled={busy||loading||error||player!==null} onClick={()=>void startDownload(row,true)}>{ar?'حفظ في ملف (حتى 5 GB)':'Save to file (up to 5 GB)'}</Button>}</>}
   {download?.id===row.id&&<div className="space-y-2"><p role="status">{ar?'جارٍ تجهيز التنزيل…':'Preparing download…'}{download.progress&&` ${Math.floor(download.progress.received/download.progress.total*100)}%`}</p><Button type="button" variant="outline" disabled={saving} onClick={cancelDownload}>{ar?'إلغاء التنزيل':'Cancel download'}</Button></div>}
   {page.canManage&&!row.deleted_at&&<fieldset disabled={busy||loading||row.expired||row.state!=='ready'} className="space-y-2">
    <label className="flex gap-2 text-sm"><input type="checkbox" checked={row.view_enabled} onChange={e=>void change(row,e.target.checked,e.target.checked&&row.download_enabled)}/>{ar?'إتاحة المشاهدة للطلاب المسجلين':'Allow viewing for enrolled students'}</label>
    <label className="flex gap-2 text-sm"><input type="checkbox" checked={row.download_enabled} disabled={!row.view_enabled} onChange={e=>void change(row,row.view_enabled,e.target.checked)}/>{ar?'السماح بالتنزيل':'Allow downloads'}</label>
   </fieldset>}
   {row.deleted_at&&row.restore_until&&<p className="text-sm">{ar?'آخر موعد للاستعادة: ':'Restore before: '}<time dateTime={row.restore_until}>{new Intl.DateTimeFormat(ar?'ar':'en',{dateStyle:'medium',timeStyle:'short',timeZone:'UTC'}).format(new Date(row.restore_until))}</time></p>}
   {page.canManage&&<Button type="button" variant="outline" disabled={busy||loading||Boolean(row.deleted_at&&!row.can_restore)} onClick={()=>void trash(row)}>{row.deleted_at?(ar?'استعادة بشكل خاص':'Restore privately'):(ar?'نقل إلى السلة':'Move to trash')}</Button>}
  </article>)}
  <div className="flex flex-wrap gap-2">
   <Button type="button" variant="outline" disabled={loading||busy} onClick={()=>{setCursor(null);setRefresh(v=>v+1);}}>{ar?'تحديث التسجيلات':'Refresh recordings'}</Button>
   {cursor&&<Button type="button" variant="outline" disabled={loading||busy} onClick={()=>setCursor(null)}>{ar?'أول التسجيلات':'First recordings'}</Button>}
   {page?.next&&<Button type="button" variant="outline" disabled={loading||busy} onClick={()=>setCursor(page?.next??null)}>{ar?'تسجيلات أقدم':'Older recordings'}</Button>}
  </div>
 </section>;
}
