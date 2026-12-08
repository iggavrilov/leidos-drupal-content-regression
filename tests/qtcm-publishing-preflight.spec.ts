import { expect, test } from '@playwright/test';
import { loginToDrupal } from '../src/auth/drupal-login';
import { getEnvironmentConfig, getRequiredEnvironmentVariable, getWorkflowAssigneeConfiguration } from '../src/config/environments';
import { assertPublishingAllowed } from '../src/config/write-safety';
import { WORKFLOW_STATES } from '../src/publishing/moderation-workflow';

test('QTCM publishing assignee and workflow configuration resolve read-only', async ({ page }) => {
  test.setTimeout(180_000);
  expect(assertPublishingAllowed()).toBe('develop');
  expect(getEnvironmentConfig().baseUrl).toBe('https://dev.qtcm.com');
  const configured = getWorkflowAssigneeConfiguration();
  if (!configured) throw new Error('Configure the scoped workflow assignee before preflight.');

  await loginToDrupal(page, {
    username: getRequiredEnvironmentVariable('DRUPAL_USERNAME'),
    password: getRequiredEnvironmentVariable('DRUPAL_PASSWORD'),
  });
  expect(new URL(page.url()).origin).toBe('https://dev.qtcm.com');

  const userResponse = await page.goto('/user/'+configured.id+'/edit', { waitUntil: 'domcontentloaded' });
  expect(userResponse?.status()).toBeLessThan(400);
  const accountForm = page.locator('form.user-form').filter({ visible: true });
  await expect(accountForm).toHaveCount(1);
  expect((await accountForm.locator('input[name="name"]').inputValue()) === configured.username, 'Exact configured assignee identity').toBe(true);
  const active = accountForm.locator('input[name="status"][value="1"], input[name="status[value]"][value="1"]');
  const activeStatus = (await active.count()) === 1
    ? (await active.isChecked() ? 'verified-active' : 'verified-blocked')
    : 'unverified-not-exposed';
  expect(activeStatus).not.toBe('verified-blocked');

  const workflowsResponse = await page.goto('/admin/config/workflow/workflows', { waitUntil: 'domcontentloaded' });
  expect(workflowsResponse?.status()).toBeLessThan(400);
  const workflowPaths = await page
    .locator('a[href*="/admin/config/workflow/workflows/manage/"]')
    .evaluateAll((links) => [...new Set(links.map((link) => new URL((link as HTMLAnchorElement).href).pathname))]);
  expect(workflowPaths.length).toBeGreaterThan(0);
  let workflowPath: string | undefined;
  for (const candidate of workflowPaths) {
    const response = await page.goto(candidate, { waitUntil: 'domcontentloaded' });
    if (!response || response.status() >= 400) continue;
    const body = await page.locator('body').innerText();
    if (WORKFLOW_STATES.every((state) => body.includes(state))) {
      workflowPath = candidate;
      break;
    }
  }
  expect(workflowPath, 'Expected one accessible workflow containing every required moderation state').toBeDefined();

  const permissionsResponse = await page.goto('/admin/people/permissions', { waitUntil: 'domcontentloaded' });
  const permissionsAccessible = Boolean(permissionsResponse && permissionsResponse.status() < 400 && !/access denied/i.test(await page.locator('body').innerText()));
  console.log(`QTCM_PUBLISHING_PREFLIGHT ${JSON.stringify({ assigneeIdentityVerified: true, activeStatus, workflowPath, states: WORKFLOW_STATES, permissionsAccessible, liveTransitionPermission: 'controlled-first-node-check' })}`);
});
