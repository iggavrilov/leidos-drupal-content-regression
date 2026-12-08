# Handover security and validation — 2026-12-08

## Scope and results before commit

The handover changes support explicit website/tier selection, isolated local credentials, local exact publishing identities, scoped media overrides, a shared launcher, VS Code tasks and onboarding documentation. No live Drupal create/update/publish/delete operations are authorized or executed during this validation.

| Security check | Result | Details |
|---|---|---|
| Tracked current files | No matches detected | Local exact-configured-secret and structured/literal-pattern scan |
| Staged contents | Mandatory pre-commit gate | Scanner reads index blobs separately; no blind staging |
| Unpushed commits | Initially none | HEAD matched fetched origin/main before this change |
| Available history | No matches detected | 477 reachable objects, 353 text blobs at initial scan; commit/tag metadata included in repeat audit |
| Real credentials in scanned current files/history | None detected | This is scoped detection, not a guarantee of absence |
| Personal authentication dependency | Removed | No generic credential fallback; no hardcoded personal publishing identity |
| Publishing assignee | Locally configurable per target/tier | Exact username, numeric ID, origin and pre-submit checks retained |
| Local .env | Ignored and preserved | Not copied, overwritten, deleted, staged or placed in clean clones |
| .env.example | Safe blank template | Includes seven isolated profiles, authorization, media and optional suite controls |
| Browser storage and artifacts | Ignored | Authentication storage, traces/zip, HAR, video, reports, screenshots under artifacts/test-results, temporary scripts |
| VS Code | Safe shared task file | No credentials; no folder-open write execution; personal settings ignored |
| Post-push snapshot | Verify after push | Actual local report records remote hash, fresh clone and repeated checks |

Gitleaks is not installed. `npm run security:audit` uses a local-only alternative scanner. It compares configured secret values in memory and detects structured access keys, private keys, JWTs, authorization tokens, credential URLs, literal credential candidates and browser-cookie storage patterns. It scans tracked/current/staged content, intended untracked files and reachable local/remote-tracking history. No external scanning service is used and no scanner dependency is installed.

Limitations: unknown low-entropy secrets may evade patterns; unreachable/deleted objects and inaccessible remote branches cannot be audited; binary files and screenshots are inventoried, not exhaustively OCR scanned. Generated artifacts and browser sessions are excluded from commits. The intentionally tracked QA fixture image is test data, not a session recording. No claim of complete repository security is made.

Historical personal references are classified separately from credentials. Old workflow configuration, guard fixtures, author metadata, checkpoint history and ignored execution evidence are historical identity references; they are not current authentication fallback. Maintained code uses scoped local identities and fictional unit-test identities. The scanner's detector literal and the configured GitHub repository-owner URL are necessary audit/repository references, not a Drupal authentication dependency. No real credential exposure was detected that would justify history rewriting or rotation. If a future scan identifies a real secret, stop pushing, rotate/revoke through an authorized owner, identify local versus remote exposure, and coordinate history cleanup separately. Never force-push automatically.

## Environment readiness

| Website | Environment | URL | Config validation | Test discovery | Read-only smoke | README commands | Status |
|---|---|---|---|---|---|---|---|
| Leidos | DEV | https://devv.leidos.com | PASS | PASS | BLOCKED | Verified discovery | Offline ready; own scoped credentials required |
| Leidos | STAGE | https://stage.leidos.com | PASS | PASS | BLOCKED | Verified discovery | Offline ready; own scoped credentials required |
| Benefits | DEV | https://benefits-dev.leidos.com | PASS | PASS | BLOCKED | Verified discovery | Offline ready; own scoped credentials required |
| Benefits | STAGE | https://benefits-stage.leidos.com | PASS | PASS | BLOCKED | Verified discovery | Offline ready; own scoped credentials required |
| QTCM | DEV | https://dev.qtcm.com | PASS | PASS | BLOCKED | Verified discovery | Offline ready; own scoped credentials required |
| QTCM | STAGE | https://stage.qtcm.com | PASS | PASS | BLOCKED | Verified discovery | Offline ready; own scoped credentials required |

All six selections discovered 1 authentication test, 3 smoke tests, 7 CRUD tests and 7 publishing tests. Live smoke preflight stopped before login because the new isolated profiles were not configured. The original local credential file was deliberately not migrated or copied. This is a configuration blocker, not an authentication rejection. CMS development is an additional configured read-only target; CMS stage is unsupported. Public Production console scanners are read-only and separate from Drupal authoring.

Offline validation passed: TypeScript, 143 Playwright tests using local mocks/configuration, 22 launcher tests, and 2 DEV orchestration safety tests. Negative coverage includes missing credentials, no generic/cross-environment fallback, invalid target/tier, origin conflicts, missing/invalid scoped assignee, exact identity mismatch, missing write/publication authorization, invalid/partial media overrides and ambiguous media selection. No deliberately incorrect password was sent to a live endpoint.

A fresh clone must repeat dependency installation, Chromium installation, typechecking, offline validation, all six configuration/discovery selections, task/template validation, missing-.env and blank-template blocking, report generation and local security audit. It must never receive the original .env or browser storage. Pre-push and post-push results are preserved locally under the ignored handover artifact directory, including exact commit hashes.

## New engineer execution

Use README's exact Quick Start and per-environment commands. Open the cloned root in VS Code, install dependencies and Chromium, copy the blank template, obtain authorized team credentials, configure only the selected prefix, validate offline, and run the read-only smoke. The integrated terminal and shared tasks use the same launcher. Writes require separate explicit approval, live fixture/permission preflight, `DRUPAL_ENVIRONMENT=develop`, and publishing additionally requires `DRUPAL_ALLOW_PUBLISH=true` plus a verified scoped assignee and a complete matching run artifact.

Environment switching requires no TypeScript edits. Local authorization settings must not be enabled casually or committed. No automatic combined live-write command is advertised; creation/update and publishing remain separate reviewed steps. Existing-node Paragraph suites require their own QA-node ownership review and are not universally ready on all sites. CMS authoring compatibility is unverified. QTCM STAGE has smoke and CRUD discovery, but no separate console-scanner target.

Open the generated offline report with `npm run qa:offline:report`. Reports are local evidence and are not committed. See README for workflow-specific reports.

Dependency installation additionally reported one low-severity transitive `minimatch` advisory (`npm audit`); no high or critical advisories were reported. No forced dependency upgrade was performed. This is distinct from the credential audit.
