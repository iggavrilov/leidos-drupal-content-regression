const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

test('full DEV orchestrator disables Production comparison for every console scan', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../scripts/dev-regression.cjs'), 'utf8');
  assert.match(source, /CONSOLE_SCAN_COMPARE_PRODUCTION:\s*'false'/);
  assert.doesNotMatch(source, /console-scan-production/);
  assert.doesNotMatch(source, /https:\/\/www\.|https:\/\/benefits\.leidos\.com|https:\/\/www\.qtcm\.com/);
});

test('Lighthouse authentication is exact-origin scoped and invalid reports fail closed', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../scripts/dev-lighthouse.cjs'), 'utf8');
  assert.match(source, /Fetch\.enable/);
  assert.match(source, /new URL\(event\.request\.url\)\.origin === target\.origin/);
  assert.match(source, /Lighthouse left the approved origin/);
  assert.match(source, /did not produce complete category scores/);
  assert.doesNotMatch(source, /setExtraHTTPHeaders\(\{\s*Authorization/);
});
