import {useEffect, useRef, useState} from 'react';
import {Button} from '@workspace/y-hub-ds/components/ui/button';
import {loadRecordingPlayback} from './playback';
import {RecordingDownloadError, type DownloadProgress, type RecordingPlayback} from './downloadTransport';

export function RecordingPlayer({recording, ar, onClose}: {recording: string; ar: boolean; onClose: () => void}) {
  const video = useRef<HTMLVideoElement>(null);
  const events = useRef({play: () => {}, seek: () => {}, error: () => {}});
  const [source, setSource] = useState<string>();
  const [progress, setProgress] = useState<DownloadProgress | null>(null);
  const [failure, setFailure] = useState<'unavailable' | 'too_large' | null>(null);
  const [checking, setChecking] = useState(false), [blocked, setBlocked] = useState(false);

  useEffect(() => {
    const controller = new AbortController(), media = video.current!;
    let active = true, objectUrl: string | undefined, playback: RecordingPlayback | undefined;
    let interval: ReturnType<typeof setInterval> | undefined, pending: Promise<void> | undefined;
    let loadTimer: ReturnType<typeof setTimeout> | undefined;
    let playEpoch = 0, allowPlay = false;
    setSource(undefined); setFailure(null); setProgress(null); setChecking(false); setBlocked(false);
    function detach() {
      media.pause(); media.removeAttribute('src'); media.load();
      if (objectUrl) { URL.revokeObjectURL(objectUrl); objectUrl = undefined; }
    }
    function fail(error: unknown) {
      if (!active || controller.signal.aborted) return;
      controller.abort(); playEpoch++; clearInterval(interval); clearTimeout(loadTimer); detach(); playback = undefined;
      setSource(undefined); setChecking(false); setBlocked(false); allowPlay = false;
      setFailure(error instanceof RecordingDownloadError && error.code === 'too_large' ? 'too_large' : 'unavailable');
    }
    function authorize(): Promise<void> {
      if (controller.signal.aborted || !playback) return Promise.reject(new Error('Playback closed'));
      if (pending) return pending;
      const check = playback.authorize;
      let timer: ReturnType<typeof setTimeout>;
      let abort: () => void;
      // This deadline also covers an unresponsive browser Auth session promise.
      pending = new Promise<void>((resolve, reject) => {
        timer = setTimeout(() => reject(new Error('Authorization timed out')), 15000);
        abort = () => reject(new Error('Playback closed'));
        controller.signal.addEventListener('abort', abort, {once: true});
        Promise.resolve().then(check).then(resolve, reject);
      }).finally(() => {
        clearTimeout(timer); controller.signal.removeEventListener('abort', abort);
      }).then(() => { controller.signal.throwIfAborted(); }).catch(error => {
        fail(error); throw error;
      }).finally(() => { pending = undefined; });
      return pending;
    }
    async function verifyAction(resume: boolean) {
      if (controller.signal.aborted || !playback) { media.pause(); return; }
      media.pause(); const epoch = ++playEpoch; setChecking(true); setBlocked(false);
      try {
        await authorize();
        if (!active || controller.signal.aborted || document.hidden || epoch !== playEpoch) return;
        if (resume) {
          allowPlay = true;
          try { await media.play(); }
          catch { allowPlay = false; if (active && !controller.signal.aborted) setBlocked(true); }
        }
      } catch { /* Failure disposes the media in authorize(). */ }
      finally { if (active && epoch === playEpoch) setChecking(false); }
    }
    events.current = {
      play: () => {
        if (controller.signal.aborted || document.hidden) { allowPlay = false; media.pause(); return; }
        if (allowPlay) { allowPlay = false; return; }
        void verifyAction(true);
      },
      seek: () => { void verifyAction(!media.paused); },
      error: () => fail(new Error('Media unavailable')),
    };
    const refresh = () => { if (!document.hidden && playback) void authorize().catch(() => {}); };
    const visibility = () => {
      playEpoch++; allowPlay = false; media.pause(); setChecking(false);
      if (!document.hidden) refresh();
    };
    const offline = () => fail(new Error('Offline'));
    const pageHide = () => fail(new Error('Page hidden'));
    window.addEventListener('offline', offline); window.addEventListener('focus', refresh);
    window.addEventListener('pagehide', pageHide); document.addEventListener('visibilitychange', visibility);
    loadTimer = setTimeout(() => fail(new Error('Preparation timed out')), 15 * 60 * 1000);
    if (!navigator.onLine) offline();
    else void loadRecordingPlayback(recording, controller.signal, value => {
      if (active && !controller.signal.aborted) setProgress(value);
    }).then(result => {
      if (!active || controller.signal.aborted) return;
      clearTimeout(loadTimer);
      playback = result; objectUrl = URL.createObjectURL(result.blob); setSource(objectUrl);
      interval = setInterval(refresh, 10000);
    }).catch(fail);
    return () => {
      active = false; controller.abort(); playEpoch++; clearInterval(interval); clearTimeout(loadTimer); detach(); playback = undefined;
      window.removeEventListener('offline', offline); window.removeEventListener('focus', refresh);
      window.removeEventListener('pagehide', pageHide); document.removeEventListener('visibilitychange', visibility);
      events.current = {play: () => {}, seek: () => {}, error: () => {}};
    };
  }, [recording]);

  return <section className="space-y-3 rounded-lg border p-3" aria-label={ar ? 'مشغل التسجيل' : 'Recording player'}>
    {!source && !failure && <p role="status">{ar ? 'جارٍ تجهيز المشاهدة…' : 'Preparing playback…'}{progress && ` ${Math.floor(progress.received / progress.total * 100)}%`}</p>}
    {checking && <p role="status">{ar ? 'جارٍ التحقق من صلاحية المشاهدة…' : 'Checking viewing access…'}</p>}
    {blocked && <p role="status">{ar ? 'اضغط تشغيل في المشغل للمتابعة.' : 'Press play in the player to continue.'}</p>}
    {failure && <p role="alert">{failure === 'too_large'
      ? (ar ? 'التسجيل أكبر من حد المشاهدة الحالي (128 MiB).' : 'This recording exceeds the current playback limit (128 MiB).')
      : (ar ? 'توقفت المشاهدة. تعذر تأكيد الصلاحية أو تشغيل الملف؛ أغلق المشغل وحدّث التسجيلات قبل المحاولة مجددًا.' : 'Playback stopped. Access or media could not be confirmed; close the player and refresh recordings before trying again.')}</p>}
    <video ref={video} src={source} hidden={!source} controls={!checking} playsInline preload="metadata"
      disablePictureInPicture disableRemotePlayback controlsList="nodownload noremoteplayback"
      className="w-full rounded-lg bg-black" aria-label={ar ? 'فيديو التسجيل' : 'Recorded video'}
      onPlay={() => events.current.play()} onSeeking={() => events.current.seek()} onError={() => events.current.error()}/>
    <Button type="button" variant="outline" onClick={onClose}>{ar ? 'إغلاق المشغل' : 'Close player'}</Button>
  </section>;
}
