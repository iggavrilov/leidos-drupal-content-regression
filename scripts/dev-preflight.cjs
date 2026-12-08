require('dotenv/config');
const dns = require('node:dns').promises;
const fs = require('node:fs');
const https = require('node:https');
const path = require('node:path');
const tls = require('node:tls');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const outputDir = path.join(root, 'artifacts', 'dev-regression', 'preflight');
const targets = [
  { key: 'leidos', name: 'Leidos DEV', origin: 'https://devv.leidos.com' },
  { key: 'benefits', name: 'Benefits DEV', origin: 'https://benefits-dev.leidos.com' },
  { key: 'qtcm', name: 'QTCM DEV', origin: 'https://dev.qtcm.com' },
];

function escapeHtml(value) { return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function errorMessage(error) { return error instanceof Error ? error.message.replace(/https?:\/\/[^\s/@]+:[^\s/@]+@/g, 'https://[REDACTED]@') : String(error); }
function status(pass) { return pass ? 'PASS' : 'FAIL'; }

async function inspectTls(origin) {
  const url = new URL(origin);
  const addresses = await dns.lookup(url.hostname, { all: true });
  const certificate = await new Promise((resolve, reject) => {
    const socket = tls.connect({ host: url.hostname, port: 443, servername: url.hostname, rejectUnauthorized: true, timeout: 15_000 }, () => {
      const peer = socket.getPeerCertificate();
      resolve({ authorized: socket.authorized, validTo: peer.valid_to || null });
      socket.end();
    });
    socket.once('timeout', () => socket.destroy(new Error('TLS connection timed out.')));
    socket.once('error', reject);
  });
  return { dns: addresses.length > 0 ? 'PASS' : 'FAIL', addressCount: addresses.length, tls: certificate.authorized ? 'PASS' : 'FAIL', certificateValidTo: certificate.validTo };
}

function request(origin, authorization, pathname = '/', redirects = []) {
  return new Promise((resolve, reject) => {
    const url = new URL(pathname, origin);
    const req = https.request(url, { method: 'GET', headers: { Authorization: authorization, 'User-Agent': 'Drupal-QA-DEV-Preflight/1.0' }, timeout: 20_000, rejectUnauthorized: true }, (res) => {
      const location = res.headers.location;
      res.resume();
      const hop = { status: res.statusCode ?? 0, url: `${url.origin}${url.pathname}` };
      const chain = [...redirects, hop];
      if (location && [301, 302, 303, 307, 308].includes(res.statusCode ?? 0) && chain.length < 6) {
        const next = new URL(location, url);
        if (next.origin !== origin) return reject(new Error(`Unexpected cross-origin redirect to ${next.origin}.`));
        return resolve(request(origin, authorization, `${next.pathname}${next.search}`, chain));
      }
      resolve({ status: res.statusCode ?? 0, finalUrl: `${url.origin}${url.pathname}`, redirectChain: chain });
    });
    req.once('timeout', () => req.destroy(new Error('HTTPS request timed out.')));
    req.once('error', reject);
    req.end();
  });
}

function readiness() {
  const checks = {
    node: /^v(?:2[0-4])\./.test(process.version),
    npm: spawnSync('npm', ['--version'], { shell: true, encoding: 'utf8' }).status === 0,
    playwright: fs.existsSync(path.join(root, 'node_modules', '@playwright', 'test')),
    chromium: false,
    lighthouse: false,
    dependencies: fs.existsSync(path.join(root, 'node_modules')),
    outputDirectory: true,
  };
  try { checks.chromium = fs.existsSync(require('playwright').chromium.executablePath()); } catch {}
  try { require.resolve('lighthouse'); checks.lighthouse = true; } catch {}
  fs.mkdirSync(outputDir, { recursive: true });
  return { status: status(Object.values(checks).every(Boolean)), checks };
}

function readSmoke(key) {
  const file = path.join(root, 'artifacts', 'qa', `${key}-development`, 'smoke', 'summary.json');
  if (!fs.existsSync(file)) return null;
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function render(report) {
  const rows = report.environments.map((item) => `<tr><td>${escapeHtml(item.name)}</td><td>${escapeHtml(item.targetUrl)}</td><td>${item.connectivity.status}</td><td>${item.tls.status}</td><td>${item.basicAuth}</td><td>${item.drupalLogin}</td><td>${item.adminContent}</td><td>${item.automationReadiness}</td><td>${item.overall}</td><td>${escapeHtml(item.failureReason || '')}</td></tr>`).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><title>Drupal DEV Preflight</title><style>body{font:14px Arial;margin:24px;color:#222}h1{color:#542878}table{border-collapse:collapse;width:100%}th,td{border:1px solid #ccc;padding:8px;text-align:left;vertical-align:top}.PASS{color:#08783e;font-weight:bold}.FAIL,.BLOCKED{color:#b42318;font-weight:bold}</style></head><body><h1>Drupal DEV Preflight</h1><p>Executed ${escapeHtml(report.executedAt)} · Overall <strong class="${report.overall}">${report.overall}</strong></p><table><thead><tr><th>Environment</th><th>Target</th><th>Connectivity</th><th>TLS</th><th>Basic Auth</th><th>Drupal login</th><th>/admin/content</th><th>Readiness</th><th>Overall</th><th>Failure</th></tr></thead><tbody>${rows}</tbody></table><p>No credentials, cookies, tokens, or authorization headers are stored in this report.</p></body></html>`;
}

(async () => {
  const started = Date.now();
  const ready = readiness();
  const environments = [];
  console.log(`DEV_PREFLIGHT_START ${new Date().toISOString()} targets=${targets.length}`);
  for (const target of targets) {
    const prefix=(target.key+'_development').toUpperCase();
    const credentialsPresent=['DRUPAL_USERNAME','DRUPAL_PASSWORD','BASIC_AUTH_USERNAME','BASIC_AUTH_PASSWORD'].every(name=>!!process.env[prefix+'_'+name]?.trim());
    const authorization=credentialsPresent?'Basic '+Buffer.from(process.env[prefix+'_BASIC_AUTH_USERNAME']+':'+process.env[prefix+'_BASIC_AUTH_PASSWORD']).toString('base64'):'';
    console.log(`DEV_PREFLIGHT_TARGET ${target.name} ${target.origin}`);
    const item = { name: target.name, target: target.key, targetUrl: target.origin, credentialProfile: prefix, connectivity: { status: 'FAIL' }, tls: { status: 'FAIL' }, basicAuth: 'NOT VERIFIED', drupalLogin: 'NOT VERIFIED', adminContent: 'NOT VERIFIED', automationReadiness: ready.status, overall: 'BLOCKED', failureReason: '' };
    try {
      if (!credentialsPresent) throw new Error('Required environment-scoped credential variables are not populated.');
      const transport = await inspectTls(target.origin);
      item.tls = { status: transport.tls, certificateValidTo: transport.certificateValidTo };
      const response = await request(target.origin, authorization, '/user/login');
      const finalOrigin = new URL(response.finalUrl).origin;
      item.connectivity = { status: status(response.status > 0 && response.status < 400 && finalOrigin === target.origin), dns: transport.dns, httpStatus: response.status, finalUrl: response.finalUrl, redirectChain: response.redirectChain };
      if (item.connectivity.status !== 'PASS' || item.tls.status !== 'PASS') throw new Error('Connectivity, TLS, or exact-origin validation failed.');
      console.log(`DEV_PREFLIGHT_SMOKE ${target.name}`);
      const run = spawnSync(process.execPath, [path.join(root, 'scripts', 'read-only-smoke.cjs'), target.key, 'development'], { cwd: root, env: { ...process.env, DRUPAL_TARGET: target.key, DRUPAL_TIER: 'development', DRUPAL_ENVIRONMENT: 'develop', DRUPAL_ALLOW_PUBLISH: 'false' }, stdio: 'inherit' });
      const smoke = readSmoke(target.key);
      item.basicAuth = smoke?.checks?.httpBasicAuthentication?.status ?? 'NOT VERIFIED';
      item.drupalLogin = smoke?.checks?.drupalLogin?.status ?? 'NOT VERIFIED';
      item.adminContent = smoke?.checks?.adminContentAccessibility?.status ?? 'NOT VERIFIED';
      const checksPass = [item.basicAuth, item.drupalLogin, item.adminContent, item.automationReadiness].every((value) => value === 'PASS');
      item.overall = run.status === 0 && checksPass ? 'PASS' : 'FAIL';
      if (item.overall !== 'PASS') item.failureReason = smoke?.errors?.join(' ') || `Read-only authentication smoke exited with status ${run.status}.`;
    } catch (error) {
      item.failureReason = errorMessage(error);
      item.overall = 'BLOCKED';
    }
    environments.push(item);
    console.log(`DEV_PREFLIGHT_RESULT ${target.name} ${item.overall}`);
  }
  const overall = environments.every((item) => item.overall === 'PASS') ? 'PASS' : environments.some((item) => item.overall === 'FAIL') ? 'FAIL' : 'BLOCKED';
  const report = { schemaVersion: 1, executedAt: new Date().toISOString(), durationMs: Date.now() - started, overall, gatePassed: overall === 'PASS', automationReadiness: ready, environments };
  fs.writeFileSync(path.join(outputDir, 'results.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  fs.writeFileSync(path.join(outputDir, 'report.html'), render(report), 'utf8');
  console.log(`DEV_PREFLIGHT_COMPLETE ${overall} ${report.durationMs}ms`);
  console.log(`DEV_PREFLIGHT_REPORT ${path.join(outputDir, 'report.html')}`);
  process.exit(overall === 'PASS' ? 0 : 1);
})().catch((error) => { console.error(`DEV_PREFLIGHT_FATAL ${errorMessage(error)}`); process.exit(1); });
