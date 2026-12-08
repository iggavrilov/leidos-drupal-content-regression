import fs from 'node:fs';
import path from 'node:path';
import { AUTOMATED_IMAGE_MEDIA_ID } from '../config/automation';
import { getEnvironmentConfig, getRequiredEnvironmentVariable } from '../config/environments';
import { assertExplicitNonProductionEnvironment } from '../config/write-safety';

export default function contentRegressionGlobalSetup(): void {
  assertExplicitNonProductionEnvironment();
  const environment = getEnvironmentConfig();
  const isQtcm = environment.target === 'qtcm';
  const isLeidosStage = environment.target === 'leidos' && environment.tier === 'stage';
  const isBenefitsStage = environment.target === 'benefits' && environment.tier === 'stage';
  if (!isQtcm && !isLeidosStage && !isBenefitsStage) return;
  const executionId = getRequiredEnvironmentVariable(isQtcm ? 'QTCM_EXECUTION_ID' : 'STAGE_EXECUTION_ID');
  const directory = path.resolve(process.cwd(), isQtcm
    ? `artifacts/${environment.tier === 'stage' ? 'stage' : 'dev'}-content-creation/qtcm/full-regression`
    : isLeidosStage
      ? 'artifacts/stage-content-creation/leidos/full-regression'
      : 'artifacts/stage-content-creation/benefits/full-regression');
  fs.mkdirSync(directory, { recursive: true });
  const manifestPath = path.join(directory, 'run-manifest.json');
  if (isBenefitsStage && fs.existsSync(manifestPath)) {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as {
      executionId?: string; target?: string; media?: { id?: number }; nodes?: unknown[];
    };
    if (
      manifest.executionId !== executionId ||
      manifest.target !== environment.baseUrl ||
      manifest.media?.id !== Number(AUTOMATED_IMAGE_MEDIA_ID) ||
      !Array.isArray(manifest.nodes) || manifest.nodes.length !== 0
    ) throw new Error('Benefits Stage run manifest is stale or unsafe; refusing to overwrite it.');
    return;
  }
  fs.writeFileSync(
    manifestPath,
    `${JSON.stringify({
      executionId,
      target: environment.baseUrl,
      startedAt: new Date().toISOString(),
      imageMediaId: Number(AUTOMATED_IMAGE_MEDIA_ID),
      nodes: [],
    }, null, 2)}\n`,
    'utf8',
  );
}
