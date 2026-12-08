const fs = require('node:fs'), path = require('node:path'), { spawnSync } = require('node:child_process'), { randomUUID } = require('node:crypto');
const root = path.resolve(__dirname, '..');
require('dotenv').config({ path: path.join(root, '.env'), quiet: true });
const origins = new Map([['leidos:development', 'https://devv.leidos.com'], ['leidos:stage', 'https://stage.leidos.com'], ['benefits:development', 'https://benefits-dev.leidos.com'], ['benefits:stage', 'https://benefits-stage.leidos.com'], ['qtcm:development', 'https://dev.qtcm.com'], ['qtcm:stage', 'https://stage.qtcm.com'], ['cms:development', 'https://dev-cms.leidos.com']]);
function plan(argv, env = process.env) { const [workflow, ...args] = argv; const allowed = ['auth', 'smoke', 'content', 'publish', 'report', 'config']; if (!allowed.includes(workflow))
    throw Error('Choose auth, smoke, content, publish, report, or config.'); let target = env.DRUPAL_TARGET, tier = env.DRUPAL_TIER, list = false; for (let i = 0; i < args.length; i++) {
    if (args[i] === '--target' && args[i + 1])
        target = args[++i];
    else if (args[i] === '--tier' && args[i + 1])
        tier = args[++i];
    else if (args[i] === '--list')
        list = true;
    else
        throw Error('Unknown or incomplete QA option.');
} const origin = origins.get(target + ':' + tier); if (!origin)
    throw Error('Select an exact supported --target and --tier.'); const config = require('yaml').parse(fs.readFileSync(path.join(root, 'config/environments.yml'), 'utf8')); if (config.environments?.[target]?.urls?.[tier] !== origin)
    throw Error('YAML target origin conflicts with the approved mapping.'); if (env.DRUPAL_BASE_URL && env.DRUPAL_BASE_URL !== origin && env.DRUPAL_BASE_URL !== origin + '/')
    throw Error('DRUPAL_BASE_URL conflicts with selected environment.'); const prefix = (target + '_' + tier).toUpperCase(); const names = ['DRUPAL_USERNAME', 'DRUPAL_PASSWORD', 'BASIC_AUTH_USERNAME', 'BASIC_AUTH_PASSWORD'].map(n => prefix + '_' + n); const present = names.every(n => !!env[n]?.trim() && !/^<.*>$/.test(env[n])); const write = ['content', 'publish'].includes(workflow) && !list; const summary = { website: target, environment: tier, baseUrl: origin, suite: workflow, mode: list ? 'offline discovery' : write ? 'write-enabled' : 'read-only', credentialsPresent: present, assigneePresent: !!env[prefix + '_WORKFLOW_ASSIGNEE_USERNAME'] && /^[1-9]\d*$/.test(env[prefix + '_WORKFLOW_ASSIGNEE_ID'] || '') }; const child = { ...env, DRUPAL_TARGET: target, DRUPAL_TIER: tier, DRUPAL_BASE_URL: origin, DRUPAL_ENVIRONMENT: write ? env.DRUPAL_ENVIRONMENT : (tier === 'stage' ? 'staging' : 'develop'), DRUPAL_ALLOW_PUBLISH: write ? env.DRUPAL_ALLOW_PUBLISH : 'false' }; if (list) {
    for (const name of names)
        child[name] = 'fictional-discovery-only';
    if (['content', 'publish'].includes(workflow))
        child.DRUPAL_ENVIRONMENT = 'develop';
} const argsOut = ['test']; if (workflow === 'content')
    argsOut.push('--config=playwright.content-regression.config.ts');
else if (workflow === 'publish')
    argsOut.push('--config=playwright.publishing.config.ts');
else
    argsOut.push('--config=playwright.config.ts', ...(workflow === 'auth' ? ['tests/authentication.spec.ts'] : ['tests/basic-auth-smoke.spec.ts', 'tests/authentication.spec.ts', 'tests/admin-content-smoke.spec.ts']), '--project=chromium'); argsOut.push('--workers=1', '--retries=0', '--max-failures=1'); if (list)
    argsOut.push('--list'); return { summary, target, tier, prefix, workflow, write, list, present, child, args: argsOut }; }
function main() { let p; try {
    p = plan(process.argv.slice(2));
    console.log(JSON.stringify(p.summary));
    if (p.workflow === 'config')
        return 0;
    const cli = path.join(root, 'node_modules/@playwright/test/cli.js');
    const report = path.join(root, 'artifacts/qa', p.target + '-' + p.tier, p.workflow);
    if (p.workflow === 'report') {
        return spawnSync(process.execPath, [cli, 'show-report', path.join(root, 'artifacts/qa', p.target + '-' + p.tier, 'smoke')], { cwd: root, stdio: 'inherit' }).status ?? 1;
    }
    if (!p.list && !p.present)
        throw Error('BLOCKED: configure all four ' + p.prefix + ' credential variables in local .env; no generic fallback.');
    if (p.write && p.child.DRUPAL_ENVIRONMENT !== 'develop')
        throw Error('Write authorization requires DRUPAL_ENVIRONMENT=develop after explicit approval.');
    if (p.write && p.workflow === 'publish' && (p.child.DRUPAL_ALLOW_PUBLISH !== 'true' || !p.summary.assigneePresent))
        throw Error('Publishing requires DRUPAL_ALLOW_PUBLISH=true and the scoped exact assignee configuration.');
    if (p.write && p.workflow === 'content' && fs.existsSync(path.join(root, '.regression-runs', p.target + '-' + p.tier + '-content-regression-created-nodes.json')))
        throw Error('Existing run evidence found. Stop and review node ownership and prior execution; do not blindly repeat creation.');
    if (!p.list && fs.existsSync(report))
        fs.renameSync(report, report + '-archived-' + Date.now());
    if (!p.list) {
        fs.mkdirSync(report, { recursive: true });
        p.child.PLAYWRIGHT_HTML_OUTPUT_DIR = report;
        p.child.PLAYWRIGHT_HTML_OPEN = 'never';
        if (p.workflow === 'smoke') {
            p.child.SMOKE_JSON_OUTPUT_PATH = path.join(report, 'summary.json');
            p.child.SMOKE_HTML_REPORT_PATH = path.relative(root, path.join(report, 'index.html'));
            p.child.SMOKE_TARGET_ORIGIN = p.summary.baseUrl;
            p.child.SMOKE_ENVIRONMENT_NAME = p.target + ' ' + p.tier;
        }
    }
    if (p.workflow === 'content') {
        p.child.STAGE_EXECUTION_ID = p.child.STAGE_EXECUTION_ID || randomUUID();
        p.child.QTCM_EXECUTION_ID = p.child.QTCM_EXECUTION_ID || randomUUID();
    }
    return spawnSync(process.execPath, [cli, ...p.args], { cwd: root, env: p.child, stdio: 'inherit' }).status ?? 1;
}
catch (error) {
    console.error(error.message);
    return 1;
} }
module.exports = { plan, origins };
if (require.main === module)
    process.exitCode = main();
