/**
 * Extract the scored summary from a raw Lighthouse payload.
 */
import type { LighthouseAuditEntry, LighthousePayload } from './psi';

export type LighthouseScores = {
  performance: number | null;
  accessibility: number | null;
  bestPractices: number | null;
  seo: number | null;
};

export type LighthouseSummary = {
  url: string;
  scores: LighthouseScores;
  metrics: {
    fcp: string | null;
    lcp: string | null;
    tbt: string | null;
    cls: string | null;
  };
  failedAudits: Array<{ id: string; title: string }>;
};

function pct(score: number | null | undefined): number | null {
  if (typeof score !== 'number') return null;
  return Math.round(score * 100);
}

export function summarizeLighthouse(
  payload: LighthousePayload,
  fallbackUrl: string,
): LighthouseSummary {
  const cats = payload.categories ?? {};
  const audits = payload.audits ?? {};

  const metric = (id: string): string | null => {
    const a: LighthouseAuditEntry | undefined = audits[id];
    return a?.displayValue ?? null;
  };

  const failedAudits: Array<{ id: string; title: string }> = [];
  for (const [id, audit] of Object.entries(audits)) {
    if (audit.scoreDisplayMode === 'binary' && audit.score === 0 && audit.title) {
      failedAudits.push({ id, title: audit.title });
    }
  }

  return {
    url: payload.finalUrl ?? fallbackUrl,
    scores: {
      performance: pct(cats.performance?.score),
      accessibility: pct(cats.accessibility?.score),
      bestPractices: pct(cats['best-practices']?.score),
      seo: pct(cats.seo?.score),
    },
    metrics: {
      fcp: metric('first-contentful-paint'),
      lcp: metric('largest-contentful-paint'),
      tbt: metric('total-blocking-time'),
      cls: metric('cumulative-layout-shift'),
    },
    failedAudits,
  };
}
