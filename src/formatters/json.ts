import type { AnalysisResult } from '../types.js';

export interface JsonFormatOptions {
  pretty?: boolean;
  includeDiffText?: boolean;
}

export function formatJson(
  result: AnalysisResult,
  options: JsonFormatOptions = {}
): string {
  const { pretty = true, includeDiffText = false } = options;
  const sanitized: AnalysisResult = includeDiffText
    ? result
    : {
        ...result,
        steps: result.steps.map(({ diffText: _drop, ...rest }) => rest),
        phases: result.phases.map((p) => ({
          ...p,
          steps: p.steps.map(({ diffText: _drop, ...rest }) => rest)
        }))
      };

  return JSON.stringify(sanitized, null, pretty ? 2 : 0);
}

/**
 * Outputs a newline-delimited list of paths compatible with `git diff -O <orderfile>`.
 */
export function formatOrderfile(result: AnalysisResult): string {
  return result.steps.map((s) => s.path).join('\n') + (result.steps.length > 0 ? '\n' : '');
}
