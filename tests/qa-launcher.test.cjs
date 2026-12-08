const { test } = require('node:test'), assert = require('node:assert/strict');
const { plan, origins } = require('../scripts/qa.cjs');
for (const [key, origin] of origins) {
    const [target, tier] = key.split(':');
    test(key + ' selects exact origin and separate credential namespace', () => { const p = plan(['smoke', '--target', target, '--tier', tier], {}); assert.equal(p.summary.baseUrl, origin); assert.equal(p.present, false); assert.equal(p.child.DRUPAL_ALLOW_PUBLISH, 'false'); assert(p.args.includes('--max-failures=1')); });
    test(key + ' listing cannot execute writes', () => { const p = plan(['content', '--target', target, '--tier', tier, '--list'], {}); assert.equal(p.write, false); assert(p.args.includes('--list')); assert.equal(p.child.DRUPAL_ALLOW_PUBLISH, 'false'); assert.equal(p.child[p.prefix + '_DRUPAL_PASSWORD'], 'fictional-discovery-only'); });
}
for (const args of [['smoke'], ['smoke', '--target', 'unknown', '--tier', 'stage'], ['smoke', '--target', 'leidos', '--tier', 'production'], ['smoke', '--target', 'cms', '--tier', 'stage'], ['content', '--target', 'leidos', '--tier', 'stage', '--unknown']])
    test('invalid selection is rejected ' + args.join(' '), () => assert.throws(() => plan(args, {})));
test('conflicting exact approved origin rejected', () => assert.throws(() => plan(['content', '--target', 'leidos', '--tier', 'stage'], { DRUPAL_BASE_URL: 'https://benefits-stage.leidos.com' }), /conflicts/));
test('generic or different-site credentials never satisfy selected profile', () => { const p = plan(['auth', '--target', 'qtcm', '--tier', 'stage'], { DRUPAL_USERNAME: 'fictional', DRUPAL_PASSWORD: 'fictional', LEIDOS_STAGE_DRUPAL_USERNAME: 'fictional' }); assert.equal(p.present, false); });
test('sanitized summary omits values', () => { const env = Object.fromEntries(['DRUPAL_USERNAME', 'DRUPAL_PASSWORD', 'BASIC_AUTH_USERNAME', 'BASIC_AUTH_PASSWORD'].map(n => ['LEIDOS_STAGE_' + n, 'fictional-sensitive-marker'])); const p = plan(['smoke', '--target', 'leidos', '--tier', 'stage'], env); assert.equal(p.present, true); assert(!JSON.stringify(p.summary).includes('fictional-sensitive-marker')); });
