/** Bounded media assembly. No ticket, token, range or partial file is persisted. */
export const RECORDING_DOWNLOAD_LIMIT = 128 * 1024 * 1024;
const RANGE_LIMIT = 1024 * 1024;
export class RecordingDownloadError extends Error {
  constructor(readonly code: 'unavailable' | 'too_large' | 'changed') { super(code); }
}
type Session = {user: string; token: string};
type Dependencies = {
  endpoint: string;
  anonKey: string;
  session: () => Promise<Session | null>;
  fetcher?: typeof fetch;
  now?: () => number;
};
type Ticket = {ticket: string; representation: string; size: number; range: number; expires: number};
export type DownloadProgress = {received: number; total: number};
export type RecordingPlayback = {blob: Blob; authorize: () => Promise<void>};
const fail = (): never => { throw new RecordingDownloadError('unavailable'); };

async function readBounded(response: Response, limit: number, signal: AbortSignal) {
  if (!response.body) return fail();
  const reader = response.body.getReader(), chunks: Uint8Array[] = [];
  let length = 0;
  const cancel = () => { void reader.cancel().catch(() => {}); };
  signal.addEventListener('abort', cancel, {once: true});
  try {
    signal.throwIfAborted();
    for (;;) {
      const part = await reader.read();
      signal.throwIfAborted();
      if (part.done) break;
      length += part.value.byteLength;
      if (length > limit) return fail();
      chunks.push(part.value);
    }
    const bytes = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
    return bytes;
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  } finally {
    signal.removeEventListener('abort', cancel);
    reader.releaseLock();
  }
}

function createRecordingTransfer({endpoint, anonKey, session, fetcher = fetch, now = Date.now}: Dependencies, download: boolean) {
  return async (recording: string, outerSignal: AbortSignal, progress: (value: DownloadProgress) => void = () => {}) => {
    const url = new URL(endpoint);
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash
      || url.pathname !== '/functions/v1/recording-access' || !anonKey
      || !/^[0-9a-f-]{36}$/.test(recording) || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(recording)) return fail();
    let signal = AbortSignal.any([outerSignal, AbortSignal.timeout(15 * 60 * 1000)]);
    let user: string | undefined, original: Ticket | undefined;
    const parts: Uint8Array<ArrayBuffer>[] = [];
    async function request(query: string, init: RequestInit) {
      signal.throwIfAborted();
      const current = await session();
      signal.throwIfAborted();
      if (!current?.user || !current.token || /\s/.test(current.token)) return fail();
      if (user && user !== current.user) throw new RecordingDownloadError('changed');
      user = current.user;
      const requestSignal = AbortSignal.any([signal, AbortSignal.timeout(15000)]);
      const response = await fetcher(endpoint + query, {...init, signal: requestSignal, redirect: 'error',
        credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer',
        headers: {...init.headers, apikey: anonKey, Authorization: `Bearer ${current.token}`}});
      try { requestSignal.throwIfAborted(); }
      catch (error) { await response.body?.cancel(); throw error; }
      return {response, requestSignal};
    }
    async function issue(): Promise<Ticket> {
      const {response, requestSignal} = await request('', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({recording, download})});
      if (response.status !== 200) { await response.body?.cancel(); return fail(); }
      let data;
      try { data = JSON.parse(new TextDecoder().decode(await readBounded(response, 4096, requestSignal))); }
      catch (error) { signal.throwIfAborted(); throw error instanceof RecordingDownloadError ? error : new RecordingDownloadError('unavailable'); }
      if (!data || typeof data.ticket !== 'string' || data.ticket.length > 1024 || /\s/.test(data.ticket) || !/^[-_a-zA-Z0-9]+\.[-_a-zA-Z0-9]+$/.test(data.ticket)
        || typeof data.representation !== 'string' || data.representation.length !== 43 || !/^[-_a-zA-Z0-9]{43}$/.test(data.representation)
        || typeof data.bytes !== 'string' || String(Number(data.bytes)) !== data.bytes || !Number.isSafeInteger(Number(data.bytes)) || Number(data.bytes) < 1
        || !Number.isInteger(data.max_range_bytes) || data.max_range_bytes < 1 || data.max_range_bytes > RANGE_LIMIT
        || typeof data.expires_at !== 'string' || !Number.isFinite(Date.parse(data.expires_at)) || Date.parse(data.expires_at) <= now() + 5000) return fail();
      const result = {ticket: data.ticket, representation: data.representation, size: Number(data.bytes), range: data.max_range_bytes, expires: Math.min(Date.parse(data.expires_at), now() + 25000)};
      if (original && (original.representation !== result.representation || original.size !== result.size)) throw new RecordingDownloadError('changed');
      if (result.size > RECORDING_DOWNLOAD_LIMIT) throw new RecordingDownloadError('too_large');
      return result;
    }
    try {
      let ticket = await issue(); original = ticket;
      progress({received: 0, total: original.size});
      for (let start = 0; start < original.size;) {
        signal.throwIfAborted();
        if (ticket.expires - now() <= 5000) ticket = await issue();
        let bytes: Uint8Array<ArrayBuffer> | undefined;
        for (let attempt = 0; attempt < 2; attempt++) {
          const end = Math.min(start + ticket.range, original.size) - 1;
          const {response, requestSignal} = await request('?ticket=' + encodeURIComponent(ticket.ticket), {headers: {Range: `bytes=${start}-${end}`}});
          // One fresh authorization and retry for expiry in transit; no generic retry loop.
          if (response.status === 401 && attempt === 0) { await response.body?.cancel(); ticket = await issue(); continue; }
          if (response.status !== 206 || response.headers.get('Content-Range') !== `bytes ${start}-${end}/${original.size}`
            || response.headers.get('Content-Length') !== String(end - start + 1)
            || response.headers.get('Content-Type')?.split(';')[0] !== 'video/mp4'
            || response.headers.get('X-Recording-Representation') !== original.representation) {
            await response.body?.cancel(); return fail();
          }
          bytes = await readBounded(response, end - start + 1, requestSignal);
          if (bytes.length !== end - start + 1) return fail();
          break;
        }
        if (!bytes) return fail();
        parts.push(bytes); start += bytes.length;
        progress({received: start, total: original.size});
      }
      // Reauthorize the whole assembled result before exposing browser media.
      await issue(); signal.throwIfAborted();
      const blob = new Blob(parts, {type: 'video/mp4'});
      // The assembly deadline must not cap a legitimate long playback session.
      // Later checks still use the caller lifetime and fresh per-request deadlines.
      signal = outerSignal;
      return {blob, authorize: async () => { await issue(); signal.throwIfAborted(); }};
    } finally { parts.length = 0; }
  };
}

export function createRecordingDownloader(dependencies: Dependencies) {
  const transfer = createRecordingTransfer(dependencies, true);
  return async (...args: Parameters<typeof transfer>) => (await transfer(...args)).blob;
}

export function createRecordingViewer(dependencies: Dependencies) {
  return createRecordingTransfer(dependencies, false);
}
