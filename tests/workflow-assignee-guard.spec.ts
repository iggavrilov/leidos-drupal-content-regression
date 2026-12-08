import { expect, test } from '@playwright/test';
import { resolveDrupalTarget } from '../src/config/environments';
import { assertWorkflowPreSubmitGuard, selectExpectedAssigneeCandidate } from '../src/publishing/workflow-assignee-guard';

const configPath = `${process.cwd()}/config/environments.yml`;
type GuardTarget = 'leidos' | 'benefits' | 'qtcm' | 'cms';
const selected = (target: GuardTarget, tier: 'development' | 'stage' = 'development') => resolveDrupalTarget(target, configPath, tier, target === 'cms' ? {} : { [`${target}_${tier}_WORKFLOW_ASSIGNEE_USERNAME`.toUpperCase()]: 'qa.fixture.publisher', [`${target}_${tier}_WORKFLOW_ASSIGNEE_ID`.toUpperCase()]: ({leidos:'17636',benefits:'15686',qtcm:'21'} as const)[target] });
const guard = (target: GuardTarget, assigneeRequired: boolean, users: readonly { username: string; entityId?: string }[], unresolvedAutocomplete = false, origin = selected(target).baseUrl, tier: 'development' | 'stage' = 'development') =>
  assertWorkflowPreSubmitGuard({ selectedTarget: selected(target, tier), currentOrigin: origin, assigneeRequired, selectedAssignees: users, unresolvedAutocomplete });

for (const [target, id] of [['leidos', '17636'], ['benefits', '15686'], ['qtcm', '21']] as const) {
  test(`${target} accepts only its exact configured username and ID`, () => {
    expect(() => guard(target, true, [{ username: 'qa.fixture.publisher', entityId: id }])).not.toThrow();
  });
}

for (const [name, user] of [
  ['wrong username', { username: 'fake.unrelated', entityId: '17636' }],
  ['wrong ID', { username: 'qa.fixture.publisher', entityId: '999' }],
  ['partial username', { username: 'qa.fixture', entityId: '17636' }],
] as const) test(`Leidos rejects ${name}`, () => expect(() => guard('leidos', true, [user])).toThrow());

test('unrelated first candidate is not selected when the exact candidate is later', () => {
  expect(selectExpectedAssigneeCandidate({ username: 'qa.fixture.publisher', id: '17636' }, [
    { username: 'fake.first', entityId: '1' }, { username: 'qa.fixture.publisher', entityId: '17636' },
  ])).toBe(1);
});
test('absent expected user is rejected', () => expect(() => selectExpectedAssigneeCandidate({ username: 'qa.fixture.publisher', id: '17636' }, [{ username: 'fake.user', entityId: '1' }])).toThrow());
test('duplicate username without provable ID is rejected', () => expect(() => selectExpectedAssigneeCandidate({ username: 'qa.fixture.publisher', id: '17636' }, [{ username: 'qa.fixture.publisher' }, { username: 'qa.fixture.publisher' }])).toThrow());
test('multiple selected assignees are rejected', () => expect(() => guard('leidos', true, [{ username: 'qa.fixture.publisher', entityId: '17636' }, { username: 'fake.user', entityId: '1' }])).toThrow());
test('stale selected assignee is rejected', () => expect(() => guard('leidos', true, [{ username: 'fake.stale', entityId: '2' }])).toThrow());
test('selected form identity changed after resolution is rejected before submit', () => {
  expect(selectExpectedAssigneeCandidate({ username: 'qa.fixture.publisher', id: '17636' }, [{ username: 'qa.fixture.publisher', entityId: '17636' }])).toBe(0);
  expect(() => guard('leidos', true, [{ username: 'qa.fixture.publisher', entityId: '15686' }])).toThrow();
});
test('unresolved autocomplete state is rejected', () => expect(() => guard('leidos', true, [{ username: 'qa.fixture.publisher', entityId: '17636' }], true)).toThrow());
test('wrong origin is rejected', () => expect(() => guard('leidos', true, [{ username: 'qa.fixture.publisher', entityId: '17636' }], false, 'https://benefits-dev.leidos.com')).toThrow());
test('Leidos Stage accepts the configured assignee only on the Stage origin', () => expect(() => guard('leidos', true, [{ username: selected('leidos', 'stage').workflowAssignee!.username, entityId: '17636' }], false, 'https://stage.leidos.com', 'stage')).not.toThrow());

for (const [target, wrongIds] of [
  ['leidos', ['15686', '21']], ['benefits', ['17636', '21']], ['qtcm', ['17636', '15686']],
] as const) for (const id of wrongIds) test(`${target} rejects cross-environment ID ${id}`, () => expect(() => guard(target, true, [{ username: 'qa.fixture.publisher', entityId: id }])).toThrow());

test('CMS workflow without assignment is accepted with no selected user', () => expect(() => guard('cms', false, [])).not.toThrow());
test('CMS workflow requiring assignment is rejected with null policy', () => expect(() => guard('cms', true, [])).toThrow());
test('CMS never inherits another target assignee', () => expect(() => guard('cms', true, [{ username: 'qa.fixture.publisher', entityId: '17636' }])).toThrow());

test('QTCM Stage accepts only the independently validated Stage assignee and origin',()=>{expect(()=>guard('qtcm',true,[{username:'qa.fixture.publisher',entityId:'21'}],false,'https://stage.qtcm.com','stage')).not.toThrow();expect(()=>guard('qtcm',true,[{username:'qa.fixture.publisher',entityId:'21'}],false,'https://dev.qtcm.com','stage')).toThrow();expect(()=>guard('qtcm',true,[{username:'qa.fixture.publisher',entityId:'17636'}],false,'https://stage.qtcm.com','stage')).toThrow();});
