import {act,cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {RecordingCatalog} from './RecordingCatalog';
import * as api from './repository';
import * as delivery from './download';
import {RecordingDownloadError} from './downloadTransport';
vi.mock('./RecordingPlayer',()=>({RecordingPlayer:({recording,onClose}:{recording:string;onClose:()=>void})=><div data-testid="player" data-recording={recording}><button onClick={onClose}>Close player</button></div>}));
vi.mock('./download',()=>({canSaveRecordingFile:vi.fn(),downloadRecordingFile:vi.fn(),downloadRecording:vi.fn(),saveRecording:vi.fn()}));
vi.mock('./repository',()=>({listRecordings:vi.fn(),setRecordingPolicy:vi.fn(),setRecordingTrash:vi.fn()}));
const mocked=vi.mocked(api),id='11111111-1111-4111-8111-111111111111';
const row:api.Recording={id,lecture_id:id,lecture_title:'Recorded lesson',state:'ready',view_enabled:false,download_enabled:false,revision:4,created_at:'2026-12-01T12:00:00Z',expires_at:'2027-04-01T12:00:00Z',retry_attempts:0,retry_after:null,retry_needs_attention:false,expired:false,deleted_at:null,restore_until:null,can_restore:false};
function enableDownloads(){vi.stubEnv('VITE_RECORDING_DOWNLOADS_ENABLED','true');mocked.listRecordings.mockResolvedValue({canManage:true,rows:[{...row,view_enabled:true,download_enabled:true}],next:null});}
beforeEach(()=>{vi.resetAllMocks();mocked.listRecordings.mockResolvedValue({canManage:true,rows:[row],next:null});});
afterEach(()=>{cleanup();vi.restoreAllMocks();vi.unstubAllEnvs();});
it('uses server authority, shows expiry and does not invent a playback URL',async()=>{
 mocked.listRecordings.mockResolvedValue({canManage:false,rows:[{...row,view_enabled:true}],next:null});render(<RecordingCatalog course={id} ar={false}/>);
 await screen.findByText('Recorded lesson');expect(screen.queryByRole('checkbox')).toBeNull();expect(screen.queryByRole('link')).toBeNull();expect(screen.getByText(/Recording and playback are not available yet/)).toBeTruthy();expect(screen.getByText(/Access expires/)).toBeTruthy();
});
it('writes a revision-checked view policy and reloads authoritative data',async()=>{
 mocked.setRecordingPolicy.mockResolvedValue({id,revision:5,view_enabled:true,download_enabled:false});render(<RecordingCatalog course={id} ar={false}/>);
 fireEvent.click(await screen.findByLabelText('Allow viewing for enrolled students'));
 await waitFor(()=>expect(mocked.setRecordingPolicy).toHaveBeenCalledWith(id,true,false,4,expect.any(AbortSignal)));
 await waitFor(()=>expect(mocked.listRecordings).toHaveBeenCalledTimes(2));
});
it('requires confirmation before allowing downloadable copies',async()=>{
 mocked.listRecordings.mockResolvedValue({canManage:true,rows:[{...row,view_enabled:true}],next:null});const confirm=vi.spyOn(window,'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
 mocked.setRecordingPolicy.mockResolvedValue({id,revision:5,view_enabled:true,download_enabled:true});render(<RecordingCatalog course={id} ar={false}/>);
 const box=await screen.findByLabelText('Allow downloads');fireEvent.click(box);expect(mocked.setRecordingPolicy).not.toHaveBeenCalled();fireEvent.click(box);
 await waitFor(()=>expect(mocked.setRecordingPolicy).toHaveBeenCalledWith(id,true,true,4,expect.any(AbortSignal)));expect(confirm).toHaveBeenCalledTimes(2);
});
it('clears stale controls on a conflict and offers a refresh',async()=>{
 mocked.setRecordingPolicy.mockRejectedValue(new Error('private SQL'));render(<RecordingCatalog course={id} ar={false}/>);
 fireEvent.click(await screen.findByLabelText('Allow viewing for enrolled students'));await screen.findByRole('alert');expect(screen.queryByRole('checkbox')).toBeNull();expect(screen.queryByText('private SQL')).toBeNull();
 fireEvent.click(screen.getByText('Refresh recordings'));await screen.findByText('Recorded lesson');
});
it.each([{...row,state:'processing' as const},{...row,expired:true}])('prevents policy changes for unavailable records',async unavailable=>{
 mocked.listRecordings.mockResolvedValue({canManage:true,rows:[unavailable],next:null});render(<RecordingCatalog course={id} ar={false}/>);
 const box=await screen.findByLabelText('Allow viewing for enrolled students');expect(box.closest('fieldset')?.disabled).toBe(true);fireEvent.click(box);expect(mocked.setRecordingPolicy).not.toHaveBeenCalled();
});
it('aborts old data on identity/section unmount',async()=>{
 let resolve!:(page:Awaited<ReturnType<typeof api.listRecordings>>)=>void;mocked.listRecordings.mockReturnValue(new Promise(done=>{resolve=done;}));const view=render(<RecordingCatalog course={id} ar/>);const signal=mocked.listRecordings.mock.calls[0][2];view.unmount();expect(signal.aborted).toBe(true);
 await act(async()=>resolve({canManage:true,rows:[row],next:null}));expect(screen.queryByText('Recorded lesson')).toBeNull();
});
it('confirms deletion, sends loaded revision and reloads the catalog',async()=>{
 const confirm=vi.spyOn(window,'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
 mocked.setRecordingTrash.mockResolvedValue({id,revision:5,deleted_at:'2026-12-03T12:00:00Z'});
 render(<RecordingCatalog course={id} ar={false}/>);const button=await screen.findByText('Move to trash');fireEvent.click(button);expect(mocked.setRecordingTrash).not.toHaveBeenCalled();fireEvent.click(button);
 await waitFor(()=>expect(mocked.setRecordingTrash).toHaveBeenCalledWith(id,true,4,expect.any(AbortSignal)));await waitFor(()=>expect(mocked.listRecordings).toHaveBeenCalledTimes(2));expect(confirm).toHaveBeenCalledTimes(2);
});
it('shows trash deadline and restores privately without policy controls',async()=>{
 mocked.listRecordings.mockResolvedValue({canManage:true,rows:[{...row,deleted_at:'2026-12-03T12:00:00Z',restore_until:'2026-12-10T12:00:00Z',can_restore:true}],next:null});
 mocked.setRecordingTrash.mockResolvedValue({id,revision:5,deleted_at:null});render(<RecordingCatalog course={id} ar={false}/>);
 fireEvent.click(await screen.findByText('Restore privately'));expect(screen.queryByRole('checkbox')).toBeNull();expect(screen.getByText(/Restore before/)).toBeTruthy();await waitFor(()=>expect(mocked.setRecordingTrash).toHaveBeenCalledWith(id,false,4,expect.any(AbortSignal)));
});
it('uses server restore eligibility and clears stale data on trash failure',async()=>{
 mocked.listRecordings.mockResolvedValueOnce({canManage:true,rows:[{...row,deleted_at:'2026-12-03T12:00:00Z',can_restore:false}],next:null});render(<RecordingCatalog course={id} ar={false}/>);
 const restore=await screen.findByText('Restore privately');expect((restore as HTMLButtonElement).disabled).toBe(true);fireEvent.click(restore);expect(mocked.setRecordingTrash).not.toHaveBeenCalled();
 fireEvent.click(screen.getByText('Refresh recordings'));vi.spyOn(window,'confirm').mockReturnValue(true);mocked.setRecordingTrash.mockRejectedValue(new Error('private SQL'));
 fireEvent.click(await screen.findByText('Move to trash'));await screen.findByRole('alert');expect(screen.queryByText('Move to trash')).toBeNull();expect(screen.queryByText('private SQL')).toBeNull();
});

it('shows queued and exhausted processing honestly without claiming automatic execution',async()=>{
 mocked.listRecordings.mockResolvedValueOnce({canManage:true,rows:[{...row,state:'failed',retry_attempts:1,retry_after:'2026-12-04T13:00:00Z'}],next:null});render(<RecordingCatalog course={id} ar={false}/>);
 await screen.findByText(/Awaiting processing worker/);expect(screen.getByText('Reprocessing attempts: 1/3')).toBeTruthy();
 mocked.listRecordings.mockResolvedValueOnce({canManage:true,rows:[{...row,state:'failed',retry_attempts:3,retry_needs_attention:true}],next:null});fireEvent.click(screen.getByText('Refresh recordings'));
 await screen.findByText(/instructor or administrator intervention required/);expect(screen.queryByText(/Awaiting processing worker/)).toBeNull();
});
it('keeps downloads disabled unless explicitly enabled',async()=>{
 render(<RecordingCatalog course={id} ar={false}/>);await screen.findByText('Recorded lesson');expect(screen.queryByText('Download recording')).toBeNull();expect(delivery.downloadRecording).not.toHaveBeenCalled();
});
it('downloads only eligible rows, uses a fixed filename helper and disposes the URL on unmount',async()=>{
 enableDownloads();const dispose=vi.fn(),blob=new Blob(['verified']);vi.mocked(delivery.downloadRecording).mockResolvedValue(blob);vi.mocked(delivery.saveRecording).mockReturnValue(dispose);
 const view=render(<RecordingCatalog course={id} ar={false}/>);fireEvent.click(await screen.findByText('Download recording'));
 await screen.findByText('File prepared for browser download.');expect(delivery.downloadRecording).toHaveBeenCalledWith(id,expect.any(AbortSignal),expect.any(Function));expect(delivery.saveRecording).toHaveBeenCalledWith(blob);view.unmount();expect(dispose).toHaveBeenCalledTimes(1);
});
it.each([{...row,state:'processing' as const},{...row,expired:true},{...row,deleted_at:'2026-12-03T12:00:00Z'},{...row}])('hides unavailable student downloads',async unavailable=>{
 enableDownloads();mocked.listRecordings.mockResolvedValue({canManage:false,rows:[unavailable],next:null});render(<RecordingCatalog course={id} ar={false}/>);await screen.findByText('Recorded lesson');expect(screen.queryByText('Download recording')).toBeNull();
});
it('allows an eligible student and prevents concurrent downloads or mutations',async()=>{
 enableDownloads();mocked.listRecordings.mockResolvedValue({canManage:false,rows:[{...row,view_enabled:true,download_enabled:true}],next:null});
 vi.mocked(delivery.downloadRecording).mockImplementation(async(_id,_signal,progress)=>{progress({received:4,total:8});return new Promise(()=>{});});
 render(<RecordingCatalog course={id} ar={false}/>);fireEvent.click(await screen.findByText('Download recording'));
 await screen.findByText('Preparing download… 50%');fireEvent.click(screen.getByText('Download recording'));expect(delivery.downloadRecording).toHaveBeenCalledTimes(1);expect((screen.getByText('Refresh recordings') as HTMLButtonElement).disabled).toBe(true);
});
it('cancels and discards a late completion, then allows a fresh download',async()=>{
 enableDownloads();let finish!:(blob:Blob)=>void;vi.mocked(delivery.downloadRecording).mockReturnValueOnce(new Promise(resolve=>{finish=resolve;}));
 render(<RecordingCatalog course={id} ar={false}/>);fireEvent.click(await screen.findByText('Download recording'));const signal=vi.mocked(delivery.downloadRecording).mock.calls[0][1];fireEvent.click(screen.getByText('Cancel download'));
 expect(signal.aborted).toBe(true);await screen.findByText('Download cancelled.');await act(async()=>finish(new Blob(['late'])));expect(delivery.saveRecording).not.toHaveBeenCalled();expect((screen.getByText('Download recording') as HTMLButtonElement).disabled).toBe(false);
});
it('aborts when the section changes and prevents old results or progress from reaching the new section',async()=>{
 enableDownloads();let finish!:(blob:Blob)=>void;vi.mocked(delivery.downloadRecording).mockReturnValueOnce(new Promise(resolve=>{finish=resolve;}));
 const view=render(<RecordingCatalog course={id} ar={false}/>);fireEvent.click(await screen.findByText('Download recording'));const [,signal,progress]=vi.mocked(delivery.downloadRecording).mock.calls[0];view.rerender(<RecordingCatalog course="22222222-2222-4222-8222-222222222222" ar={false}/>);
 await screen.findByText('Recorded lesson');expect(signal.aborted).toBe(true);await act(async()=>{progress({received:8,total:8});finish(new Blob(['late']));});expect(delivery.saveRecording).not.toHaveBeenCalled();expect(screen.queryByText(/Preparing download/)).toBeNull();
});
it.each([new RecordingDownloadError('too_large'),new Error('secret upstream path')])('reports safe actionable download errors',async failure=>{
 enableDownloads();vi.mocked(delivery.downloadRecording).mockRejectedValue(failure);render(<RecordingCatalog course={id} ar={false}/>);fireEvent.click(await screen.findByText('Download recording'));const alert=await screen.findByRole('alert');expect(alert.textContent).toContain(failure instanceof RecordingDownloadError?'128 MiB':'Refresh recordings');expect(screen.queryByText('secret upstream path')).toBeNull();expect(delivery.saveRecording).not.toHaveBeenCalled();
});
it('does not let a cancelled transfer unlock or publish over a newer download',async()=>{
 enableDownloads();let old!:(blob:Blob)=>void,next!:(blob:Blob)=>void;
 vi.mocked(delivery.downloadRecording).mockReturnValueOnce(new Promise(resolve=>{old=resolve;})).mockReturnValueOnce(new Promise(resolve=>{next=resolve;}));
 render(<RecordingCatalog course={id} ar={false}/>);fireEvent.click(await screen.findByText('Download recording'));fireEvent.click(screen.getByText('Cancel download'));fireEvent.click(screen.getByText('Download recording'));
 await act(async()=>old(new Blob(['old'])));expect(delivery.saveRecording).not.toHaveBeenCalled();expect((screen.getByText('Download recording') as HTMLButtonElement).disabled).toBe(true);expect(screen.getByText('Cancel download')).toBeTruthy();
 const fresh=new Blob(['fresh']);await act(async()=>next(fresh));expect(delivery.saveRecording).toHaveBeenCalledTimes(1);expect(delivery.saveRecording).toHaveBeenCalledWith(fresh);
});

it('keeps downloads disabled for managers when the catalog download policy is off',async()=>{
 enableDownloads();mocked.listRecordings.mockResolvedValue({canManage:true,rows:[row],next:null});render(<RecordingCatalog course={id} ar={false}/>);await screen.findByText('Recorded lesson');expect(screen.queryByText('Download recording')).toBeNull();expect(delivery.downloadRecording).not.toHaveBeenCalled();
});
it('keeps playback unavailable by default',async()=>{render(<RecordingCatalog course={id} ar={false}/>);await screen.findByText('Recorded lesson');expect(screen.queryByText('Watch recording')).toBeNull();});
it('allows student viewing without download permission and closes on refresh',async()=>{
 vi.stubEnv('VITE_RECORDING_PLAYBACK_ENABLED','true');mocked.listRecordings.mockResolvedValue({canManage:false,rows:[{...row,view_enabled:true}],next:null});render(<RecordingCatalog course={id} ar={false}/>);fireEvent.click(await screen.findByText('Watch recording'));expect(screen.getByTestId('player').dataset.recording).toBe(id);expect(screen.queryByText('Download recording')).toBeNull();fireEvent.click(screen.getByText('Refresh recordings'));await waitFor(()=>expect(screen.queryByTestId('player')).toBeNull());
});
it.each([{...row},{...row,view_enabled:true,expired:true},{...row,view_enabled:true,state:'processing' as const},{...row,view_enabled:true,deleted_at:'2026-12-16T00:00:00Z'}])('hides unavailable student playback',async unavailable=>{
 vi.stubEnv('VITE_RECORDING_PLAYBACK_ENABLED','true');mocked.listRecordings.mockResolvedValue({canManage:false,rows:[unavailable],next:null});render(<RecordingCatalog course={id} ar={false}/>);await screen.findByText('Recorded lesson');expect(screen.queryByText('Watch recording')).toBeNull();
});
it('permits the current manager to view privately and closes before policy changes',async()=>{
 vi.stubEnv('VITE_RECORDING_PLAYBACK_ENABLED','true');mocked.setRecordingPolicy.mockResolvedValue({id,revision:5,view_enabled:true,download_enabled:false});render(<RecordingCatalog course={id} ar={false}/>);fireEvent.click(await screen.findByText('Watch recording'));expect(screen.getByTestId('player')).toBeTruthy();fireEvent.click(screen.getByLabelText('Allow viewing for enrolled students'));expect(screen.queryByTestId('player')).toBeNull();await waitFor(()=>expect(mocked.setRecordingPolicy).toHaveBeenCalled());
});
it('prevents concurrent playback and download, then allows download after closing',async()=>{
 enableDownloads();vi.stubEnv('VITE_RECORDING_PLAYBACK_ENABLED','true');vi.mocked(delivery.downloadRecording).mockReturnValue(new Promise(()=>{}));render(<RecordingCatalog course={id} ar={false}/>);fireEvent.click(await screen.findByText('Watch recording'));fireEvent.click(screen.getByText('Download recording'));expect(delivery.downloadRecording).not.toHaveBeenCalled();fireEvent.click(screen.getByText('Close player'));fireEvent.click(screen.getByText('Download recording'));expect(delivery.downloadRecording).toHaveBeenCalledTimes(1);expect((screen.getByText('Watch recording') as HTMLButtonElement).disabled).toBe(true);
});
it('disposes the selected player when the section changes',async()=>{
 vi.stubEnv('VITE_RECORDING_PLAYBACK_ENABLED','true');const view=render(<RecordingCatalog course={id} ar={false}/>);fireEvent.click(await screen.findByText('Watch recording'));view.rerender(<RecordingCatalog course="22222222-2222-4222-8222-222222222222" ar={false}/>);await waitFor(()=>expect(screen.queryByTestId('player')).toBeNull());
});
it('saves directly to a selected file without allocating a download URL',async()=>{
 enableDownloads();vi.mocked(delivery.canSaveRecordingFile).mockReturnValue(true);
 let finish!:()=>void;vi.mocked(delivery.downloadRecordingFile).mockImplementation(async(_id,_signal,progress,commit)=>{progress({received:8,total:8});commit();await new Promise<void>(r=>{finish=r;});});
 render(<RecordingCatalog course={id} ar={false}/>);fireEvent.click(await screen.findByText('Save to file (up to 5 GB)'));
 expect((screen.getByText('Cancel download') as HTMLButtonElement).disabled).toBe(true);await act(async()=>finish());await screen.findByText('Recording saved to the selected file.');expect(delivery.saveRecording).not.toHaveBeenCalled();
});
it('reports native picker dismissal as cancellation',async()=>{
 enableDownloads();vi.mocked(delivery.canSaveRecordingFile).mockReturnValue(true);vi.mocked(delivery.downloadRecordingFile).mockRejectedValue(new DOMException('dismissed','AbortError'));
 render(<RecordingCatalog course={id} ar={false}/>);fireEvent.click(await screen.findByText('Save to file (up to 5 GB)'));await screen.findByText('Download cancelled.');expect(delivery.downloadRecording).not.toHaveBeenCalled();
});
