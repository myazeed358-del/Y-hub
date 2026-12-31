import type {
  Dispatch,
  SetStateAction,
} from 'react';
import * as math from 'mathjs';
import { evaluateCalculusLimit } from '@/utils/calculusLimitBridge';
import type { getCalculusCopy } from '@/i18n/calculusCopy';

interface Step {
  desc: string;
  math?: string;
  isError?: boolean;
}

interface CalculusSeriesHandlerDependencies {
  expression: string;
  copy: ReturnType<typeof getCalculusCopy>;
  setFinalResult: Dispatch<SetStateAction<string | null>>;
  setSteps: Dispatch<SetStateAction<Step[]>>;
}

function substituteIndexVariable(expr: string, replacement: string): string {
  return expr.replace(/\bn\b/g, replacement);
}

function parseFiniteNumericLatex(valueLatex: string | null): number | null {
  if (!valueLatex) return null;
  const normalized = valueLatex
    .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '(($1)/($2))')
    .replace(/\\left|\\right/g, '')
    .replace(/\\cdot/g, '*')
    .replace(/\\pi/g, 'pi')
    .trim();
  try {
    const evaluated: unknown = math.evaluate(normalized);
    return typeof evaluated === 'number' && Number.isFinite(evaluated) ? evaluated : null;
  } catch {
    return null;
  }
}

export function createSeriesHandler({
  expression,
  copy,
  setFinalResult,
  setSteps,
}: CalculusSeriesHandlerDependencies) {
  return async () => {
    const currentSteps: Step[] = [];
    const trimmed = expression.trim();
    const isArabic = copy.title.includes('التفاضل');

    if (!trimmed) {
      currentSteps.push({ desc: copy.seriesError, isError: true });
      setFinalResult(`\\text{${copy.seriesError}}`);
      setSteps(currentSteps);
      return;
    }

    try {
      currentSteps.push({ desc: copy.seriesAnalysis, math: `a_n = ${trimmed}` });
      currentSteps.push({ desc: copy.nthTermTest });

      const exprOfX = substituteIndexVariable(trimmed, 'x');
      const nthLimit = evaluateCalculusLimit(exprOfX, 'inf', 'both');

      if (
        nthLimit.classification === '+infinity' ||
        nthLimit.classification === '-infinity' ||
        nthLimit.classification === 'does_not_exist'
      ) {
        const limTex = nthLimit.valueLatex ?? '\\text{DNE}';
        currentSteps.push({
          desc: copy.limitAtInfinity,
          math: `\\lim_{n \\to \\infty} a_n = ${limTex} \\neq 0`,
        });
        setFinalResult(
          copy.seriesResult(
            isArabic
              ? '\\text{متباعدة (بحسب اختبار الحد النوني)}'
              : '\\text{Diverges (by the nth-Term Test)}'
          )
        );
        setSteps(currentSteps);
        return;
      }

      if (nthLimit.classification === 'finite') {
        const numericNth = parseFiniteNumericLatex(nthLimit.valueLatex);
        currentSteps.push({
          desc: copy.limitAtInfinity,
          math: `\\lim_{n \\to \\infty} a_n = ${nthLimit.valueLatex ?? '0'}`,
        });

        if (numericNth !== null && Math.abs(numericNth) > 1e-12) {
          setFinalResult(
            copy.seriesResult(
              isArabic
                ? '\\text{متباعدة (نهاية الحد النوني لا تساوي صفراً)}'
                : '\\text{Diverges (nth-term limit is non-zero)}'
            )
          );
          setSteps(currentSteps);
          return;
        }
      } else {
        currentSteps.push({
          desc: copy.limitAtInfinity,
          math: '\\lim_{n \\to \\infty} a_n \\text{ (unproven)}',
        });
      }

      // Ratio Test: L = lim_{n -> inf} |a_{n+1} / a_n|
      // Simplify the signed ratio first (including b^(x+1) -> b * b^x) so the symbolic limit engine
      // can evaluate rational, exponential, and alternating ratios without losing structure under abs().
      const nextTerm = substituteIndexVariable(trimmed, '(x+1)');
      const rawRatio = `(${nextTerm}) / (${exprOfX})`;
      let simplifiedRatio = rawRatio;
      try {
        simplifiedRatio = math.simplify(rawRatio).toString();
      } catch {
        simplifiedRatio = rawRatio;
      }

      const signedRatioLimit = evaluateCalculusLimit(simplifiedRatio, 'inf', 'both');
      const ratioLimit =
        signedRatioLimit.classification === 'finite' ||
        signedRatioLimit.classification === '+infinity' ||
        signedRatioLimit.classification === '-infinity'
          ? signedRatioLimit
          : evaluateCalculusLimit(`abs(${simplifiedRatio})`, 'inf', 'both');

      if (
        ratioLimit.classification === '+infinity' ||
        ratioLimit.classification === '-infinity'
      ) {
        currentSteps.push({
          desc: copy.ratioTest,
          math: `L = \\lim_{n \\to \\infty} \\left| \\frac{a_{n+1}}{a_n} \\right| = +\\infty > 1`,
        });
        setFinalResult(
          copy.seriesResult(
            isArabic
              ? '\\text{متباعدة (بحسب اختبار النسبة } L > 1\\text{)}'
              : '\\text{Diverges (Ratio Test: } L > 1\\text{)}'
          )
        );
      } else if (ratioLimit.classification === 'finite') {
        const rawValue = parseFiniteNumericLatex(ratioLimit.valueLatex);
        const ratioValue = rawValue !== null ? Math.abs(rawValue) : null;
        const displayRatioLatex =
          rawValue !== null && rawValue < 0 && ratioLimit.valueLatex
            ? ratioLimit.valueLatex.replace(/^-/, '')
            : (ratioLimit.valueLatex ?? '?');
        currentSteps.push({
          desc: copy.ratioTest,
          math: `L = \\lim_{n \\to \\infty} \\left| \\frac{a_{n+1}}{a_n} \\right| = ${displayRatioLatex}`,
        });

        if (ratioValue !== null && ratioValue < 1) {
          setFinalResult(
            copy.seriesResult(
              isArabic
                ? `\\text{متقاربة مطلقاً (اختبار النسبة } L = ${displayRatioLatex} < 1\\text{)}`
                : `\\text{Converges absolutely (Ratio Test: } L = ${displayRatioLatex} < 1\\text{)}`
            )
          );
        } else if (ratioValue !== null && ratioValue > 1) {
          setFinalResult(
            copy.seriesResult(
              isArabic
                ? `\\text{متباعدة (اختبار النسبة } L = ${displayRatioLatex} > 1\\text{)}`
                : `\\text{Diverges (Ratio Test: } L = ${displayRatioLatex} > 1\\text{)}`
            )
          );
        } else {
          setFinalResult(
            copy.seriesResult(
              isArabic
                ? '\\text{غير حاسم باختبار النسبة (} L = 1\\text{)؛ يلزم اختبار إضافي}'
                : '\\text{Ratio Test inconclusive (} L = 1\\text{); further test required}'
            )
          );
        }
      } else {
        currentSteps.push({
          desc: copy.ratioTest,
          math: '\\lim_{n \\to \\infty} \\left| \\frac{a_{n+1}}{a_n} \\right|',
        });
        setFinalResult(
          copy.seriesResult(
            isArabic
              ? '\\text{لم يُحسم التقارب آلياً؛ يلزم اختبار إضافي}'
              : '\\text{Inconclusive with automated tests; further analysis required}'
          )
        );
      }
    } catch {
      currentSteps.push({ desc: copy.seriesError, isError: true });
      setFinalResult(`\\text{${copy.seriesError}}`);
    }
    setSteps(currentSteps);
  };
}
