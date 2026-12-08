import fs from 'node:fs';
import path from 'node:path';
import { hasAutomatedContentPrefix } from '../config/automation';
import { getEnvironmentConfig, getRequiredEnvironmentVariable } from '../config/environments';

interface CurrentRunAuthor {
  executionId: string;
  baseUrl: string;
  nodeId: string;
  title: string;
}

function currentRunContext(): { executionId: string; artifactPath: string } | undefined {
  const environment = getEnvironmentConfig();
  if (environment.target === 'qtcm') {
    return {
      executionId: getRequiredEnvironmentVariable('QTCM_EXECUTION_ID'),
      artifactPath: path.resolve(process.cwd(), `artifacts/${environment.tier === 'stage' ? 'stage' : 'dev'}-content-creation/qtcm/full-regression/current-run-author.json`),
    };
  }
  if (environment.target === 'leidos' && environment.tier === 'stage') {
    return {
      executionId: getRequiredEnvironmentVariable('STAGE_EXECUTION_ID'),
      artifactPath: path.resolve(process.cwd(), 'artifacts/stage-content-creation/leidos/full-regression/current-run-author.json'),
    };
  }
  if (environment.target === 'benefits' && environment.tier === 'stage') {
    return {
      executionId: getRequiredEnvironmentVariable('STAGE_EXECUTION_ID'),
      artifactPath: path.resolve(process.cwd(), 'artifacts/stage-content-creation/benefits/full-regression/current-run-author.json'),
    };
  }
  return undefined;
}

export function recordQtcmCurrentRunAuthor(nodeId: string, title: string): void {
  const environment = getEnvironmentConfig();
  const context = currentRunContext();
  if (!context) return;
  if (!/^\d+$/.test(nodeId) || !hasAutomatedContentPrefix(title)) {
    throw new Error('Refusing to record an unowned current-run QTCM Author.');
  }
  fs.mkdirSync(path.dirname(context.artifactPath), { recursive: true });
  fs.writeFileSync(
    context.artifactPath,
    `${JSON.stringify({ executionId: context.executionId, baseUrl: environment.baseUrl, nodeId, title }, null, 2)}\n`,
    'utf8',
  );
}

export function loadQtcmCurrentRunAuthor(): CurrentRunAuthor {
  const environment = getEnvironmentConfig();
  const context = currentRunContext();
  if (!context) throw new Error('Current-run Author handoff is unavailable for the selected target.');
  const author = JSON.parse(fs.readFileSync(context.artifactPath, 'utf8')) as CurrentRunAuthor;
  if (
    author.executionId !== context.executionId ||
    author.baseUrl !== environment.baseUrl ||
    !/^\d+$/.test(author.nodeId) ||
    !hasAutomatedContentPrefix(author.title)
  ) {
    throw new Error('Current-run QTCM Author manifest is stale or unsafe.');
  }
  return author;
}
