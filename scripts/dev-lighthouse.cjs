require('dotenv/config');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const outputRoot = path.join(root, 'artifacts', 'dev-regression', 'lighthouse');
const allTargets = [
  { key: 'leidos', name: 'Leidos DEV', origin: 'https://devv.leidos.com' },
  { key: 'benefits', name: 'Benefits DEV', origin: 'https://benefits-dev.leidos.com' },
  { key: 'qtcm', name: 'QTCM DEV', origin: 'https://dev.qtcm.com' },
];
const requestedTarget = process.argv.includes('--target') ? process.argv[process.argv.indexOf('--target') + 1] : undefined;
const requestedViewport = process.argv.includes('--viewport') ? process.argv[process.argv.indexOf('--viewport') + 1] : undefined;
const targets = requestedTarget ? allTargets.filter((item) => item.key === requestedTarget) : allTargets;
const viewports = {
  mobile: { formFactor: 'mobile', screenEmulation: { mobile: true, width: 360, height: 640, deviceScaleFactor: 2, disabled: false }, throttling: { rttMs: 150, throughputKbps: 1638.4, requestLatencyMs: 562.5, downloadThroughputKbps: 1474.56, uploadThroughputKbps: 675, cpuSlowdownMultiplier: 4 } },
  desktop: { formFactor: 'desktop', screenEmulation: { mobile: false, width: 1350, height: 940, deviceScaleFactor: 1, disabled: false }, throttling: { rttMs: 40, throughputKbps: 10240, requestLatencyMs: 0, downloadThroughputKbps: 0, uploadThroughputKbps: 0, cpuSlowdownMultiplier: 1 } },
};

function esc(value) { return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function metric(audits, id) { const audit = audits[id]; return audit ? { score: audit.score, numericValue: audit.numericValue, displayValue: audit.displayValue } : null; }
function summarize(lhr, target, viewport) {
  const audits = lhr.audits;
  const failedAudits = Object.values(audits).filter((audit) => audit.score !== null && audit.score < 0.9 && !['informative', 'notApplicable', 'manual'].includes(audit.scoreDisplayMode)).map((audit) => ({ id: audit.id, title: audit.title, score: audit.score, displayValue: audit.displayValue || '' })).slice(0, 100);
  return {
    environment: target.name, targetUrl: target.origin, auditedUrl: lhr.finalDisplayedUrl || lhr.finalUrl,
    viewport, executedAt: new Date(lhr.fetchTime || Date.now()).toISOString(),
    scores: Object.fromEntries(['performance', 'accessibility', 'best-practices', 'seo'].map((key) => [key, Math.round((lhr.categories[key]?.score ?? 0) * 100)])),
    metrics: { lcp: metric(audits, 'largest-contentful-paint'), cls: metric(audits, 'cumulative-layout-shift'), totalBlockingTime: metric(audits, 'total-blocking-time'), firstContentfulPaint: metric(audits, 'first-contentful-paint'), speedIndex: metric(audits, 'speed-index') },
    failedAudits,
    note: 'Lighthouse lab measurement from one run; not real-user field data or a statistically reliable performance baseline.',
  };
}

function render(results) {
  const rows = results.map((r) => `<tr><td>${esc(r.environment)}</td><td>${r.viewport}</td><td>${r.scores.performance}</td><td>${r.scores.accessibility}</td><td>${r.scores['best-practices']}</td><td>${r.scores.seo}</td><td>${esc(r.metrics.lcp?.displayValue)}</td><td>${esc(r.metrics.cls?.displayValue)}</td><td>${esc(r.metrics.totalBlockingTime?.displayValue)}</td><td>${r.failedAudits.length}</td></tr>`).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><title>Drupal DEV Lighthouse</title><style>body{font:14px Arial;margin:24px}h1{color:#542878}table{border-collapse:collapse;width:100%}th,td{border:1px solid #ccc;padding:8px}</style></head><body><h1>Drupal DEV Lighthouse Audits</h1><p>One representative homepage per DEV environment, desktop and mobile. These are lab measurements, not field data.</p><table><tr><th>Environment</th><th>Viewport</th><th>Performance</th><th>Accessibility</th><th>Best Practices</th><th>SEO</th><th>LCP</th><th>CLS</th><th>TBT</th><th>Failed audits</th></tr>${rows}</table></body></html>`;
}

(async () => {
  const { default: lighthouse } = await import('lighthouse');
  const { launch } = await import('chrome-launcher');
  fs.mkdirSync(outputRoot, { recursive: true });
  const results = [];
  if (!targets.length) throw new Error('Unknown Lighthouse DEV target.');
  if (requestedViewport && !Object.hasOwn(viewports, requestedViewport)) throw new Error('Unknown Lighthouse viewport.');
  for (const target of targets) {
    const prefix=(target.key+'_development').toUpperCase();
    const basicUsername=process.env[prefix+'_BASIC_AUTH_USERNAME'];
    const basicPassword=process.env[prefix+'_BASIC_AUTH_PASSWORD'];
    if (!basicUsername?.trim() || !basicPassword?.trim()) throw new Error('Scoped HTTP Basic Auth credentials are not configured.');
    for (const [viewport, profile] of Object.entries(viewports).filter(([key]) => !requestedViewport || key === requestedViewport)) {
      console.log(`DEV_LIGHTHOUSE_START ${target.name} ${viewport} ${target.origin}`);
      const chrome = await launch({ chromePath: chromium.executablePath(), chromeFlags: ['--headless=new', '--no-first-run', '--disable-default-apps'], logLevel: 'silent' });
      try {
        const browser = await chromium.connectOverCDP(`http://127.0.0.1:${chrome.port}`);
        const context = browser.contexts()[0];
        const page = await context.newPage();
        const cdp = await context.newCDPSession(page);
        await cdp.send('Fetch.enable', { handleAuthRequests: true, patterns: [{ urlPattern: `${target.origin}/*`, requestStage: 'Request' }] });
        cdp.on('Fetch.requestPaused', (event) => { void cdp.send('Fetch.continueRequest', { requestId: event.requestId }).catch(() => undefined); });
        cdp.on('Fetch.authRequired', (event) => {
          const sameTarget = new URL(event.request.url).origin === target.origin;
          void cdp.send('Fetch.continueWithAuth', { requestId: event.requestId, authChallengeResponse: sameTarget ? { response: 'ProvideCredentials', username: basicUsername, password: basicPassword } : { response: 'CancelAuth' } }).catch(() => undefined);
        });
        const response = await page.goto(target.origin, { waitUntil: 'domcontentloaded', timeout: 45_000 });
        if (!response || response.status() >= 400 || new URL(page.url()).origin !== target.origin) throw new Error(`Could not safely prime authenticated Chromium for ${target.name}.`);
        await cdp.send('Fetch.disable');
        await cdp.detach();
        await page.close();
        const runner = await lighthouse(target.origin, { port: chrome.port, output: 'json', logLevel: 'error', onlyCategories: ['performance', 'accessibility', 'best-practices', 'seo'], disableStorageReset: true }, { extends: 'lighthouse:default', settings: { ...profile, throttlingMethod: 'simulate', disableStorageReset: true, onlyCategories: ['performance', 'accessibility', 'best-practices', 'seo'] } });
        const displayedUrl = runner?.lhr?.finalDisplayedUrl || runner?.lhr?.finalUrl || '';
        if (!runner?.lhr || !displayedUrl.startsWith('https://') || new URL(displayedUrl).origin !== target.origin) throw new Error(`Lighthouse left the approved origin for ${target.name}.`);
        if (['performance', 'accessibility', 'best-practices', 'seo'].some((key) => runner.lhr.categories[key]?.score == null)) throw new Error(`Lighthouse did not produce complete category scores for ${target.name}.`);
        const summary = summarize(runner.lhr, target, viewport);
        results.push(summary);
        const dir = path.join(outputRoot, target.key);
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, `${viewport}.json`), `${JSON.stringify(summary, null, 2)}\n`, 'utf8');
        console.log(`DEV_LIGHTHOUSE_RESULT ${target.name} ${viewport} performance=${summary.scores.performance} accessibility=${summary.scores.accessibility} best-practices=${summary.scores['best-practices']} seo=${summary.scores.seo}`);
        await browser.close();
      } finally { await chrome.kill(); }
    }
  }
  fs.writeFileSync(path.join(outputRoot, 'results.json'), `${JSON.stringify({ schemaVersion: 1, generatedAt: new Date().toISOString(), pageSampling: 'One representative public homepage per environment', results }, null, 2)}\n`, 'utf8');
  fs.writeFileSync(path.join(outputRoot, 'report.html'), render(results), 'utf8');
  console.log(`DEV_LIGHTHOUSE_COMPLETE ${results.length} audits`);
})().catch((error) => { console.error(`DEV_LIGHTHOUSE_FATAL ${error instanceof Error ? error.message : String(error)}`); process.exit(1); });
