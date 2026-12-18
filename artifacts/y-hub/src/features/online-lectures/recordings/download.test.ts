import {afterEach,beforeEach,expect,it,vi} from 'vitest';
const mocks=vi.hoisted(()=>({session:vi.fn(),factory:vi.fn(),transfer:vi.fn()}));
vi.mock('@/utils/supabaseClient',()=>({supabase:{auth:{getSession:mocks.session}}}));
vi.mock('./downloadTransport',()=>({createRecordingDownloader:mocks.factory}));
import {downloadRecording,saveRecording} from './download';
beforeEach(()=>{vi.resetAllMocks();mocks.factory.mockReturnValue(mocks.transfer);});
afterEach(()=>{vi.unstubAllEnvs();vi.unstubAllGlobals();vi.restoreAllMocks();vi.useRealTimers();});
it('requires opt-in and uses only the configured gateway and current browser session',async()=>{
 const signal=new AbortController().signal,progress=vi.fn();await expect(downloadRecording('id',signal,progress)).rejects.toThrow();expect(mocks.factory).not.toHaveBeenCalled();
 vi.stubEnv('VITE_RECORDING_DOWNLOADS_ENABLED','true');vi.stubEnv('VITE_SUPABASE_URL','https://isolated.test');vi.stubEnv('VITE_SUPABASE_ANON_KEY','public');
 await downloadRecording('id',signal,progress);expect(mocks.factory.mock.calls[0][0]).toMatchObject({endpoint:'https://isolated.test/functions/v1/recording-access',anonKey:'public'});expect(mocks.transfer).toHaveBeenCalledWith('id',signal,progress);
 const session=mocks.factory.mock.calls[0][0].session;mocks.session.mockResolvedValue({data:{session:{user:{id:'user'},access_token:'token'}},error:null});expect(await session()).toEqual({user:'user',token:'token'});
 mocks.session.mockResolvedValue({data:{session:null},error:null});expect(await session()).toBeNull();
});
it('saves only a complete Blob with a fixed name and revokes the object URL',()=>{
 vi.useFakeTimers();const create=vi.fn().mockReturnValue('blob:isolated'),revoke=vi.fn();vi.stubGlobal('URL',class extends URL {static createObjectURL=create;static revokeObjectURL=revoke;});
 const click=vi.spyOn(HTMLAnchorElement.prototype,'click').mockImplementation(function(this:HTMLAnchorElement){expect(this.download).toBe('recording.mp4');expect(this.href).toBe('blob:isolated');expect(this.isConnected).toBe(true);});
 const blob=new Blob(['complete']),dispose=saveRecording(blob);expect(create).toHaveBeenCalledWith(blob);expect(click).toHaveBeenCalledOnce();expect(document.querySelector('a')).toBeNull();expect(revoke).not.toHaveBeenCalled();dispose();expect(revoke).toHaveBeenCalledWith('blob:isolated');
});
it('releases URLs after a minute and when the browser download click fails',()=>{
 vi.useFakeTimers();const revoke=vi.fn();vi.stubGlobal('URL',class extends URL {static createObjectURL=vi.fn().mockReturnValue('blob:isolated');static revokeObjectURL=revoke;});
 const click=vi.spyOn(HTMLAnchorElement.prototype,'click').mockImplementation(()=>{});saveRecording(new Blob());vi.advanceTimersByTime(60000);expect(revoke).toHaveBeenCalledTimes(1);
 click.mockImplementation(()=>{throw new Error('browser rejected');});expect(()=>saveRecording(new Blob())).toThrow();expect(revoke).toHaveBeenCalledTimes(2);expect(document.querySelector('a')).toBeNull();
});
