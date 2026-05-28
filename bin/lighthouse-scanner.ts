#!/usr/bin/env node
/**
 * CLI:
 *   npx @anthony/lighthouse-scanner <url> [--key=<psi-key>]
 *   PSI_API_KEY=... npx @anthony/lighthouse-scanner <url>
 */
import { runLighthouse } from '../src/index.js';

async function main() {
  const args: string[] = process.argv.slice(2);
  const target = args.find((a: string) => !a.startsWith('--'));
  const keyArg = args.find((a: string) => a.startsWith('--key='))?.slice('--key='.length);
  const apiKey = keyArg ?? process.env.PSI_API_KEY;

  if (!target) {
    console.error('usage: lighthouse-scanner <url> [--key=<psi-api-key>]');
    process.exit(64);
  }

  const result = await runLighthouse(target, { apiKey });

  if (!result.ok) {
    console.error(`ERROR ${result.status}: ${result.error}`);
    if (result.retryAfter) console.error(`Retry-After: ${result.retryAfter}s`);
    process.exit(2);
  }

  // TS narrows result.ok === true here.
  const { url, scores, metrics, failedAudits, degradedReason } = result.outcome;
  const pad = (n: number | null) => (n == null ? '—' : String(n).padStart(3));

  console.log(`URL:            ${url}`);
  console.log(`Performance:    ${pad(scores.performance)}`);
  console.log(`Accessibility:  ${pad(scores.accessibility)}`);
  console.log(`Best Practices: ${pad(scores.bestPractices)}`);
  console.log(`SEO:            ${pad(scores.seo)}`);
  console.log();
  console.log('Lab metrics:');
  console.log(`  FCP: ${metrics.fcp ?? '—'}`);
  console.log(`  LCP: ${metrics.lcp ?? '—'}`);
  console.log(`  TBT: ${metrics.tbt ?? '—'}`);
  console.log(`  CLS: ${metrics.cls ?? '—'}`);

  if (failedAudits.length > 0) {
    console.log();
    console.log(`Failed binary audits (${failedAudits.length}):`);
    for (const a of failedAudits.slice(0, 12)) {
      console.log(`  - ${a.title}  [${a.id}]`);
    }
    if (failedAudits.length > 12) {
      console.log(`  …and ${failedAudits.length - 12} more`);
    }
  }

  if (degradedReason) {
    console.log();
    console.log(`NOTE: ${degradedReason}`);
    process.exit(3);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
