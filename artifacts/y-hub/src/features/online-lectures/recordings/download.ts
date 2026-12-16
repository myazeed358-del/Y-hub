import {supabase} from '@/utils/supabaseClient';
import {createRecordingDownloader, type DownloadProgress} from './downloadTransport';

export async function downloadRecording(id: string, signal: AbortSignal, progress: (value: DownloadProgress) => void) {
  if (import.meta.env.VITE_RECORDING_DOWNLOADS_ENABLED !== 'true') throw new Error('Download unavailable');
  return createRecordingDownloader({
    endpoint: `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/recording-access`,
    anonKey: import.meta.env.VITE_SUPABASE_ANON_KEY,
    session: async () => {
      const {data, error} = await supabase.auth.getSession();
      return error || !data.session ? null : {user: data.session.user.id, token: data.session.access_token};
    },
  })(id, signal, progress);
}

/** The caller owns disposal, including on cancellation, route change and unmount. */
export function saveRecording(blob: Blob) {
  const url = URL.createObjectURL(blob), link = document.createElement('a');
  const dispose = () => URL.revokeObjectURL(url);
  try {
    link.href = url; link.download = 'recording.mp4'; link.rel = 'noreferrer';
    document.body.append(link); link.click();
  } catch (error) { dispose(); throw error; }
  finally { link.remove(); }
  const timer = window.setTimeout(dispose, 60000);
  return () => { window.clearTimeout(timer); dispose(); };
}
