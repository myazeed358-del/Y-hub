// @vitest-environment node
import {beforeEach,expect,it,vi} from 'vitest';
import {createRecordingStorageProbe} from './storageProbe';
const key='11111111-1111-4111-8111-111111111111.mp4';
const evidence={id:'EG_test',room:'yhub-lecture-22222222-2222-4222-8222-222222222222',state:'complete' as const,objectKey:key,bytes:'64',duration:'1000000000'};
const config={enabled:true,url:'https://db.test',serviceKey:'private-test-key'};
const fetcher=vi.fn<typeof fetch>();
function mp4(){const bytes=new Uint8Array(64);new DataView(bytes.buffer).setUint32(0,24);bytes.set(new TextEncoder().encode('ftypisom'),4);bytes.set(new TextEncoder().encode('isommp42'),16);return bytes;}
const headers=()=>({'content-type':'video/mp4','content-length':'64',etag:'"version-one"'});
const bucket=(isPublic=false)=>new Response(JSON.stringify({id:'lecture-recordings',public:isPublic}));
const head=(extra:Record<string,string>={})=>new Response(null,{headers:{...headers(),...extra}});
const sample=(extra:Record<string,string>={},bytes=mp4(),status=206)=>new Response(bytes,{status,headers:{...headers(),'content-range':'bytes 0-63/64',...extra}});
function fixture(){fetcher.mockResolvedValueOnce(bucket()).mockResolvedValueOnce(head()).mockResolvedValueOnce(sample()).mockResolvedValueOnce(head()).mockResolvedValueOnce(bucket());}
beforeEach(()=>{vi.resetAllMocks();});
it('probes private storage conditionally and returns only scoped sample evidence',async()=>{
 fixture();const result=await createRecordingStorageProbe(config,fetcher)(evidence);expect(result).toMatchObject({objectKey:key,bytes:'64',etag:'"version-one"'});expect(result.prefixSha256).toMatch(/^[0-9a-f]{64}$/);expect(JSON.stringify(result)).not.toContain(config.serviceKey);
 expect(fetcher).toHaveBeenCalledTimes(5);expect(fetcher.mock.calls[2][1]?.headers).toMatchObject({Range:'bytes=0-63','If-Match':'"version-one"'});for(const [url,init] of fetcher.mock.calls){expect(String(url)).toMatch(/^https:\/\/db.test\/storage\/v1\//);expect(init?.redirect).toBe('error');}
});
it('rejects disabled configuration and unsafe identity before network',async()=>{
 await expect(createRecordingStorageProbe({...config,enabled:false},fetcher)(evidence)).rejects.toThrow();await expect(createRecordingStorageProbe(config,fetcher)({...evidence,objectKey:'../secret.mp4'})).rejects.toThrow();expect(fetcher).not.toHaveBeenCalled();
});
it('requires a private bucket before reading bytes',async()=>{
 fetcher.mockResolvedValueOnce(bucket(true));await expect(createRecordingStorageProbe(config,fetcher)(evidence)).rejects.toThrow();expect(fetcher).toHaveBeenCalledOnce();
});
it.each([{'content-length':'65'},{etag:'W/"weak"'},{etag:''},{'content-type':'text/html'},{'content-encoding':'gzip'}])('rejects mismatched or unsafe metadata %j',async extra=>{
 fetcher.mockResolvedValueOnce(bucket()).mockResolvedValueOnce(head(extra));await expect(createRecordingStorageProbe(config,fetcher)(evidence)).rejects.toThrow();expect(fetcher).toHaveBeenCalledTimes(2);
});
it.each([{'content-range':'bytes 1-64/65'},{etag:'"changed"'},{'content-length':'63'}])('rejects inconsistent range evidence %j',async extra=>{
 fetcher.mockResolvedValueOnce(bucket()).mockResolvedValueOnce(head()).mockResolvedValueOnce(sample(extra));await expect(createRecordingStorageProbe(config,fetcher)(evidence)).rejects.toThrow();
});
it('rejects ignored ranges and oversized streams',async()=>{
 for(const response of [sample({},mp4(),200),sample({},new Uint8Array(65))]){fetcher.mockResolvedValueOnce(bucket()).mockResolvedValueOnce(head()).mockResolvedValueOnce(response);await expect(createRecordingStorageProbe(config,fetcher)(evidence)).rejects.toThrow();}
});
it.each(['magic','box','brand'])('rejects invalid MP4 prefix %s',async kind=>{
 const bytes=mp4();if(kind==='magic')bytes[4]=0;if(kind==='box')new DataView(bytes.buffer).setUint32(0,10000);if(kind==='brand'){bytes.fill(0,8);}
 fetcher.mockResolvedValueOnce(bucket()).mockResolvedValueOnce(head()).mockResolvedValueOnce(sample({},bytes));await expect(createRecordingStorageProbe(config,fetcher)(evidence)).rejects.toThrow();
});
it('rejects changes to the object or bucket during probing',async()=>{
 fetcher.mockResolvedValueOnce(bucket()).mockResolvedValueOnce(head()).mockResolvedValueOnce(sample()).mockResolvedValueOnce(head({etag:'"changed"'}));await expect(createRecordingStorageProbe(config,fetcher)(evidence)).rejects.toThrow();
 fetcher.mockResolvedValueOnce(bucket()).mockResolvedValueOnce(head()).mockResolvedValueOnce(sample()).mockResolvedValueOnce(head()).mockResolvedValueOnce(bucket(true));await expect(createRecordingStorageProbe(config,fetcher)(evidence)).rejects.toThrow();
});
it('propagates cancellation without contacting storage or exposing upstream errors',async()=>{
 const abort=new AbortController();abort.abort();await expect(createRecordingStorageProbe(config,fetcher)(evidence,abort.signal)).rejects.toThrow('Recording storage evidence unavailable');expect(fetcher).not.toHaveBeenCalled();fetcher.mockRejectedValue(new Error(config.serviceKey));await expect(createRecordingStorageProbe(config,fetcher)(evidence)).rejects.toThrow('Recording storage evidence unavailable');
});
