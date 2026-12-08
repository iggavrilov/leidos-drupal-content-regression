import { expect, test } from '@playwright/test';
import { loginToDrupal } from '../src/auth/drupal-login';
import { ContentTypeRunner } from '../src/content/content-type-runner';
import { AUTOMATED_CONTENT_PREFIX, AUTOMATED_IMAGE_MEDIA_ID } from '../src/config/automation';
import { insightConfig } from '../src/config/content-types';
import { loadQtcmCurrentRunAuthor } from '../src/content/current-run-author';
import {
  getEnvironmentConfig,
  getRequiredEnvironmentVariable,
} from '../src/config/environments';
import { generateConfiguredTestData } from '../src/data/test-data';
import { NetworkMonitor } from '../src/diagnostics/network-monitor';

test('Insight can be created and updated without server errors', async ({ page }) => {
  test.setTimeout(180_000);
  expect(
    getEnvironmentConfig().name,
    'Production execution is disabled for the Insight write test',
  ).not.toBe('production');
  const data = generateConfiguredTestData(insightConfig);
  const environment = getEnvironmentConfig();
  const usesCurrentRunAuthor =
    (environment.target === 'qtcm') ||
    (environment.target === 'leidos' && environment.tier === 'stage') ||
    (environment.target === 'benefits' && environment.tier === 'stage');
  const currentRunAuthor = usesCurrentRunAuthor ? loadQtcmCurrentRunAuthor() : undefined;
  const runtimeConfig = {
    ...insightConfig,
    requiredEntityReferences: insightConfig.requiredEntityReferences?.map((reference) =>
      reference.label === 'Author' && currentRunAuthor
        ? {
            ...reference,
            expectedLabel: currentRunAuthor.title,
            expectedId: currentRunAuthor.nodeId,
            fixtureEditPath: `/node/${currentRunAuthor.nodeId}/edit`,
          }
        : reference,
    ),
  };
  expect(data.createValues.title.startsWith(AUTOMATED_CONTENT_PREFIX)).toBe(true);
  expect(data.updateValues.title.startsWith(AUTOMATED_CONTENT_PREFIX)).toBe(true);
  await loginToDrupal(page, {
    username: getRequiredEnvironmentVariable('DRUPAL_USERNAME'),
    password: getRequiredEnvironmentVariable('DRUPAL_PASSWORD'),
  });
  const monitor = new NetworkMonitor();
  monitor.start(page);
  try {
    const result = await new ContentTypeRunner().run({
      page,
      config: runtimeConfig,
      data,
      monitor,
    });
    expect(result.updated.nodeId).toBe(result.created.nodeId);
    expect(result.created.mediaId).toBe(AUTOMATED_IMAGE_MEDIA_ID);
    expect(result.updated.mediaId).toBe(AUTOMATED_IMAGE_MEDIA_ID);
    expect(result.created.referenceIds?.Author).toBe(currentRunAuthor?.nodeId ?? insightConfig.requiredEntityReferences?.find((reference) => reference.label === 'Author')?.expectedId);
    expect(result.updated.referenceIds?.Author).toBe(currentRunAuthor?.nodeId ?? insightConfig.requiredEntityReferences?.find((reference) => reference.label === 'Author')?.expectedId);
    expect(result.updated.title).toBe(data.updateValues.title);
    expect(result.updated.moderation?.moderationStateUsed).toMatch(/draft|unpublished/i);
    monitor.assertNoServerErrors();

    console.log(
      `Insight CRUD result: ${JSON.stringify({
        generatedTitle: data.createValues.title,
        generatedFormattedText: data.createValues.formattedText,
        moderationStateUsed: result.created.moderation?.moderationStateUsed,
        nodeId: result.created.nodeId,
        nodeUrl: result.created.nodeUrl,
        mediaId: result.created.mediaId,
        authorNodeId: result.created.referenceIds?.Author,
        updatedTitle: result.updated.title,
        updatedFormattedText: data.updateValues.formattedText,
        updatedNodeUrl: result.updated.nodeUrl,
        serverErrors: monitor.getServerErrors().length,
      })}`,
    );
  } finally {
    monitor.stop();
  }
});
