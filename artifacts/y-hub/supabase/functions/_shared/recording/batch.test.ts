// @vitest-environment node
import {expect,it,vi} from 'vitest';
import {createRecordingReconciliationBatch} from './batch';
const id=(n:number)=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
it('processes a bounded ordered page sequentially and returns its continuation',async()=>{
 let active=0;const reconcile=vi.fn(async()=>{active++;expect(active).toBe(1);await Promise.resolve();active--;});const candidates=vi.fn().mockResolvedValue([1,2,3,4,5].map(id));
 expect(await createRecordingReconciliationBatch(candidates,reconcile)()).toEqual({processed:5,failed:0,next:id(5)});expect(candidates).toHaveBeenCalledWith(null,5);expect(reconcile.mock.calls.flat()).toEqual([1,2,3,4,5].map(id));
});
it('continues after one failed job without retrying it or revealing its error',async()=>{
 const reconcile=vi.fn().mockRejectedValueOnce(new Error('secret')).mockResolvedValueOnce(null);
 expect(await createRecordingReconciliationBatch(async()=>[id(1),id(2)],reconcile)()).toEqual({processed:1,failed:1,next:null});expect(reconcile).toHaveBeenCalledTimes(2);
});
it('finishes an empty pass without provider calls',async()=>{
 const reconcile=vi.fn();expect(await createRecordingReconciliationBatch(async()=>[],reconcile)(id(5))).toEqual({processed:0,failed:0,next:null});expect(reconcile).not.toHaveBeenCalled();
});
it.each([[id(2),id(1)],[id(1),id(1)],[id(0)],['bad'],[1,2,3,4,5,6].map(id)])('rejects malformed or regressing pages before processing any job: %j',async(...values)=>{
 const reconcile=vi.fn();await expect(createRecordingReconciliationBatch(async()=>values,reconcile)(id(0))).rejects.toThrow();expect(reconcile).not.toHaveBeenCalled();
});
it('validates cursor and propagates scan failure before processing',async()=>{
 const candidates=vi.fn().mockRejectedValue(new Error('scan unavailable')),reconcile=vi.fn();const run=createRecordingReconciliationBatch(candidates,reconcile);
 await expect(run('bad')).rejects.toThrow();expect(candidates).not.toHaveBeenCalled();await expect(run()).rejects.toThrow('scan unavailable');expect(reconcile).not.toHaveBeenCalled();
});
