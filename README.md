# lighthouse-scanner

Run a Google Lighthouse audit on any URL via the PageSpeed Insights API. Returns scored Performance / SEO / Accessibility / Best Practices.

Workers-safe (no Node-only APIs). Runs in Cloudflare Workers, Deno, Bun, Node 20+, and the browser.

Built by [ANTHONY studios](https://designedbyanthony.com). Hosted version with AI summary + PDF export at **[designedbyanthony.com/lighthouse](https://designedbyanthony.com/lighthouse)** — always free, no credit card.

## Why this exists

The Google PageSpeed Insights API is free and excellent, but the raw JSON it returns is a ~2 MB blob full of nested categories, audit IDs, and display strings. This package extracts what you actually want — four scores 0–100 and the diagnostic audits underneath — with sensible failure modes (rate limit, quota, timeout) and SSRF protection on outbound requests.

We use it internally to power the free audit at [designedbyanthony.com/lighthouse](https://designedbyanthony.com/lighthouse). Open-sourcing the core scanner because it's useful on its own.

## Install

```bash
npm install @anthony/lighthouse-scanner
# or
pnpm add @anthony/lighthouse-scanner
# or
yarn add @anthony/lighthouse-scanner
```

## Library usage

```ts
import { runLighthouse } from '@anthony/lighthouse-scanner';

const result = await runLighthouse('https://example.com', {
  // Optional but recommended for production — free key from
  // https://developers.google.com/speed/docs/insights/v5/get-started
  apiKey: process.env.PSI_API_KEY,
});

if (!result.ok) {
  console.error(result.status, result.error);
  process.exit(1);
}

console.log(result.outcome.scores);
// { performance: 87, accessibility: 100, bestPractices: 100, seo: 100 }

console.log(result.outcome.degradedReason);
// null  (or a string if PSI partial-failed and we returned empty scores)
```

## CLI usage

```bash
# One-off
npx @anthony/lighthouse-scanner https://example.com

# With a PSI key (avoids strict per-IP rate limits)
PSI_API_KEY=AIza... npx @anthony/lighthouse-scanner https://example.com
```

Output:
```
URL:           https://example.com
Performance:   87
Accessibility: 100
Best Practices: 100
SEO:           100
```

## What it does NOT do

- **No AI summary.** The hosted version at designedbyanthony.com/lighthouse runs Anthropic Claude over the raw audits to produce a plain-English "here's what to fix first" — that's the commercial product, not this package.
- **No PDF generation.** Same — that's the hosted product.
- **No headless-browser-driven audit.** This uses Google's hosted PSI service, not a local Chrome instance. If you need a local-Chrome audit (with custom flags, throttling, etc.), use [`lighthouse`](https://www.npmjs.com/package/lighthouse) directly.

## Failure modes (all return without throwing)

| Scenario | Behavior |
|---|---|
| Network timeout | `ok: true` with `degradedReason` set, scores all `null` |
| PSI 403 (key invalid / quota disabled) | `ok: true` with `degradedReason`, scores `null` |
| PSI 429 (rate limited) | `ok: true` with `degradedReason`, scores `null` |
| PSI 500/503 | One automatic retry, then `ok: false` with status `502` |
| PSI quota exceeded | `ok: false` with status `503` + `retryAfter: '120'` |
| Private IP target (SSRF block) | Throws `Error: Blocked private outbound target: …` synchronously |

You can decide whether to surface `degradedReason` to your users or retry yourself.

## License

MIT — Anthony Jones / Designed by Anthony.

If you ship this in a commercial product, no attribution required, but a link back to [designedbyanthony.com](https://designedbyanthony.com) would be appreciated.
