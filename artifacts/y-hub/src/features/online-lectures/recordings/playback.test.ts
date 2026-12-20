import {afterEach,expect,it,vi} from 'vitest';
const mocks=vi.hoisted(()=>({session:vi.fn(),factory:vi.fn(),transfer:vi.fn()}));
vi.mock('@/utils/supabaseClient',()=>({supabase:{auth:{getSession:mocks.session}}}));
vi.mock('./downloadTransport',()=>({createRecordingViewer:mocks.factory}));
import {loadRecordingPlayback} from './playback';
afterEach(()=>{vi.resetAllMocks();vi.unstubAllEnvs();});
it('requires independent playback opt-in and obtains the current user session',async()=>{
 const signal=new AbortController().signal,progress=vi.fn();vi.stubEnv('VITE_RECORDING_DOWNLOADS_ENABLED','true');await expect(loadRecordingPlayback('id',signal,progress)).rejects.toThrow();expect(mocks.factory).not.toHaveBeenCalled();
 vi.stubEnv('VITE_RECORDING_PLAYBACK_ENABLED','true');vi.stubEnv('VITE_SUPABASE_URL','https://isolated.test');vi.stubEnv('VITE_SUPABASE_ANON_KEY','public');mocks.factory.mockReturnValue(mocks.transfer);
 await loadRecordingPlayback('id',signal,progress);expect(mocks.factory.mock.calls[0][0]).toMatchObject({endpoint:'https://isolated.test/functions/v1/recording-access',anonKey:'public'});expect(mocks.transfer).toHaveBeenCalledWith('id',signal,progress);
 const session=mocks.factory.mock.calls[0][0].session;mocks.session.mockResolvedValue({data:{session:{user:{id:'user'},access_token:'token'}},error:null});expect(await session()).toEqual({user:'user',token:'token'});
 mocks.session.mockResolvedValue({data:{session:null},error:null});expect(await session()).toBeNull();
});
