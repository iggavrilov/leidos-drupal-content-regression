# Drupal content regression — independent QA handover

Playwright and TypeScript automation for Node 20–24, npm, Git and Chromium. Run commands from the repository root. Obtain your own authorized accounts through the team access process. Do not share local credentials or browser sessions.

## Supported Websites and Environments

Environment ID means `DRUPAL_TARGET:DRUPAL_TIER`. DEV is `development`, never `dev`. `DRUPAL_ENVIRONMENT` is a separate write-safety setting, not a URL selector.

| Website | Environment | Environment ID | Base URL | Authentication | Read-only Tests | Content Creation | Publishing |
|---|---|---|---|---|---|---|---|
| Leidos | DEV | `leidos:development` | https://devv.leidos.com | Scoped Basic + Drupal | auth, smoke, console | Existing seven CRUD tests; fixture/permission gated | Exact successful run + scoped assignee + approval |
| Leidos | STAGE | `leidos:stage` | https://stage.leidos.com | Scoped Basic + Drupal | auth, smoke, console | Existing seven CRUD tests; fixture/permission gated | Exact successful run + scoped assignee + approval |
| Benefits | DEV | `benefits:development` | https://benefits-dev.leidos.com | Scoped Basic + Drupal | auth, smoke, console | Existing seven CRUD tests; fixture/permission gated | Exact successful run + scoped assignee + approval |
| Benefits | STAGE | `benefits:stage` | https://benefits-stage.leidos.com | Scoped Basic + Drupal | auth, smoke, console | Existing seven CRUD tests; fixture/permission gated | Exact successful run + scoped assignee + approval |
| QTCM | DEV | `qtcm:development` | https://dev.qtcm.com | Scoped Basic + Drupal | auth, smoke, console | Existing seven CRUD tests; fixture/permission gated | Exact successful run + scoped assignee + approval |
| QTCM | STAGE | `qtcm:stage` | https://stage.qtcm.com | Scoped Basic + Drupal | auth, smoke | Existing seven CRUD tests; fixture/permission gated | Exact successful run + scoped assignee + approval |
| Leidos CMS | DEV | `cms:development` | https://dev-cms.leidos.com | Scoped Basic + Drupal | auth, smoke, console | Generic discovery only; fixtures/content compatibility unverified | BLOCKED pending verified workflow/assignee |

Additional public Production scanners support https://www.leidos.com, https://benefits.leidos.com and https://www.qtcm.com. `npm run console-scan:production -- --validate-only` validates origins offline; `npm run console-scan:production` is a read-only network scan. Production is never an authoring target/tier. `devv` remains a legacy resolver alias for Leidos development; use `leidos:development` for new commands.

## New QA Engineer Quick Start

```powershell
git clone https://github.com/iggavrilov/drupal-content-regression.git
Set-Location drupal-content-regression
code .
npm ci
npx playwright install chromium
Copy-Item .env.example .env
# Edit .env privately with your own authorized credentials.
npm run qa:offline
npm run qa -- config --target leidos --tier stage
npm run qa -- smoke --target leidos --tier stage
npm run qa -- report --target leidos --tier stage
```

macOS/Linux: use `cd` and `cp .env.example .env`; npm commands are identical. Linux may require `npx playwright install --with-deps chromium`. Installing Chromium reuses an existing matching browser cache where available. Never copy the original author's credentials or browser storage.

## Independent local credentials and fixtures

Every target/tier uses a separate uppercase prefix: `LEIDOS_DEVELOPMENT`, `LEIDOS_STAGE`, `BENEFITS_DEVELOPMENT`, `BENEFITS_STAGE`, `QTCM_DEVELOPMENT`, `QTCM_STAGE`, `CMS_DEVELOPMENT`.

Configure all four variables for the selected environment, for example:

```dotenv
LEIDOS_STAGE_DRUPAL_USERNAME=
LEIDOS_STAGE_DRUPAL_PASSWORD=
LEIDOS_STAGE_BASIC_AUTH_USERNAME=
LEIDOS_STAGE_BASIC_AUTH_PASSWORD=
```

Blank/placeholder values block browser execution. Generic `DRUPAL_USERNAME`, `DRUPAL_PASSWORD`, `BASIC_AUTH_USERNAME` and `BASIC_AUTH_PASSWORD` are no longer credential fallbacks. Existing local values are not migrated automatically. Password whitespace is preserved. Process variables take precedence over the repository-root `.env`; clear stale terminal variables before switching. Never put credentials in tracked YAML.

Publishing requires local `<PREFIX>_WORKFLOW_ASSIGNEE_USERNAME` and `<PREFIX>_WORKFLOW_ASSIGNEE_ID`. Independently verify an authorized identity on the exact selected environment. Search-result username and resolved numeric ID must both match. There is no original-author account fallback. Do not change Drupal permissions or remove identity checks.

Existing per-origin media fixtures are in `src/config/automation.ts`. Optional `<PREFIX>_IMAGE_MEDIA_ID` and `<PREFIX>_IMAGE_MEDIA_NAME` override only the selected environment; both are required together. Exact UI identity checks remain. Verify bundle, filename, publication and accessibility read-only before approving writes. Never guess media IDs or implicitly upload/modify editorial media.

The shared content launcher generates fresh `STAGE_EXECUTION_ID` and `QTCM_EXECUTION_ID` values if unset. Never reuse previous manifests. Creation stops if the selected environment already has source-run evidence: inspect and recover exact prior nodes before approving another execution. Do not manually replace IDs in manifests or blindly retry a save.

## How to Run Tests on Each Website and Environment

Authentication and smoke commands are read-only except normal authorized Drupal login submissions. They use one worker, zero retries and stop at the first failure. `--list` is offline discovery with fictional in-memory credentials; no browser/global setup executes. Discovery does not establish live permissions or fixture validity.

### Leidos DEV

Local credential prefix: `LEIDOS_DEVELOPMENT`.

Read-only and offline:

```powershell
npm run qa -- config --target leidos --tier development
npm run qa -- auth --target leidos --tier development
npm run qa -- smoke --target leidos --tier development
npm run qa -- content --target leidos --tier development --list
npm run qa -- publish --target leidos --tier development --list
npm run qa -- report --target leidos --tier development
```

Write-enabled: execute only after explicit approval and successful authentication, fixture, permission and workflow preflight.

```powershell
$env:DRUPAL_ENVIRONMENT = 'develop'
npm run qa -- content --target leidos --tier development
# Stop and review seven successful Draft creations and persisted updates.
# Only after publication approval and scoped assignee configuration:
$env:DRUPAL_ALLOW_PUBLISH = 'true'
npm run qa -- publish --target leidos --tier development
Remove-Item Env:DRUPAL_ALLOW_PUBLISH -ErrorAction SilentlyContinue
Remove-Item Env:DRUPAL_ENVIRONMENT -ErrorAction SilentlyContinue
npx playwright show-report artifacts/qa/leidos-development/content
npx playwright show-report artifacts/qa/leidos-development/publish
```

The two reviewed commands are the maintained complete creation/update + publication sequence. There is no automatic combined live-write handover command. If any save is ambiguous, inspect persisted state and stop. Publishing accepts only one complete matching seven-node source artifact with exact origin, QA titles and Draft states.

Additional maintained read-only console suite: `node scripts/console-scan.cjs --target devv --fast`. HTML: `artifacts/console-scan/devv/fast/report.html`.


### Leidos STAGE

Local credential prefix: `LEIDOS_STAGE`.

Read-only and offline:

```powershell
npm run qa -- config --target leidos --tier stage
npm run qa -- auth --target leidos --tier stage
npm run qa -- smoke --target leidos --tier stage
npm run qa -- content --target leidos --tier stage --list
npm run qa -- publish --target leidos --tier stage --list
npm run qa -- report --target leidos --tier stage
```

Write-enabled: execute only after explicit approval and successful authentication, fixture, permission and workflow preflight.

```powershell
$env:DRUPAL_ENVIRONMENT = 'develop'
npm run qa -- content --target leidos --tier stage
# Stop and review seven successful Draft creations and persisted updates.
# Only after publication approval and scoped assignee configuration:
$env:DRUPAL_ALLOW_PUBLISH = 'true'
npm run qa -- publish --target leidos --tier stage
Remove-Item Env:DRUPAL_ALLOW_PUBLISH -ErrorAction SilentlyContinue
Remove-Item Env:DRUPAL_ENVIRONMENT -ErrorAction SilentlyContinue
npx playwright show-report artifacts/qa/leidos-stage/content
npx playwright show-report artifacts/qa/leidos-stage/publish
```

The two reviewed commands are the maintained complete creation/update + publication sequence. There is no automatic combined live-write handover command. If any save is ambiguous, inspect persisted state and stop. Publishing accepts only one complete matching seven-node source artifact with exact origin, QA titles and Draft states.

Additional maintained read-only console suite: `node scripts/console-scan.cjs --target stage --fast`. HTML: `artifacts/console-scan/stage/fast/report.html`.


### Benefits DEV

Local credential prefix: `BENEFITS_DEVELOPMENT`.

Read-only and offline:

```powershell
npm run qa -- config --target benefits --tier development
npm run qa -- auth --target benefits --tier development
npm run qa -- smoke --target benefits --tier development
npm run qa -- content --target benefits --tier development --list
npm run qa -- publish --target benefits --tier development --list
npm run qa -- report --target benefits --tier development
```

Write-enabled: execute only after explicit approval and successful authentication, fixture, permission and workflow preflight.

```powershell
$env:DRUPAL_ENVIRONMENT = 'develop'
npm run qa -- content --target benefits --tier development
# Stop and review seven successful Draft creations and persisted updates.
# Only after publication approval and scoped assignee configuration:
$env:DRUPAL_ALLOW_PUBLISH = 'true'
npm run qa -- publish --target benefits --tier development
Remove-Item Env:DRUPAL_ALLOW_PUBLISH -ErrorAction SilentlyContinue
Remove-Item Env:DRUPAL_ENVIRONMENT -ErrorAction SilentlyContinue
npx playwright show-report artifacts/qa/benefits-development/content
npx playwright show-report artifacts/qa/benefits-development/publish
```

The two reviewed commands are the maintained complete creation/update + publication sequence. There is no automatic combined live-write handover command. If any save is ambiguous, inspect persisted state and stop. Publishing accepts only one complete matching seven-node source artifact with exact origin, QA titles and Draft states.

Additional maintained read-only console suite: `node scripts/console-scan.cjs --target benefits --fast`. HTML: `artifacts/console-scan/benefits/fast/report.html`.


### Benefits STAGE

Local credential prefix: `BENEFITS_STAGE`.

Read-only and offline:

```powershell
npm run qa -- config --target benefits --tier stage
npm run qa -- auth --target benefits --tier stage
npm run qa -- smoke --target benefits --tier stage
npm run qa -- content --target benefits --tier stage --list
npm run qa -- publish --target benefits --tier stage --list
npm run qa -- report --target benefits --tier stage
```

Write-enabled: execute only after explicit approval and successful authentication, fixture, permission and workflow preflight.

```powershell
$env:DRUPAL_ENVIRONMENT = 'develop'
npm run qa -- content --target benefits --tier stage
# Stop and review seven successful Draft creations and persisted updates.
# Only after publication approval and scoped assignee configuration:
$env:DRUPAL_ALLOW_PUBLISH = 'true'
npm run qa -- publish --target benefits --tier stage
Remove-Item Env:DRUPAL_ALLOW_PUBLISH -ErrorAction SilentlyContinue
Remove-Item Env:DRUPAL_ENVIRONMENT -ErrorAction SilentlyContinue
npx playwright show-report artifacts/qa/benefits-stage/content
npx playwright show-report artifacts/qa/benefits-stage/publish
```

The two reviewed commands are the maintained complete creation/update + publication sequence. There is no automatic combined live-write handover command. If any save is ambiguous, inspect persisted state and stop. Publishing accepts only one complete matching seven-node source artifact with exact origin, QA titles and Draft states.

Additional maintained read-only console suite: `node scripts/console-scan.cjs --target benefits-stage --fast`. HTML: `artifacts/console-scan/benefits-stage/fast/report.html`.


### QTCM DEV

Local credential prefix: `QTCM_DEVELOPMENT`.

Read-only and offline:

```powershell
npm run qa -- config --target qtcm --tier development
npm run qa -- auth --target qtcm --tier development
npm run qa -- smoke --target qtcm --tier development
npm run qa -- content --target qtcm --tier development --list
npm run qa -- publish --target qtcm --tier development --list
npm run qa -- report --target qtcm --tier development
```

Write-enabled: execute only after explicit approval and successful authentication, fixture, permission and workflow preflight.

```powershell
$env:DRUPAL_ENVIRONMENT = 'develop'
npm run qa -- content --target qtcm --tier development
# Stop and review seven successful Draft creations and persisted updates.
# Only after publication approval and scoped assignee configuration:
$env:DRUPAL_ALLOW_PUBLISH = 'true'
npm run qa -- publish --target qtcm --tier development
Remove-Item Env:DRUPAL_ALLOW_PUBLISH -ErrorAction SilentlyContinue
Remove-Item Env:DRUPAL_ENVIRONMENT -ErrorAction SilentlyContinue
npx playwright show-report artifacts/qa/qtcm-development/content
npx playwright show-report artifacts/qa/qtcm-development/publish
```

The two reviewed commands are the maintained complete creation/update + publication sequence. There is no automatic combined live-write handover command. If any save is ambiguous, inspect persisted state and stop. Publishing accepts only one complete matching seven-node source artifact with exact origin, QA titles and Draft states.

Additional maintained read-only console suite: `node scripts/console-scan.cjs --target qtcm --fast`. HTML: `artifacts/console-scan/qtcm/fast/report.html`.


### QTCM STAGE

Local credential prefix: `QTCM_STAGE`.

Read-only and offline:

```powershell
npm run qa -- config --target qtcm --tier stage
npm run qa -- auth --target qtcm --tier stage
npm run qa -- smoke --target qtcm --tier stage
npm run qa -- content --target qtcm --tier stage --list
npm run qa -- publish --target qtcm --tier stage --list
npm run qa -- report --target qtcm --tier stage
```

Write-enabled: execute only after explicit approval and successful authentication, fixture, permission and workflow preflight.

```powershell
$env:DRUPAL_ENVIRONMENT = 'develop'
npm run qa -- content --target qtcm --tier stage
# Stop and review seven successful Draft creations and persisted updates.
# Only after publication approval and scoped assignee configuration:
$env:DRUPAL_ALLOW_PUBLISH = 'true'
npm run qa -- publish --target qtcm --tier stage
Remove-Item Env:DRUPAL_ALLOW_PUBLISH -ErrorAction SilentlyContinue
Remove-Item Env:DRUPAL_ENVIRONMENT -ErrorAction SilentlyContinue
npx playwright show-report artifacts/qa/qtcm-stage/content
npx playwright show-report artifacts/qa/qtcm-stage/publish
```

The two reviewed commands are the maintained complete creation/update + publication sequence. There is no automatic combined live-write handover command. If any save is ambiguous, inspect persisted state and stop. Publishing accepts only one complete matching seven-node source artifact with exact origin, QA titles and Draft states.

The separate console scanner has no QTCM STAGE target. Use smoke; never substitute QTCM DEV.


## VS Code tasks

Open the cloned repository folder. Choose **Terminal → Run Task**, then **QA: Install dependencies**, **QA: Install Chromium**, and **QA: Offline validation**. Choose **QA: config**, **QA: auth**, or **QA: smoke**, then select the website and exact tier from shared prompts. **QA: report** opens the selected smoke report. TypeScript has a separate task. Tasks use process arguments; no secret-bearing shell interpolation is required.

**QA: content** and **QA: publish** use the same prompts and require the existing authorization settings in private local `.env` or the inherited VS Code process environment. They do not enable writes automatically. Opening VS Code never launches a write task. CMS + stage fails safely. Equivalent integrated-terminal commands appear above.

## Suites, reports, and safety

- Default `npm test` can include writes. Do not use it as a smoke command.
- `npm run qa:offline`: TypeScript, maintained stage-unit tests using local mocks, and launcher negatives. No live Drupal operations.
- `npm run test:content-regression`: seven ordered existing CRUD tests; explicit selection and `DRUPAL_ENVIRONMENT=develop` required.
- `npm run test:publishing-regression`: exact successful seven-node source artifact, `DRUPAL_ALLOW_PUBLISH=true`, and scoped assignee required.
- Paragraph/component suites shown by `npm run` are write-enabled and may use existing QA fixture nodes. They are not generic six-environment tests. Obtain separate approval and prove exact node ownership.
- `npm run dev:regression` is a broad read-only three-DEV console/admin/Lighthouse orchestration, not minimal smoke. It requires separately scoped credentials for all three DEV sites and a passing preflight.
- `npm run console-scan:production -- --validate-only` validates only public Production origins. Production scanner commands remain read-only.
- `npm run security:audit` runs the local sanitized alternative audit. See `docs/HANDOVER-SECURITY.md` for scope and limitations.

Before write execution the launcher prints website, tier, exact origin, suite, mode and configuration-presence booleans. Unknown selections, origin conflicts, absent credentials and missing write/publication authorization fail closed. Exact-origin checks still reject Production, lookalikes, embedded credentials, alternate ports, paths, query strings and fragments.

Authenticated default/content/publishing recordings and automatic screenshots are disabled. Reports, credentials and session files stay ignored. Frontend screenshots must exclude sensitive UI. The launcher archives prior workflow HTML reports before execution; source manifests remain target/tier specific. Do not delete nodes or prior evidence as routine cleanup.

Bash write authorization: `export DRUPAL_ENVIRONMENT=develop`, then only after publication approval `export DRUPAL_ALLOW_PUBLISH=true`; finish with `unset DRUPAL_ENVIRONMENT DRUPAL_ALLOW_PUBLISH`. npm commands are unchanged.

## Handover validation limits

A clean checkout can validate configuration, discover all six environments, run offline tests and open a generated report without local credentials. Live authenticated smoke is BLOCKED until independently authorized scoped credentials are configured. Live content creation/publication is deliberately not executed during handover. Forms, media, permissions and template compatibility must be reconfirmed read-only before a newly approved write run. CMS authoring readiness is unverified.

See `docs/HANDOVER-SECURITY.md` for the sanitized audit, historical reference classification, ignore verification, negative tests and pre/post-push gate. A pattern scan does not guarantee absence of all secrets.

Offline report: `npm run qa:offline:report` opens the credential-free onboarding validation report.
