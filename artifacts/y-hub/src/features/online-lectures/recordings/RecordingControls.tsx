import {useEffect,useRef,useState} from 'react';
import {Button} from '@workspace/y-hub-ds/components/ui/button';
import {recordingCommands as repo,type RecordingJob} from './commands';
const labels:Record<RecordingJob['state'],[string,string]>={start_queued:['طلب البدء ينتظر الإرسال','Start queued'],start_dispatched:['جارٍ التحقق من بدء التسجيل','Start awaiting confirmation'],submitted:['قبل المزود الطلب؛ الملف ليس جاهزًا بعد','Provider accepted the request; file not ready'],stop_queued:['طلب الإيقاف ينتظر الإرسال','Stop queued'],stop_dispatched:['جارٍ التحقق من إيقاف التسجيل','Stop awaiting confirmation'],uncertain:['نتيجة الطلب غير مؤكدة؛ انتظر التحقق','Outcome uncertain; awaiting verification'],finished:['انتهت مهمة التسجيل؛ راجع قائمة الملفات لاحقًا','Recording job ended; check the catalog later'],cancelled:['أُلغي طلب التسجيل','Recording request cancelled']};
export function RecordingControls({lecture,ar}:{lecture:string;ar:boolean}){return <Controls key={lecture} lecture={lecture} ar={ar}/>;}
function Controls({lecture,ar}:{lecture:string;ar:boolean}){
 const [job,setJob]=useState<RecordingJob|null>(null),[verified,setVerified]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(false);
 const working=useRef(false),epoch=useRef(0),requestId=useRef<string|null>(null);
 async function run(operation:()=>Promise<RecordingJob|null>){
  if(working.current)return;const version=epoch.current;working.current=true;setBusy(true);setVerified(false);setError(false);
  try{const value=await operation();if(epoch.current===version){setJob(value);setVerified(true);if(value)requestId.current=null;}}
  catch{if(epoch.current===version)setError(true);}
  finally{if(epoch.current===version){working.current=false;setBusy(false);}}
 }
 useEffect(()=>{epoch.current++;working.current=false;void run(()=>repo.latest(lecture));return()=>{epoch.current++;working.current=false;};},[lecture]);
 const canStart=verified&&(!job||['finished','cancelled'].includes(job.state));
 const canStop=verified&&job&&['start_queued','submitted'].includes(job.state);
 return <section aria-label={ar?'إدارة التسجيل':'Recording controls'} className="rounded-lg border border-border p-3 space-y-2">
 <p aria-live="polite">{!verified?(ar?'حالة الطلب غير مؤكدة؛ حدّث قبل المتابعة.':'Request status unconfirmed; refresh before continuing.'):job?labels[job.state][ar?0:1]:(ar?'لا يوجد طلب تسجيل سابق.':'No previous recording request.')}</p>
 {error&&<p role="alert">{ar?'تعذر تأكيد الطلب. حدّث الحالة قبل إعادة المحاولة.':'Could not confirm the request. Refresh status before retrying.'}</p>}
 <div className="flex flex-wrap gap-2">
 <Button disabled={busy||!canStart} onClick={()=>{if(working.current)return;requestId.current??=crypto.randomUUID();const id=requestId.current;void run(()=>repo.start(lecture,id));}}>{ar?'بدء التسجيل':'Start recording'}</Button>
 <Button variant="outline" disabled={busy||!canStop} onClick={()=>{if(job)void run(()=>repo.stop(job.id,job.revision));}}>{job?.state==='start_queued'?(ar?'إلغاء طلب البدء':'Cancel queued start'):(ar?'إيقاف التسجيل':'Stop recording')}</Button>
 <Button variant="outline" disabled={busy} onClick={()=>void run(()=>repo.latest(lecture))}>{ar?'تحديث حالة التسجيل':'Refresh recording status'}</Button>
 </div></section>;
}
