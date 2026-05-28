/**
 * Google PageSpeed Insights v5 fetcher with best-effort fallback.
 *
 * On any failure (timeout, 429, 403, quota, malformed response) the
 * function returns `ok: true` with empty scores and `degradedReason` set
 * — never throws to the caller. Hard failures (500/503/400) come back as
 * `ok: false`.
 *
 * Workers-safe.
 */
import { fetchWithTimeout } from './http';

const PSI_FETCH_TIMEOUT_MS = 55_000;
const PSI_RETRY_DELAY_MS = 1_200;
const PSI_MAX_ATTEMPTS = 2;

export type LighthouseCategoryBlock = { score?: number | null };

export type LighthouseAuditEntry = {
  score?: number | null;
  scoreDisplayMode?: string;
  title?: string;
  id?: string;
  displayValue?: string;
};

export type LighthousePayload = {
  categories?: {
    performance?: LighthouseCategoryBlock;
    accessibility?: LighthouseCategoryBlock;
    'best-practices'?: LighthouseCategoryBlock;
    seo?: LighthouseCategoryBlock;
  };
  audits?: Record<string, LighthouseAuditEntry>;
  finalUrl?: string;
};

export const PSI_PARTIAL_REASON =
  'PageSpeed Insights did not return usable lab scores (timeout, rate limit, or incomplete response).';

function emptyLighthouse(finalUrl: string): LighthousePayload {
  return {
    categories: {
      performance: { score: null },
      accessibility: { score: null },
      'best-practices': { score: null },
      seo: { score: null },
    },
    audits: {},
    finalUrl,
  };
}

async function readJsonBody(response: Response): Promise<{ data: unknown; parseOk: boolean }> {
  try {
    return { data: await response.json(), parseOk: true };
  } catch {
    return { data: null, parseOk: false };
  }
}

function buildRunPagespeedUrl(targetUrl: string, apiKey: string | undefined): string {
  let psiUrl = `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=${encodeURIComponent(targetUrl)}&strategy=mobile&category=PERFORMANCE&category=ACCESSIBILITY&category=BEST_PRACTICES&category=SEO`;
  if (apiKey) psiUrl += `&key=${encodeURIComponent(apiKey)}`;
  return psiUrl;
}

async function fetchPageSpeedRunPagespeed(
  targetUrl: string,
  apiKey: string | undefined,
): Promise<Response> {
  const psiUrl = buildRunPagespeedUrl(targetUrl, apiKey);
  let lastError: unknown;

  for (let attempt = 0; attempt < PSI_MAX_ATTEMPTS; attempt++) {
    try {
      const response = await fetchWithTimeout(
        psiUrl,
        { headers: { Accept: 'application/json' } },
        PSI_FETCH_TIMEOUT_MS,
      );
      if (response.status >= 500 && attempt < PSI_MAX_ATTEMPTS - 1) {
        await new Promise((r) => setTimeout(r, PSI_RETRY_DELAY_MS));
      } else {
        return response;
      }
    } catch (err) {
      lastError = err;
      if (attempt < PSI_MAX_ATTEMPTS - 1) {
        await new Promise((r) => setTimeout(r, PSI_RETRY_DELAY_MS));
      }
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error(String(lastError ?? 'PageSpeed request failed'));
}

export type ResolvePsiOutcome = {
  lighthouse: LighthousePayload;
  degradedReason: string | null;
  usedPartialFallback: boolean;
};

export async function resolvePageSpeedLighthouse(
  targetUrl: string,
  apiKey?: string,
): Promise<
  | { ok: true; outcome: ResolvePsiOutcome }
  | { ok: false; status: number; error: string; retryAfter?: string }
> {
  const settled = await Promise.allSettled([fetchPageSpeedRunPagespeed(targetUrl, apiKey)]);

  if (settled[0].status === 'rejected') {
    return {
      ok: true,
      outcome: {
        lighthouse: emptyLighthouse(targetUrl),
        degradedReason: PSI_PARTIAL_REASON,
        usedPartialFallback: true,
      },
    };
  }

  const psiResponse = settled[0].value;

  if (psiResponse.status === 429 || psiResponse.status === 403) {
    return {
      ok: true,
      outcome: {
        lighthouse: emptyLighthouse(targetUrl),
        degradedReason: PSI_PARTIAL_REASON,
        usedPartialFallback: true,
      },
    };
  }

  if (!psiResponse.ok) {
    const hint =
      psiResponse.status >= 500
        ? 'The PageSpeed service had a temporary error. Please try again shortly.'
        : 'PageSpeed Insights could not analyze this URL. Check that it is public and reachable.';
    return {
      ok: false,
      status: psiResponse.status === 400 ? 400 : 502,
      error: hint,
    };
  }

  const { data, parseOk } = await readJsonBody(psiResponse);
  if (!parseOk) {
    return {
      ok: true,
      outcome: {
        lighthouse: emptyLighthouse(targetUrl),
        degradedReason: PSI_PARTIAL_REASON,
        usedPartialFallback: true,
      },
    };
  }

  const psiData = data as { lighthouseResult?: LighthousePayload; error?: { message?: string } };
  const lighthouse = psiData.lighthouseResult;
  if (!lighthouse?.categories) {
    const msg = psiData.error?.message ?? '';
    if (msg.includes('Quota') || msg.includes('quota')) {
      return {
        ok: false,
        status: 503,
        error: 'PageSpeed Insights quota was exceeded. Please try again later.',
        retryAfter: '120',
      };
    }
    return {
      ok: true,
      outcome: {
        lighthouse: emptyLighthouse(targetUrl),
        degradedReason: PSI_PARTIAL_REASON,
        usedPartialFallback: true,
      },
    };
  }

  return {
    ok: true,
    outcome: { lighthouse, degradedReason: null, usedPartialFallback: false },
  };
}
