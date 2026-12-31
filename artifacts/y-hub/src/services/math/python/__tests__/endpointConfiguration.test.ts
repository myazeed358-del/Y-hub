import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  PHASE_MATH_ENDPOINT,
  configurePhaseMathEndpoint,
  getPhaseMathEndpoint,
} from '../phaseClient';
import {
  PythonMathAdapter,
  configurePythonMathEndpoint,
  getPythonMathEndpoint,
} from '../adapter';
import { CalculusAdapter } from '../CalculusAdapter';

afterEach(() => {
  configurePhaseMathEndpoint(PHASE_MATH_ENDPOINT);
  configurePythonMathEndpoint(PHASE_MATH_ENDPOINT);
  vi.restoreAllMocks();
});

describe('Python math endpoint configuration', () => {
  it('uses configured phase endpoint when adapter constructor omits explicit endpoint', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ phase: '6', operation: 'derive', status: 'solved', result: '2*x' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    configurePhaseMathEndpoint('/api/v1/math/compute');
    expect(getPhaseMathEndpoint()).toBe('/api/v1/math/compute');

    const adapter = new CalculusAdapter();
    await adapter.executePythonCalculus('derive', { type: 'Symbol', name: 'x' }, 'x');

    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/v1/math/compute',
      expect.objectContaining({ method: 'POST' })
    );
  });

  it('preserves explicit constructor endpoint override over global configuration', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          operation_performed: 'simplify',
          computation_time_ms: 1,
          steps: [],
          warnings: [],
          result_ast: { type: 'Symbol', name: 'x' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    configurePythonMathEndpoint('/api/v1/math/compute');
    expect(getPythonMathEndpoint()).toBe('/api/v1/math/compute');

    const adapter = new PythonMathAdapter('https://custom.example.test/math');
    await adapter.compute({
      operation: 'simplify',
      expression: { type: 'Symbol', name: 'x' },
    });

    expect(fetchSpy).toHaveBeenCalledWith(
      'https://custom.example.test/math',
      expect.objectContaining({ method: 'POST' })
    );
  });
});
