import {act,cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
const repo=vi.hoisted(()=>({latest:vi.fn(),start:vi.fn(),stop:vi.fn()}));
vi.mock('./commands',()=>({recordingCommands:repo}));
import {RecordingControls} from './RecordingControls';
const lecture='11111111-1111-4111-8111-111111111111';
const job={id:'22222222-2222-4222-8222-222222222222',lecture,state:'submitted',revision:3,provider_state:'active'};
beforeEach(()=>{vi.resetAllMocks();repo.latest.mockResolvedValue(null);repo.start.mockResolvedValue(job);repo.stop.mockResolvedValue({...job,state:'stop_dispatched'});});afterEach(cleanup);
const button=(name:string)=>screen.getByRole('button',{name}) as HTMLButtonElement;
it('blocks commands until current server state is loaded',async()=>{
 repo.latest.mockImplementation(()=>new Promise(()=>{}));render(<RecordingControls lecture={lecture} ar={false}/>);expect(button('Start recording').disabled).toBe(true);expect(button('Stop recording').disabled).toBe(true);
});
it('starts once and shows accepted request rather than claiming a ready file',async()=>{
 render(<RecordingControls lecture={lecture} ar={false}/>);await waitFor(()=>expect(button('Start recording').disabled).toBe(false));fireEvent.click(button('Start recording'));fireEvent.click(button('Start recording'));
 await screen.findByText('Provider accepted the request; file not ready');expect(repo.start).toHaveBeenCalledOnce();expect(button('Start recording').disabled).toBe(true);
});
it('reuses the request identity after network failure and a refresh with no job',async()=>{
 repo.start.mockRejectedValueOnce(new Error('lost')).mockResolvedValueOnce(job);render(<RecordingControls lecture={lecture} ar={false}/>);await waitFor(()=>expect(button('Start recording').disabled).toBe(false));fireEvent.click(button('Start recording'));await screen.findByRole('alert');expect(button('Start recording').disabled).toBe(true);
 fireEvent.click(button('Refresh recording status'));await waitFor(()=>expect(button('Start recording').disabled).toBe(false));fireEvent.click(button('Start recording'));await screen.findByText('Provider accepted the request; file not ready');expect(repo.start.mock.calls[0][1]).toBe(repo.start.mock.calls[1][1]);
});
it('keeps unresolved outcomes blocked after refresh',async()=>{
 repo.latest.mockResolvedValue({...job,state:'uncertain'});render(<RecordingControls lecture={lecture} ar={true}/>);await screen.findByText('نتيجة الطلب غير مؤكدة؛ انتظر التحقق');expect(button('بدء التسجيل').disabled).toBe(true);expect(button('إيقاف التسجيل').disabled).toBe(true);
});
it('sends the loaded revision for stop and requires refresh after conflict',async()=>{
 repo.latest.mockResolvedValue(job);repo.stop.mockRejectedValue(new Error('conflict'));render(<RecordingControls lecture={lecture} ar={false}/>);await waitFor(()=>expect(button('Stop recording').disabled).toBe(false));fireEvent.click(button('Stop recording'));await screen.findByRole('alert');expect(repo.stop).toHaveBeenCalledWith(job.id,3);expect(button('Stop recording').disabled).toBe(true);
});
it('cancels a queued start and ignores results from a previous lecture',async()=>{
 repo.latest.mockResolvedValue({...job,state:'start_queued'});let resolve!:(v:unknown)=>void;repo.stop.mockImplementation(()=>new Promise(r=>resolve=r));const view=render(<RecordingControls lecture={lecture} ar={false}/>);await screen.findByText('Start queued');fireEvent.click(button('Cancel queued start'));
 repo.latest.mockResolvedValue(null);view.rerender(<RecordingControls lecture="33333333-3333-4333-8333-333333333333" ar={false}/>);await screen.findByText('No previous recording request.');await act(async()=>resolve(job));expect(screen.queryByText('Provider accepted the request; file not ready')).toBeNull();
});
