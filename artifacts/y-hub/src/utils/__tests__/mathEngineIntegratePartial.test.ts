import { afterEach, describe, expect, it, vi } from 'vitest';
import { mathEngine } from '../mathEngine';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('mathEngine.integratePartial variable substitution', () => {
  it('preserves function names containing x (such as exp and max) when integrating w.r.t y', async () => {
    const computeSpy = vi
      .spyOn(mathEngine, 'compute')
      .mockImplementation(async (_op, expr) => expr);

    const result = await mathEngine.integratePartial('exp(y) + x * y', 'y');

    expect(computeSpy).toHaveBeenCalledWith('integrate', 'exp(x) + y * x');
    expect(result).toBe('exp(y) + x * y');
  });

  it('preserves function names containing x when integrating w.r.t z', async () => {
    const computeSpy = vi
      .spyOn(mathEngine, 'compute')
      .mockImplementation(async (_op, expr) => expr);

    const result = await mathEngine.integratePartial('exp(z) + max(x, z)', 'z');

    expect(computeSpy).toHaveBeenCalledWith('integrate', 'exp(x) + max(z, x)');
    expect(result).toBe('exp(z) + max(x, z)');
  });
});
