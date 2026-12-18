import {supabase} from '@/utils/supabaseClient';
import {createRecordingDownloader, createRecordingFileDownloader, type DownloadProgress} from './downloadTransport';

export async function downloadRecording(id: string, signal: AbortSignal, progress: (value: DownloadProgress) => void) {
  if (import.meta.env.VITE_RECORDING_DOWNLOADS_ENABLED !== 'true') throw new Error('Download unavailable');
  return createRecordingDownloader(dependencies())(id, signal, progress);
}

function dependencies() {
  return {
    endpoint: `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/recording-access`,
    anonKey: import.meta.env.VITE_SUPABASE_ANON_KEY,
    session: async () => {
      const {data, error} = await supabase.auth.getSession();
      return error || !data.session ? null : {user: data.session.user.id, token: data.session.access_token};
    },
  };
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

type SavePicker = (options: {suggestedName: string; types: {description: string; accept: Record<string, string[]>}[]}) => Promise<FileSystemFileHandle>;
function picker() {
  return (window as Window & {showSaveFilePicker?: SavePicker}).showSaveFilePicker;
}
export function canSaveRecordingFile() {
  return window.isSecureContext && typeof picker() === 'function';
}
export async function downloadRecordingFile(id: string, signal: AbortSignal, progress: (value: DownloadProgress) => void, committing: () => void) {
  if (import.meta.env.VITE_RECORDING_DOWNLOADS_ENABLED !== 'true' || !canSaveRecordingFile()) throw new Error('Download unavailable');
  signal.throwIfAborted();
  const handle = await picker()!.call(window, {
    suggestedName: 'recording.mp4',
    types: [{description: 'MP4', accept: {'video/mp4': ['.mp4']}}],
  });
  signal.throwIfAborted();
  await createRecordingFileDownloader(dependencies())(id, signal, progress, handle, committing);
}
