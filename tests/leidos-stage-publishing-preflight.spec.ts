import { expect, test } from '@playwright/test';
import { loginToDrupal } from '../src/auth/drupal-login';
import { getEnvironmentConfig, getRequiredEnvironmentVariable, getWorkflowAssigneeConfiguration } from '../src/config/environments';
import { assertPublishingAllowed } from '../src/config/write-safety';
import { WORKFLOW_STATES } from '../src/publishing/moderation-workflow';

test('Leidos Stage assignee and workflow configuration resolve read-only', async ({ page }) => {
  test.setTimeout(180_000);
  expect(assertPublishingAllowed()).toBe('develop');
  expect(getEnvironmentConfig().baseUrl).toBe('https://stage.leidos.com');
  const configured = getWorkflowAssigneeConfiguration();
  if (!configured) throw new Error('Configure the scoped workflow assignee before preflight.');
  await loginToDrupal(page, {
    username: getRequiredEnvironmentVariable('DRUPAL_USERNAME'),
    password: getRequiredEnvironmentVariable('DRUPAL_PASSWORD'),
  });
  const userResponse = await page.goto('/user/'+configured.id+'/edit', { waitUntil: 'commit', timeout: 45_000 });
  expect(userResponse?.status()).toBeLessThan(400);
  const accountForm = page.locator('form.user-form').filter({ visible: true });
  await accountForm.waitFor({ state: 'visible', timeout: 45_000 });
  expect((await accountForm.locator('input[name="name"]').inputValue()) === configured.username, 'Exact configured assignee identity').toBe(true);
  const active = accountForm.locator('input[name="status"][value="1"], input[name="status[value]"][value="1"]');
  const activeStatus = (await active.count()) === 1 ? (await active.isChecked() ? 'verified-active' : 'verified-blocked') : 'unverified-not-exposed';
  expect(activeStatus).not.toBe('verified-blocked');
  const workflowsResponse = await page.goto('/admin/config/workflow/workflows', { waitUntil: 'commit', timeout: 45_000 });
  expect(workflowsResponse?.status()).toBeLessThan(400);
  await page.locator('a[href*="/admin/config/workflow/workflows/manage/"]').first().waitFor({ state: 'attached', timeout: 45_000 });
  const workflowPaths = await page.locator('a[href*="/admin/config/workflow/workflows/manage/"]').evaluateAll((links) => [...new Set(links.map((link) => new URL((link as HTMLAnchorElement).href).pathname))]);
  let workflowPath: string | undefined;
  for (const candidate of workflowPaths) {
    const response = await page.goto(candidate, { waitUntil: 'commit', timeout: 45_000 });
    if (!response || response.status() >= 400) continue;
    await page.locator('body').waitFor({ state: 'visible', timeout: 45_000 });
    const body = await page.locator('body').innerText();
    if (WORKFLOW_STATES.every((state) => body.includes(state))) { workflowPath = candidate; break; }
  }
  expect(workflowPath).toBeDefined();
  console.log(`LEIDOS_STAGE_PUBLISHING_PREFLIGHT ${JSON.stringify({ assigneeIdentityVerified: true, activeStatus, workflowPath, states: WORKFLOW_STATES, liveTransitionPermission: 'controlled-first-node-check' })}`);
});
