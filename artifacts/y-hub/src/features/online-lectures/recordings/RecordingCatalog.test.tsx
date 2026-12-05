import {act,cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {RecordingCatalog} from './RecordingCatalog';
import * as api from './repository';
vi.mock('./repository',()=>({listRecordings:vi.fn(),setRecordingPolicy:vi.fn(),setRecordingTrash:vi.fn()}));
const mocked=vi.mocked(api),id='11111111-1111-4111-8111-111111111111';
const row:api.Recording={id,lecture_id:id,lecture_title:'Recorded lesson',state:'ready',view_enabled:false,download_enabled:false,revision:4,created_at:'2026-12-01T12:00:00Z',expires_at:'2027-04-01T12:00:00Z',retry_attempts:0,retry_after:null,retry_needs_attention:false,expired:false,deleted_at:null,restore_until:null,can_restore:false};
beforeEach(()=>{vi.resetAllMocks();mocked.listRecordings.mockResolvedValue({canManage:true,rows:[row],next:null});});
afterEach(()=>{cleanup();vi.restoreAllMocks();});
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
