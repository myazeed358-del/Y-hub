import { describe, expect, it } from 'vitest';
import { createSeriesHandler } from '../handlers/createSeriesHandler';
import { getCalculusCopy } from '@/i18n/calculusCopy';

async function runSeries(expression: string, isArabic = false) {
  let finalResult: string | null = null;
  let steps: Array<{ desc: string; math?: string; isError?: boolean }> = [];

  const handler = createSeriesHandler({
    expression,
    copy: getCalculusCopy(isArabic),
    setFinalResult: (value) => {
      finalResult = typeof value === 'function' ? value(finalResult) : value;
    },
    setSteps: (value) => {
      steps = typeof value === 'function' ? value(steps) : value;
    },
  });

  await handler();
  return { finalResult, steps };
}

describe('createSeriesHandler', () => {
  it('detects divergence via the nth-Term Test when lim a_n != 0', async () => {
    const { finalResult, steps } = await runSeries('n / (n + 1)');

    expect(finalResult).toContain('Diverges');
    expect(steps.some((s) => s.math?.includes('\\lim_{n \\to \\infty} a_n'))).toBe(true);
  });

  it('detects divergence via the nth-Term Test when lim a_n = +infinity', async () => {
    const { finalResult } = await runSeries('n^2', true);

    expect(finalResult).toContain('متباعدة');
  });

  it('detects absolute convergence via the Ratio Test when L < 1', async () => {
    const { finalResult } = await runSeries('1 / 2^n');

    expect(finalResult).toContain('Converges absolutely');
  });

  it('honestly reports inconclusive Ratio Test when L = 1 (e.g. 1/n^2)', async () => {
    const { finalResult } = await runSeries('1 / n^2');

    expect(finalResult).toContain('inconclusive');
    expect(finalResult).not.toContain('Diverges');
  });

  it('reports an error cleanly on empty input', async () => {
    const { finalResult, steps } = await runSeries('   ');

    expect(steps[0]?.isError).toBe(true);
    expect(finalResult).toContain('Series analysis failed');
  });
});
