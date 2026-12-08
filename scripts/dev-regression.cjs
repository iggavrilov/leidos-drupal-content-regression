const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const useCurrent = process.argv.includes('--use-current-preflight');
const out = path.join(root, 'artifacts', 'dev-regression');
const targets = [
  { key: 'leidos', scan: 'devv', admin: 'leidos' },
  { key: 'benefits', scan: 'benefits', admin: 'benefits' },
  { key: 'qtcm', scan: 'qtcm', admin: 'qtcm' },
];
function run(label, command, args, env = {}) { console.log(`DEV_REGRESSION_START ${label}`); const result = spawnSync(command, args, { cwd: root, env: { ...process.env, ...env, DRUPAL_ENVIRONMENT: 'develop', DRUPAL_ALLOW_PUBLISH: 'false' }, stdio: 'inherit', shell: false }); if (result.status !== 0) throw new Error(`${label} exited with status ${result.status}.`); console.log(`DEV_REGRESSION_COMPLETE ${label}`); }
function copyEvidence(source, destination) { fs.mkdirSync(destination, { recursive: true }); for (const name of ['results.json', 'report.html', 'screenshots']) { const item = path.join(source, name); if (fs.existsSync(item)) fs.cpSync(item, path.join(destination, name), { recursive: true }); } }
const preflightFile = path.join(out, 'preflight', 'results.json');
if (!useCurrent) run('preflight', process.execPath, [path.join(root, 'scripts', 'dev-preflight.cjs')]);
const preflight = JSON.parse(fs.readFileSync(preflightFile, 'utf8'));
if (!preflight.gatePassed || preflight.environments?.some((x) => x.overall !== 'PASS')) throw new Error('Mandatory three-site DEV preflight gate is not PASS.');
for (const target of targets) {
  const source = target.scan === 'devv' ? path.join(root, 'artifacts', 'console-scan') : path.join(root, 'artifacts', 'console-scan', target.scan);
  const devOnlyScan = { CONSOLE_SCAN_COMPARE_PRODUCTION: 'false' };
  run(`${target.key} console desktop`, process.execPath, [path.join(root, 'scripts', 'console-scan.cjs'), '--target', target.scan], devOnlyScan);
  copyEvidence(source, path.join(out, target.key, 'console-desktop'));
  run(`${target.key} console mobile`, process.execPath, [path.join(root, 'scripts', 'console-scan.cjs'), '--target', target.scan, '--mobile'], devOnlyScan);
  copyEvidence(source, path.join(out, target.key, 'console-mobile'));
  run(`${target.key} admin read-only`, process.execPath, [path.join(root, 'node_modules', '@playwright', 'test', 'cli.js'), 'test', '--config=playwright.admin-ui-scan.config.ts'], { DRUPAL_TARGET: target.admin, DRUPAL_TIER: 'development', ADMIN_UI_SCAN_RESUME: 'false', ADMIN_UI_SCAN_MAX_PAGES: '2000' });
  copyEvidence(path.join(root, 'artifacts', 'admin-ui-scan', target.admin), path.join(out, target.key, 'admin'));
}
run('Lighthouse', process.execPath, [path.join(root, 'scripts', 'dev-lighthouse.cjs')]);
run('consolidated report', process.execPath, [path.join(root, 'scripts', 'dev-report.cjs')]);
console.log(`DEV_REGRESSION_ALL_COMPLETE ${path.join(out, 'report.html')}`);
