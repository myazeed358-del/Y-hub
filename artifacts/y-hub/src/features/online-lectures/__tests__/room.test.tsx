import {act,cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
const mock=vi.hoisted(()=>({join:vi.fn(),end:vi.fn(),remove:vi.fn(),connect:vi.fn(),disconnect:vi.fn(),microphone:vi.fn(),camera:vi.fn(),screen:vi.fn(),send:vi.fn(),audio:vi.fn()}));
vi.mock('../repository',()=>({lectureAccess:mock}));
vi.mock('../provider',()=>({livekitProvider:mock}));
vi.mock('../recordings/RecordingControls',()=>({RecordingControls:()=> <div>Recording manager tools</div>}));
import {LectureRoom} from '../LectureRoom';
afterEach(()=>{cleanup();vi.unstubAllEnvs();});
beforeEach(()=>{vi.resetAllMocks();mock.join.mockResolvedValue({url:'wss://media.test',token:'server-token',moderator:false});mock.connect.mockResolvedValue({...mock,participants:()=>[{id:'student',name:'Student',local:false,moderator:false,tracks:[]}]});});
it('does not connect or request camera/mic when server admission is denied',async()=>{
 mock.join.mockRejectedValue(new Error('denied'));render(<LectureRoom lecture="l" ar={false} onLeave={()=>{}}/>);
 expect(await screen.findByRole('alert')).toBeTruthy();expect(mock.connect).not.toHaveBeenCalled();expect(mock.camera).not.toHaveBeenCalled();
});
it('connects with server-issued token and enables devices only on explicit clicks',async()=>{
 render(<LectureRoom lecture="l" ar={false} onLeave={()=>{}}/>);await screen.findByText('Student');expect(mock.microphone).not.toHaveBeenCalled();expect(mock.camera).not.toHaveBeenCalled();
 expect(mock.connect.mock.calls[0].slice(0,2)).toEqual(['wss://media.test','server-token']);fireEvent.click(screen.getByText('Enable microphone'));await waitFor(()=>expect(mock.microphone).toHaveBeenCalledWith(true));
 expect(screen.queryByText('Remove participant')).toBeNull();
});
it('disconnects a connection that resolves after leaving the room',async()=>{
 let resolve!:(c:unknown)=>void;mock.connect.mockReturnValue(new Promise(r=>resolve=r));const view=render(<LectureRoom lecture="l" ar={false} onLeave={()=>{}}/>);
 await waitFor(()=>expect(mock.connect).toHaveBeenCalled());view.unmount();await act(async()=>resolve({...mock,participants:()=>[]}));expect(mock.disconnect).toHaveBeenCalledOnce();
});
it('keeps an unsent chat message when the media transport fails',async()=>{
 mock.send.mockRejectedValue(new Error('offline'));render(<LectureRoom lecture="l" ar={false} onLeave={()=>{}}/>);await screen.findByText('Student');
 fireEvent.change(screen.getByRole('textbox'),{target:{value:'retain my message'}});fireEvent.click(screen.getByText('Send'));await screen.findByRole('alert');expect((screen.getByRole('textbox') as HTMLInputElement).value).toBe('retain my message');
});
it('renders remote chat as text and restricts removal UI to server-confirmed moderators',async()=>{
 mock.join.mockResolvedValue({url:'wss://media.test',token:'server-token',moderator:true});mock.connect.mockResolvedValue({...mock,participants:()=>[{id:'host',name:'Host',local:true,moderator:true,tracks:[]},{id:'student',name:'Student',local:false,moderator:false,tracks:[]}]});render(<LectureRoom lecture="l" ar={false} onLeave={()=>{}}/>);await screen.findByText('Student');
 act(()=>mock.connect.mock.calls[0][3]({id:'chat',sender:'User',message:'<img src=x onerror=attack()>'}));expect(screen.getByText('<img src=x onerror=attack()>')).toBeTruthy();expect(screen.queryByRole('img')).toBeNull();expect(screen.getByText('Remove participant')).toBeTruthy();
});
it('offers a manual retry after denied admission without enabling devices',async()=>{
 mock.join.mockRejectedValueOnce(new Error('offline'));render(<LectureRoom lecture="l" ar={false} onLeave={()=>{}}/>);
 fireEvent.click(await screen.findByRole('button',{name:'Retry connection'}));await screen.findByText('Student');
 expect(mock.join).toHaveBeenCalledTimes(2);expect(mock.camera).not.toHaveBeenCalled();expect(mock.microphone).not.toHaveBeenCalled();expect(screen.queryByText('Retry connection')).toBeNull();
});
it('clears media and moderator controls while reconnecting, keeping the unsent message',async()=>{
 mock.join.mockResolvedValue({url:'wss://media.test',token:'server-token',moderator:true});mock.connect.mockResolvedValue({...mock,participants:()=>[{id:'host',name:'Host',local:true,moderator:true,tracks:[]},{id:'student',name:'Student',local:false,moderator:false,tracks:[]}]});
 const view=render(<LectureRoom lecture="l" ar={true} onLeave={()=>{}}/>);await screen.findByText('Student');
 fireEvent.change(screen.getByRole('textbox'),{target:{value:'رسالة غير مرسلة'}});
 await act(async()=>mock.connect.mock.calls[0][4]());
 expect(screen.getByRole('status').textContent).toContain('التحقق من صلاحية الدخول');expect(screen.queryByText('Student')).toBeNull();
 expect(screen.queryByText('إزالة المشارك')).toBeNull();expect((screen.getByRole('button',{name:'تشغيل الميكروفون'}) as HTMLButtonElement).disabled).toBe(true);
 expect((screen.getByRole('textbox') as HTMLInputElement).value).toBe('رسالة غير مرسلة');view.unmount();
});
it('ignores a late microphone operation from the disconnected room',async()=>{
 let finish!:()=>void;mock.microphone.mockReturnValue(new Promise<void>(r=>finish=r));
 const view=render(<LectureRoom lecture="l" ar={false} onLeave={()=>{}}/>);await screen.findByText('Student');
 fireEvent.click(screen.getByText('Enable microphone'));await act(async()=>mock.connect.mock.calls[0][4]());await act(async()=>finish());
 expect(screen.queryByText('Mute microphone')).toBeNull();expect(screen.getByText('Enable microphone')).toBeTruthy();view.unmount();
});
it('keeps newer chat text when an earlier send succeeds, even after editing back to the same text',async()=>{
 let finish!:()=>void;mock.send.mockReturnValue(new Promise<void>(r=>finish=r));
 render(<LectureRoom lecture="l" ar={false} onLeave={()=>{}}/>);await screen.findByText('Student');
 fireEvent.change(screen.getByRole('textbox'),{target:{value:'same'}});fireEvent.click(screen.getByText('Send'));
 fireEvent.change(screen.getByRole('textbox'),{target:{value:'new'}});fireEvent.change(screen.getByRole('textbox'),{target:{value:'same'}});
 await act(async()=>finish());expect((screen.getByRole('textbox') as HTMLInputElement).value).toBe('same');
});
it('clears only the unchanged message after a successful send',async()=>{
 mock.send.mockResolvedValue(undefined);render(<LectureRoom lecture="l" ar={false} onLeave={()=>{}}/>);await screen.findByText('Student');
 fireEvent.change(screen.getByRole('textbox'),{target:{value:'sent'}});fireEvent.click(screen.getByText('Send'));
 await waitFor(()=>expect((screen.getByRole('textbox') as HTMLInputElement).value).toBe(''));
});
it('releases old pending actions on room change and ignores their late failure',async()=>{
 let reject!:(error:Error)=>void;mock.microphone.mockReturnValue(new Promise<void>((_r,j)=>reject=j));
 const view=render(<LectureRoom lecture="old" ar={false} onLeave={()=>{}}/>);await screen.findByText('Student');fireEvent.click(screen.getByText('Enable microphone'));
 view.rerender(<LectureRoom lecture="new" ar={false} onLeave={()=>{}}/>);await screen.findByText('Student');
 expect((screen.getByRole('button',{name:'Enable camera'}) as HTMLButtonElement).disabled).toBe(false);
 await act(async()=>reject(new Error('old failure')));expect(screen.queryByRole('alert')).toBeNull();
});
it('does not release a new pending action when an old action settles',async()=>{
 let oldDone!:()=>void,newDone!:()=>void;mock.microphone.mockReturnValue(new Promise<void>(r=>oldDone=r));mock.camera.mockReturnValue(new Promise<void>(r=>newDone=r));
 const view=render(<LectureRoom lecture="old" ar={false} onLeave={()=>{}}/>);await screen.findByText('Student');fireEvent.click(screen.getByText('Enable microphone'));
 view.rerender(<LectureRoom lecture="new" ar={false} onLeave={()=>{}}/>);await screen.findByText('Student');fireEvent.click(screen.getByText('Enable camera'));
 await act(async()=>oldDone());expect((screen.getByRole('button',{name:'Enable microphone'}) as HTMLButtonElement).disabled).toBe(true);
 await act(async()=>newDone());expect(screen.getByText('Stop camera')).toBeTruthy();
});
it('does not erase a draft on late acknowledgment from the previous room',async()=>{
 let finish!:()=>void;mock.send.mockReturnValue(new Promise<void>(r=>finish=r));
 const view=render(<LectureRoom lecture="old" ar={false} onLeave={()=>{}}/>);await screen.findByText('Student');
 fireEvent.change(screen.getByRole('textbox'),{target:{value:'retain'}});fireEvent.click(screen.getByText('Send'));
 view.rerender(<LectureRoom lecture="new" ar={false} onLeave={()=>{}}/>);await screen.findByText('Student');await act(async()=>finish());
 expect((screen.getByRole('textbox') as HTMLInputElement).value).toBe('retain');
});
it('grants and withdraws live moderation from local server metadata without reconnecting',async()=>{
 let moderator=false;
 mock.connect.mockResolvedValue({...mock,participants:()=>[{id:'local',name:'Local host',local:true,moderator,tracks:[]},{id:'student',name:'Student',local:false,moderator:false,tracks:[]}]});
 render(<LectureRoom lecture="l" ar={false} onLeave={()=>{}}/>);await screen.findByText('Student');
 expect(screen.queryByText('Remove participant')).toBeNull();
 moderator=true;act(()=>mock.connect.mock.calls[0][2]());expect(screen.getByText('Remove participant')).toBeTruthy();
 moderator=false;act(()=>mock.connect.mock.calls[0][2]());expect(screen.queryByText('Remove participant')).toBeNull();
 expect(mock.connect).toHaveBeenCalledOnce();expect(mock.disconnect).not.toHaveBeenCalled();expect(mock.camera).not.toHaveBeenCalled();
});
it('ends only after explicit confirmation and leaves after server success',async()=>{
 mock.connect.mockResolvedValue({...mock,participants:()=>[{id:'host',name:'Host',local:true,moderator:true,tracks:[]}]});
 const confirm=vi.spyOn(window,'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true),leave=vi.fn();
 render(<LectureRoom lecture="l" ar={false} onLeave={leave}/>);const button=await screen.findByText('End lecture for everyone');
 fireEvent.click(button);expect(mock.end).not.toHaveBeenCalled();fireEvent.click(button);await waitFor(()=>expect(leave).toHaveBeenCalledOnce());expect(mock.end).toHaveBeenCalledWith('l');confirm.mockRestore();
});
it('keeps the room view and warns when physical closure may still be pending',async()=>{
 mock.connect.mockResolvedValue({...mock,participants:()=>[{id:'host',name:'Host',local:true,moderator:true,tracks:[]}]});mock.end.mockRejectedValue(new Error('pending'));
 const confirm=vi.spyOn(window,'confirm').mockReturnValue(true),leave=vi.fn();render(<LectureRoom lecture="l" ar={false} onLeave={leave}/>);
 fireEvent.click(await screen.findByText('End lecture for everyone'));expect((await screen.findByRole('alert')).textContent).toContain('room disconnection');expect(leave).not.toHaveBeenCalled();confirm.mockRestore();
});
it('ignores an old end acknowledgement after navigating to another lecture',async()=>{
 let done!:()=>void;mock.end.mockReturnValue(new Promise<void>(resolve=>{done=resolve;}));
 mock.connect.mockResolvedValue({...mock,participants:()=>[{id:'host',name:'Host',local:true,moderator:true,tracks:[]}]});
 const confirm=vi.spyOn(window,'confirm').mockReturnValue(true),leave=vi.fn();const view=render(<LectureRoom lecture="old" ar={false} onLeave={leave}/>);
 fireEvent.click(await screen.findByText('End lecture for everyone'));view.rerender(<LectureRoom lecture="new" ar={false} onLeave={leave}/>);
 await waitFor(()=>expect(mock.connect).toHaveBeenCalledTimes(2));await act(async()=>done());expect(leave).not.toHaveBeenCalled();confirm.mockRestore();
});
it('accepts a successful end acknowledgement even when provider deletion disconnects first',async()=>{
 let done!:()=>void;mock.end.mockReturnValue(new Promise<void>(resolve=>{done=resolve;}));
 mock.connect.mockResolvedValue({...mock,participants:()=>[{id:'host',name:'Host',local:true,moderator:true,tracks:[]}]});
 const confirm=vi.spyOn(window,'confirm').mockReturnValue(true),leave=vi.fn();render(<LectureRoom lecture="same" ar={false} onLeave={leave}/>);
 fireEvent.click(await screen.findByText('End lecture for everyone'));await act(async()=>mock.connect.mock.calls[0][4]());await act(async()=>done());expect(leave).toHaveBeenCalledOnce();confirm.mockRestore();
});

it.each([true,false])('shows recording notice for all participants and resets it on disconnect (Arabic=%s)',async ar=>{
 let recording=true;mock.connect.mockResolvedValue({...mock,recording:()=>recording,participants:()=>[{id:'student',name:'Student',local:true,moderator:false,tracks:[]}]});
 const view=render(<LectureRoom lecture="l" ar={ar} onLeave={()=>{}}/>);await screen.findByText(ar?'يجري تسجيل هذه المحاضرة. قد يُحفظ الصوت والفيديو ومشاركة الشاشة.':'This lecture is being recorded. Audio, video and screen sharing may be saved.');
 recording=false;act(()=>mock.connect.mock.calls[0][2]());expect(screen.getByText(ar?'المزود لا يبلّغ عن تسجيل جارٍ.':'The provider reports no active recording.')).toBeTruthy();
 await act(async()=>mock.connect.mock.calls[0][4]());recording=true;act(()=>mock.connect.mock.calls[0][2]());expect(screen.getByText(ar?'تعذّر تأكيد حالة التسجيل حاليًا.':'Recording status is currently unconfirmed.')).toBeTruthy();view.unmount();
});

it('shows opt-in recording tools only while the current participant is a connected moderator',async()=>{
 vi.stubEnv('VITE_RECORDING_COMMANDS_ENABLED','true');let moderator=true;
 mock.connect.mockResolvedValue({...mock,participants:()=>[{id:'host',name:'Host',local:true,moderator,tracks:[]}]});
 render(<LectureRoom lecture="l" ar={false} onLeave={()=>{}}/>);await screen.findByText('Recording manager tools');
 moderator=false;act(()=>mock.connect.mock.calls[0][2]());expect(screen.queryByText('Recording manager tools')).toBeNull();
 moderator=true;act(()=>mock.connect.mock.calls[0][2]());expect(screen.getByText('Recording manager tools')).toBeTruthy();
 await act(async()=>mock.connect.mock.calls[0][4]());expect(screen.queryByText('Recording manager tools')).toBeNull();
});
