import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { applySelectedDrupalTarget, resolveDrupalTarget, resolveEffectiveCredentials } from '../src/config/environments';

const configPath = path.resolve(process.cwd(), 'config/environments.yml');

for (const [target, tier, baseUrl, id, profile] of [
  ['leidos', 'development', 'https://devv.leidos.com', '17636', 'default'],
  ['leidos', 'stage', 'https://stage.leidos.com', '17636', 'default'],
  ['benefits', 'development', 'https://benefits-dev.leidos.com', '15686', 'default'],
  ['benefits', 'stage', 'https://benefits-stage.leidos.com', '15686', 'default'],
  ['qtcm', 'development', 'https://dev.qtcm.com', '21', 'default'],
  ['qtcm', 'stage', 'https://stage.qtcm.com', '21', 'default'],
  ['cms', 'development', 'https://dev-cms.leidos.com', null, 'cms'],
] as const) {
  test(`${target} + ${tier} resolves its exact approved mapping`, () => {
    const selected = resolveDrupalTarget(target, configPath, tier);
    expect(selected).toMatchObject({ target, tier, baseUrl, credentialsProfile: profile });
    expect(selected.workflowAssignee).toBeNull();
  });
}

for (const target of ['cms'] as const) test(`${target} + stage is unsupported`, () => {
  expect(() => resolveDrupalTarget(target, configPath, 'stage')).toThrow(`Unsupported target+tier combination: ${target} + stage`);
});

test('legacy devv alias resolves only to Leidos development', () => {
  expect(resolveDrupalTarget('devv', configPath, 'development')).toMatchObject({ target: 'devv', tier: 'development', baseUrl: 'https://devv.leidos.com' });
  expect(() => resolveDrupalTarget('devv', configPath, 'stage')).toThrow('supports only');
});

test('invalid target is rejected', () => expect(() => resolveDrupalTarget('unknown', configPath, 'development')).toThrow('Unknown DRUPAL_TARGET'));
test('invalid tier is rejected', () => expect(() => resolveDrupalTarget('leidos', configPath, 'dev')).toThrow('Invalid DRUPAL_TIER'));

test('scoped assignee cannot fall back to a stale generic assignee', () => {
  expect(resolveDrupalTarget('leidos', configPath, 'stage', { DRUPAL_WORKFLOW_ASSIGNEE_ID: '15686' }).workflowAssignee).toBeNull();
});

function withYaml(contents: string, assertion: (fixturePath: string) => void): void {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'drupal-env-config-')); const fixturePath = path.join(directory, 'environments.yml');
  try { fs.writeFileSync(fixturePath, contents, 'utf8'); assertion(fixturePath); } finally { fs.rmSync(directory, { recursive: true, force: true }); }
}

const leidosFixture = (url: string, extra = '') => `default_environment: leidos\ndefault_tier: development\nenvironments:\n  leidos:\n    name: Leidos\n    credentials_profile: default\n    workflow_assignee: null\n    urls:\n      development: "${url}"\n${extra}`;
test('unapproved YAML origin is rejected', () => withYaml(leidosFixture('https://example.com'), (fixture) => expect(() => resolveDrupalTarget('leidos', fixture, 'development')).toThrow('not an exact approved origin')));
test('malformed YAML is rejected', () => withYaml('environments: [unterminated', (fixture) => expect(() => resolveDrupalTarget('leidos', fixture, 'development')).toThrow('YAML is invalid')));
test('missing YAML is rejected', () => expect(() => resolveDrupalTarget('leidos', path.join(os.tmpdir(), 'missing-environments.yml'), 'development')).toThrow('file is missing'));
test('invalid scoped workflow assignee is rejected', () => expect(() => resolveDrupalTarget('leidos', configPath, 'stage', {LEIDOS_STAGE_WORKFLOW_ASSIGNEE_USERNAME:'qa.fixture.publisher', LEIDOS_STAGE_WORKFLOW_ASSIGNEE_ID:'invalid'})).toThrow('positive numeric ID'));


for (const [target,tier] of [['leidos','development'],['leidos','stage'],['benefits','development'],['benefits','stage'],['qtcm','development'],['qtcm','stage'],['cms','development']] as const) {
  const prefix = (target+'_'+tier).toUpperCase();
  const credentials = Object.fromEntries(['DRUPAL_USERNAME','DRUPAL_PASSWORD','BASIC_AUTH_USERNAME','BASIC_AUTH_PASSWORD'].map(name=>[prefix+'_'+name,'fictional-'+name]));
  test(target+' '+tier+' selects only scoped credentials',()=>expect(resolveEffectiveCredentials(resolveDrupalTarget(target,configPath,tier,{}),credentials).drupalUsername).toBe('fictional-DRUPAL_USERNAME'));
  test(target+' '+tier+' missing credentials never fall back',()=>expect(()=>resolveEffectiveCredentials(resolveDrupalTarget(target,configPath,tier,{}),{DRUPAL_USERNAME:'fictional',DRUPAL_PASSWORD:'fictional',BASIC_AUTH_USERNAME:'fictional',BASIC_AUTH_PASSWORD:'fictional'})).toThrow(prefix+'_DRUPAL_USERNAME'));
}
test('password whitespace is preserved',()=>{const selected=resolveDrupalTarget('leidos',configPath,'stage',{});const values={LEIDOS_STAGE_DRUPAL_USERNAME:'fixture',LEIDOS_STAGE_DRUPAL_PASSWORD:' spaced ',LEIDOS_STAGE_BASIC_AUTH_USERNAME:'fixture',LEIDOS_STAGE_BASIC_AUTH_PASSWORD:' spaced '};expect(resolveEffectiveCredentials(selected,values).drupalPassword).toBe(' spaced ');});

import {resolveImageFixtureOverride} from '../src/config/automation';
for(const local of [{LEIDOS_STAGE_IMAGE_MEDIA_ID:'1'},{LEIDOS_STAGE_IMAGE_MEDIA_NAME:'fixture.png'},{LEIDOS_STAGE_IMAGE_MEDIA_ID:'invalid',LEIDOS_STAGE_IMAGE_MEDIA_NAME:'fixture.png'}])test('invalid or partial media fixture blocks '+Object.keys(local).join('-'),()=>expect(()=>resolveImageFixtureOverride('LEIDOS_STAGE',local)).toThrow('requires both'));
test('different environment media never overrides selected fixture',()=>expect(resolveImageFixtureOverride('LEIDOS_STAGE',{QTCM_STAGE_IMAGE_MEDIA_ID:'1',QTCM_STAGE_IMAGE_MEDIA_NAME:'fixture.png'})).toEqual({}));
test('missing selected publishing identity never falls back',()=>expect(resolveDrupalTarget('qtcm',configPath,'stage',{LEIDOS_STAGE_WORKFLOW_ASSIGNEE_USERNAME:'qa.fixture',LEIDOS_STAGE_WORKFLOW_ASSIGNEE_ID:'1'}).workflowAssignee).toBeNull());
