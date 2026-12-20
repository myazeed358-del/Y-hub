import {act,cleanup,fireEvent,render,screen} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {RecordingPlayer} from './RecordingPlayer';
import {loadRecordingPlayback} from './playback';
import {RecordingDownloadError,type RecordingPlayback} from './downloadTransport';
vi.mock('./playback',()=>({loadRecordingPlayback:vi.fn()}));
const id='22222222-2222-4222-8222-222222222222',load=vi.mocked(loadRecordingPlayback),authorize=vi.fn(),close=vi.fn(),create=vi.fn(),revoke=vi.fn();
const blob=new Blob(['verified'],{type:'video/mp4'}),result=()=>({blob,authorize});
const flush=()=>act(async()=>{});
const video=()=>screen.getByLabelText('Recorded video') as HTMLVideoElement;
const paused=(element:HTMLMediaElement,value:boolean)=>Object.defineProperty(element,'paused',{configurable:true,value});
beforeEach(()=>{
 vi.resetAllMocks();load.mockResolvedValue(result());authorize.mockResolvedValue(undefined);let count=0;create.mockImplementation(()=>`blob:fixture-${++count}`);
 vi.stubGlobal('URL',class extends URL {static createObjectURL=create;static revokeObjectURL=revoke;});
 vi.spyOn(document,'hidden','get').mockReturnValue(false);vi.spyOn(navigator,'onLine','get').mockReturnValue(true);
 vi.spyOn(HTMLMediaElement.prototype,'pause').mockImplementation(function(this:HTMLMediaElement){paused(this,true);});
 vi.spyOn(HTMLMediaElement.prototype,'load').mockImplementation(()=>{});
 vi.spyOn(HTMLMediaElement.prototype,'play').mockImplementation(async function(this:HTMLMediaElement){paused(this,false);this.dispatchEvent(new Event('play'));});
});
afterEach(()=>{cleanup();vi.restoreAllMocks();vi.unstubAllGlobals();vi.useRealTimers();});
async function mount(){const view=render(<RecordingPlayer recording={id} ar={false} onClose={close}/>);await flush();return view;}
it('prepares complete media without autoplay and exposes native controls with no download link',async()=>{
 let finish!:(value:RecordingPlayback)=>void;load.mockReturnValue(new Promise(resolve=>{finish=resolve;}));const view=await mount();expect(create).not.toHaveBeenCalled();
 await act(async()=>load.mock.calls[0][2]({received:4,total:8}));expect(screen.getByText('Preparing playback… 50%')).toBeTruthy();await act(async()=>finish(result()));
 expect(video().src).toBe('blob:fixture-1');expect(video().controls).toBe(true);expect(video().getAttribute('controlsList')).toContain('nodownload');expect(screen.queryByRole('link')).toBeNull();expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
 fireEvent.click(screen.getByText('Close player'));expect(close).toHaveBeenCalledTimes(1);view.unmount();expect(revoke).toHaveBeenCalledTimes(1);expect(revoke).toHaveBeenCalledWith('blob:fixture-1');
});
it('pauses a user play request until fresh access succeeds, then resumes exactly once',async()=>{
 let finish!:()=>void;authorize.mockReturnValue(new Promise<void>(resolve=>{finish=resolve;}));await mount();fireEvent.play(video());await flush();expect(authorize).toHaveBeenCalledTimes(1);expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();expect(video().controls).toBe(false);
 await act(async()=>finish());expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(1);expect(authorize).toHaveBeenCalledTimes(1);expect(video().controls).toBe(true);
});
it('checks seeking independently and preserves paused playback',async()=>{
 await mount();fireEvent.seeking(video());await flush();expect(authorize).toHaveBeenCalledTimes(1);expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
 paused(video(),false);fireEvent.seeking(video());await flush();expect(authorize).toHaveBeenCalledTimes(2);expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(1);
});
it('rechecks every ten seconds and destroys the source on revoked authority',async()=>{
 vi.useFakeTimers();await mount();authorize.mockRejectedValue(new Error('private upstream path'));await act(async()=>vi.advanceTimersByTimeAsync(10000));expect(screen.getByRole('alert').textContent).toContain('Playback stopped');expect(video().getAttribute('src')).toBeNull();expect(revoke).toHaveBeenCalledWith('blob:fixture-1');expect(load.mock.calls[0][1].aborted).toBe(true);expect(screen.queryByText('private upstream path')).toBeNull();
 const calls=authorize.mock.calls.length;await act(async()=>vi.advanceTimersByTimeAsync(30000));expect(authorize).toHaveBeenCalledTimes(calls);
});
it('bounds a stalled access check including Auth resolution, then clears all timers',async()=>{
 vi.useFakeTimers();authorize.mockReturnValue(new Promise(()=>{}));await mount();fireEvent.play(video());await flush();await act(async()=>vi.advanceTimersByTimeAsync(15000));expect(screen.getByRole('alert')).toBeTruthy();expect(revoke).toHaveBeenCalledWith('blob:fixture-1');expect(vi.getTimerCount()).toBe(0);
});
it('prevents a late authorization from restarting a closed player',async()=>{
 vi.useFakeTimers();let finish!:()=>void;authorize.mockReturnValue(new Promise<void>(resolve=>{finish=resolve;}));const view=await mount();fireEvent.play(video());await flush();view.unmount();await act(async()=>finish());expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();expect(vi.getTimerCount()).toBe(0);const calls=authorize.mock.calls.length;fireEvent.focus(window);expect(authorize).toHaveBeenCalledTimes(calls);
});
it('pauses on hiding, suppresses late autoplay and rechecks on return without autoplay',async()=>{
 let finish!:()=>void;authorize.mockReturnValueOnce(new Promise<void>(resolve=>{finish=resolve;}));await mount();fireEvent.play(video());await flush();vi.spyOn(document,'hidden','get').mockReturnValue(true);fireEvent(document,new Event('visibilitychange'));await act(async()=>finish());expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
 vi.spyOn(document,'hidden','get').mockReturnValue(false);fireEvent(document,new Event('visibilitychange'));await flush();expect(authorize).toHaveBeenCalledTimes(2);expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
});
it.each(['offline','pagehide'])('disposes media immediately on %s',async event=>{
 await mount();fireEvent(window,new Event(event));expect(screen.getByRole('alert')).toBeTruthy();expect(video().getAttribute('src')).toBeNull();expect(revoke).toHaveBeenCalledTimes(1);fireEvent.play(video());await flush();expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
});
it('fails safely when the browser cannot decode media',async()=>{
 await mount();fireEvent.error(video());expect(screen.getByRole('alert').textContent).toContain('media could not be confirmed');expect(video().getAttribute('src')).toBeNull();
});
it.each([new RecordingDownloadError('too_large'),new Error('private path')])('reports preparation errors without exposing service details',async error=>{
 load.mockRejectedValue(error);await mount();expect(screen.getByRole('alert').textContent).toContain(error instanceof RecordingDownloadError?'128 MiB':'Playback stopped');expect(create).not.toHaveBeenCalled();expect(screen.queryByText('private path')).toBeNull();
});
it('ignores late preparation results after unmount',async()=>{
 let finish!:(value:RecordingPlayback)=>void;load.mockReturnValue(new Promise(resolve=>{finish=resolve;}));const view=await mount();view.unmount();await act(async()=>finish(result()));expect(create).not.toHaveBeenCalled();expect(load.mock.calls[0][1].aborted).toBe(true);
});
it('does not let an old recording check resume the replacement recording',async()=>{
 let finish!:()=>void;authorize.mockReturnValueOnce(new Promise<void>(resolve=>{finish=resolve;}));const view=await mount();fireEvent.play(video());await flush();view.rerender(<RecordingPlayer recording="33333333-3333-4333-8333-333333333333" ar={false} onClose={close}/>);await flush();expect(video().src).toBe('blob:fixture-2');await act(async()=>finish());expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();expect(revoke).toHaveBeenCalledWith('blob:fixture-1');
});
it('bounds initial preparation even if the session promise never resolves',async()=>{
 vi.useFakeTimers();load.mockReturnValue(new Promise(()=>{}));await mount();await act(async()=>vi.advanceTimersByTimeAsync(15*60*1000));expect(screen.getByRole('alert')).toBeTruthy();expect(load.mock.calls[0][1].aborted).toBe(true);expect(vi.getTimerCount()).toBe(0);
});
it('shares overlapping focus/periodic authorization without changing paused playback',async()=>{
 vi.useFakeTimers();let finish!:()=>void;authorize.mockReturnValueOnce(new Promise<void>(resolve=>{finish=resolve;}));await mount();fireEvent.focus(window);fireEvent.focus(window);await act(async()=>vi.advanceTimersByTimeAsync(10000));expect(authorize).toHaveBeenCalledTimes(1);await act(async()=>finish());expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
});
it('keeps a browser autoplay rejection recoverable without inventing a permission failure',async()=>{
 vi.mocked(HTMLMediaElement.prototype.play).mockRejectedValue(new DOMException('Blocked','NotAllowedError'));await mount();fireEvent.play(video());await flush();expect(screen.getByText('Press play in the player to continue.')).toBeTruthy();expect(screen.queryByRole('alert')).toBeNull();expect(video().src).toBe('blob:fixture-1');
});
it('does not start loading when already offline',async()=>{
 vi.spyOn(navigator,'onLine','get').mockReturnValue(false);await mount();expect(load).not.toHaveBeenCalled();expect(screen.getByRole('alert')).toBeTruthy();
});
