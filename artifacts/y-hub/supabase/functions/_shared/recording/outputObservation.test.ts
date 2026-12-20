import {describe,it,expect,vi} from 'vitest';
import {createRecordingOutputObserver} from './outputObservation';
const id='11111111-1111-1111-1111-111111111111',lecture='22222222-2222-2222-2222-222222222222';
function setup(){
 const snapshot={id,lecture,state:'finished',provider_state:'complete',provider_id:'EG_test',revision:2};
 const output={id:'EG_test',room:'yhub-lecture-'+lecture,state:'complete' as const,objectKey:id+'.mp4',bytes:'9007199254740993',duration:'9223372036854775807'};
 const sample={objectKey:output.objectKey,bytes:output.bytes,etag:'"object-v1"',prefixSha256:'a'.repeat(64)};
 const rpc=vi.fn().mockResolvedValueOnce(snapshot).mockResolvedValue({id,revision:2,observed:true,secret:'discard'});
 const provider={completedOutput:vi.fn().mockResolvedValue(output)},probe=vi.fn().mockResolvedValue(sample);
 return {snapshot,output,sample,rpc,provider,probe,observe:createRecordingOutputObserver(rpc,provider,probe)};
}
describe('recording output observation',()=>{
 it('binds provider and storage evidence to the snapshot revision without losing int64 precision',async()=>{
  const s=setup();expect(await s.observe(id)).toEqual({id,revision:2,observed:true});
  expect(s.provider.completedOutput).toHaveBeenCalledWith(lecture,id,'EG_test');expect(s.probe).toHaveBeenCalledWith(s.output,undefined);
  expect(s.rpc.mock.calls).toEqual([
   ['recording_output_snapshot',{p_id:id},'service'],
   ['record_recording_output_observation',{p_id:id,p_revision:2,p_provider_id:'EG_test',p_object_key:id+'.mp4',p_bytes:s.output.bytes,p_duration_ns:s.output.duration,p_etag:s.sample.etag,p_prefix_sha256:s.sample.prefixSha256},'service'],
  ]);
 });
 it('does nothing for an ineligible job',async()=>{const s=setup();s.rpc.mockReset().mockResolvedValue(null);expect(await s.observe(id)).toBeNull();expect(s.provider.completedOutput).not.toHaveBeenCalled();expect(s.probe).not.toHaveBeenCalled();});
 it.each([{id:lecture},{lecture:'invalid'},{state:'submitted'},{provider_state:'failed'},{provider_id:null},{provider_id:'EG_test\n'},{lecture:lecture+'\n'},{revision:-1},{revision:0.5}])('rejects invalid snapshot %j',async(change)=>{const s=setup();Object.assign(s.snapshot,change);await expect(s.observe(id)).rejects.toThrow();expect(s.provider.completedOutput).not.toHaveBeenCalled();expect(s.rpc).toHaveBeenCalledTimes(1);});
 it.each([{id:'EG_foreign'},{room:'yhub-lecture-'+id},{state:'active'},{objectKey:lecture+'.mp4'},{bytes:'09007199254740993'},{bytes:'23'},{bytes:'24\n'},{duration:'1\n'},{bytes:'9223372036854775808'},{duration:'0'},{duration:9007199254740992}])('rejects conflicting provider output %j before storage',async(change)=>{const s=setup();Object.assign(s.output,change);await expect(s.observe(id)).rejects.toThrow();expect(s.probe).not.toHaveBeenCalled();expect(s.rpc).toHaveBeenCalledTimes(1);});
 it.each([{objectKey:lecture+'.mp4'},{bytes:'9007199254740992'},{etag:'W/"weak"'},{etag:'"v1"\n'},{prefixSha256:'a'.repeat(64)+'\n'},{etag:'"bad\nvalue"'},{prefixSha256:'G'.repeat(64)}])('rejects conflicting storage evidence %j before persistence',async(change)=>{const s=setup();Object.assign(s.sample,change);await expect(s.observe(id)).rejects.toThrow();expect(s.rpc).toHaveBeenCalledTimes(1);});
 it.each(['snapshot','provider','probe','persist'])('propagates %s failure without retry',async(stage)=>{
  const s=setup();if(stage==='snapshot')s.rpc.mockReset().mockRejectedValue(new Error('unavailable'));
  if(stage==='provider')s.provider.completedOutput.mockRejectedValue(new Error('unavailable'));
  if(stage==='probe')s.probe.mockRejectedValue(new Error('unavailable'));
  if(stage==='persist')s.rpc.mockReset().mockResolvedValueOnce(s.snapshot).mockRejectedValue(new Error('stale'));
  await expect(s.observe(id)).rejects.toThrow();expect(s.rpc).toHaveBeenCalledTimes(stage==='persist'?2:1);expect(s.provider.completedOutput.mock.calls.length).toBeLessThanOrEqual(1);
 });
 it.each(['before','snapshot','provider','probe'])('stops after cancellation at %s',async(stage)=>{
  const s=setup(),controller=new AbortController();if(stage==='before')controller.abort();
  if(stage==='snapshot')s.rpc.mockReset().mockImplementation(async()=>{controller.abort();return s.snapshot;});
  if(stage==='provider')s.provider.completedOutput.mockImplementation(async()=>{controller.abort();return s.output;});
  if(stage==='probe')s.probe.mockImplementation(async()=>{controller.abort();return s.sample;});
  await expect(s.observe(id,controller.signal)).rejects.toThrow();expect(s.rpc).toHaveBeenCalledTimes(stage==='before'?0:1);
 });
 it.each(['../foreign',id+'\n'])('rejects malformed job %j before transport',async(bad)=>{const s=setup();await expect(s.observe(bad)).rejects.toThrow();expect(s.rpc).not.toHaveBeenCalled();});
 it.each([{id:lecture,revision:2,observed:true},{id,revision:3,observed:true},{id,revision:2,observed:false},null])('rejects mismatched persistence receipt %j without retry',async(receipt)=>{const s=setup();s.rpc.mockReset().mockResolvedValueOnce(s.snapshot).mockResolvedValue(receipt);await expect(s.observe(id)).rejects.toThrow();expect(s.rpc).toHaveBeenCalledTimes(2);});
});
