import {supabase} from '@/utils/supabaseClient';
import {createRecordingViewer, type DownloadProgress} from './downloadTransport';

export async function loadRecordingPlayback(id: string, signal: AbortSignal, progress: (value: DownloadProgress) => void) {
  if (import.meta.env.VITE_RECORDING_PLAYBACK_ENABLED !== 'true') throw new Error('Playback unavailable');
  return createRecordingViewer({
    endpoint: `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/recording-access`,
    anonKey: import.meta.env.VITE_SUPABASE_ANON_KEY,
    session: async () => {
      const {data, error} = await supabase.auth.getSession();
      return error || !data.session ? null : {user: data.session.user.id, token: data.session.access_token};
    },
  })(id, signal, progress);
}
