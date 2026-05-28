/**
 * @anthony/lighthouse-scanner — public API.
 *
 * One function: runLighthouse(url, opts) → result.
 * See README for the failure-mode matrix.
 */
import { resolvePageSpeedLighthouse } from './psi';
import { type LighthouseSummary, summarizeLighthouse } from './transform';

export type RunLighthouseOptions = {
  /**
   * PageSpeed Insights v5 API key. Free at
   * https://developers.google.com/speed/docs/insights/v5/get-started
   * Optional — without it, you're subject to strict per-IP rate limits.
   */
  apiKey?: string;
};

export type RunLighthouseSuccess = {
  ok: true;
  outcome: LighthouseSummary & {
    degradedReason: string | null;
  };
};

export type RunLighthouseFailure = {
  ok: false;
  status: number;
  error: string;
  retryAfter?: string;
};

export type RunLighthouseResult = RunLighthouseSuccess | RunLighthouseFailure;

export async function runLighthouse(
  url: string,
  opts: RunLighthouseOptions = {},
): Promise<RunLighthouseResult> {
  const result = await resolvePageSpeedLighthouse(url, opts.apiKey);
  if (!result.ok) return result;
  const summary = summarizeLighthouse(result.outcome.lighthouse, url);
  return {
    ok: true,
    outcome: {
      ...summary,
      degradedReason: result.outcome.degradedReason,
    },
  };
}

export type {
  LighthouseAuditEntry,
  LighthouseCategoryBlock,
  LighthousePayload,
} from './psi';
export type { LighthouseScores, LighthouseSummary } from './transform';
