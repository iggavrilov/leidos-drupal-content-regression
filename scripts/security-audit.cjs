// Local-only fallback audit. Emits categories/paths/object IDs, never matched values.
const fs = require('node:fs'), path = require('node:path'), cp = require('node:child_process');
const root = path.resolve(__dirname, '..');
const output = path.resolve(root, process.env.SECURITY_AUDIT_OUTPUT || 'artifacts/security-audit/results.json');
const git = (...args) => cp.execFileSync('git', ['-C', root, ...args], { maxBuffer: 500 * 1024 * 1024, stdio: ['pipe', 'pipe', 'pipe'] });
const envPath = path.join(root, '.env');
const local = fs.existsSync(envPath) ? require('dotenv').parse(fs.readFileSync(envPath)) : {};
const secrets = Object.entries({ ...local, ...process.env }).filter(([name, value]) => /PASSWORD|TOKEN|SECRET|PRIVATE_KEY/.test(name) && value && value.length >= 6 && !/^<|fictional|fake-|example|placeholder/i.test(value)).map(([, value]) => value);
const findings = [], identities = [];
let scanned = 0, binaryOrLarge = 0;
function scan(body, file, scope, object) {
    const text = body.toString('utf8');
    scanned++;
    const categories = [];
    if (secrets.some(secret => text.includes(secret)))
        categories.push('exact-configured-secret');
    if (/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----[\r\n]/.test(text))
        categories.push('private-key');
    if (/(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{35,}|AKIA[A-Z0-9]{16}|sk_live_[A-Za-z0-9]{20,})/.test(text))
        categories.push('structured-access-key');
    if (/https?:\/\/[^\s/:@]+:[^\s/@]{6,}@/i.test(text) && !/(?:user:password|username:password|example|fake|invalid)/i.test(text))
        categories.push('credential-url-review');
    if (/(?:authorization|bearer)["'\s:=]+(?:Bearer\s+)?[A-Za-z0-9_+\/-]{32,}/i.test(text))
        categories.push('authorization-token-review');
    if (/"cookies"\s*:\s*\[\s*\{[\s\S]{0,1500}"value"\s*:\s*"[^"\s]{12,}"/.test(text))
        categories.push('browser-storage-review');
    for (const match of text.matchAll(/(?:password|passwd|api_key|access_token|refresh_token)\s*[:=]\s*["']([^"'\r\n]{6,})["']/gi)) {
        const value = match[1];
        if (/^[A-Za-z0-9!@#$%^&*_+=:./-]+$/.test(value) && !/(?:fake|fictional|dummy|fixture|example|placeholder|password|process|redacted|undefined)/i.test(value))
            categories.push('literal-credential-review');
    }
    if (/eyJ[A-Za-z0-9_-]{12,}\.eyJ[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}/.test(text))
        categories.push('jwt-review');
    if (/(?:Basic|Bearer)\s+[A-Za-z0-9+/=_-]{24,}/i.test(text)) categories.push('encoded-auth-header-review');
    if (/(?:S?SESS|PHPSESSID)[a-fA-F0-9]*=[A-Za-z0-9_%-]{20,}/.test(text)) categories.push('session-cookie-review');
    for (const match of text.matchAll(/^[A-Z0-9_]*(?:PASSWORD|TOKEN|SECRET|PRIVATE_KEY)[ \t]*=[ \t]*([^\r\n]+)/gm)) { const value=match[1].trim(); if (/^[A-Za-z0-9!@#$%^&*_+=:./-]{6,}$/.test(value) && !/(?:fake|fictional|dummy|fixture|example|placeholder|password|redacted|undefined)/i.test(value)) categories.push('unquoted-secret-assignment-review'); }
    for (const category of new Set(categories))
        findings.push({ scope, file, object, category });
    if (/igor\.gavrilov|C:[\\/]+Users[\\/]+Lenovo|[A-Za-z0-9._%+-]+@(?:leidos|gmail)\.com/i.test(text))
        identities.push({ scope, file, object, category: 'personal-workflow-identity-or-local-path-review' });
}
const tracked = git('ls-files', '-z').toString().split('\0').filter(Boolean);
const staged = git('diff', '--cached', '--name-only', '-z').toString().split('\0').filter(Boolean);
for (const file of staged) {
    try {
        scan(git('show', ':' + file), file, 'staged');
    }
    catch { }
}
function walk(dir) { for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', '.git'].includes(entry.name))
        continue;
    const absolute = path.join(dir, entry.name), file = path.relative(root, absolute).replaceAll('\\', '/');
    if (file.startsWith('artifacts/security-audit') || file.startsWith('artifacts/handover-20261208'))
        continue;
    if (entry.isDirectory()) {
        walk(absolute);
        continue;
    }
    if (/(^|\/)\.env(?:\.|$)/.test(file) && !file.endsWith('.env.example'))
        continue;
    const stat = fs.statSync(absolute);
    if (stat.size > 12 * 1024 * 1024) {
        binaryOrLarge++;
        continue;
    }
    const body = fs.readFileSync(absolute);
    if (body.includes(0)) {
        binaryOrLarge++;
        continue;
    }
    scan(body, file, tracked.includes(file) ? 'tracked-working' : 'untracked-or-generated');
} }
walk(root);
const objects = git('rev-list', '--objects', '--all').toString().trim().split('\n').filter(Boolean).map(line => { const space = line.indexOf(' '); return { id: space < 0 ? line : line.slice(0, space), file: space < 0 ? '' : line.slice(space + 1) }; });
const batch = cp.spawnSync('git', ['-C', root, 'cat-file', '--batch'], { input: objects.map(o => o.id).join('\n') + '\n', maxBuffer: 500 * 1024 * 1024 });
if (batch.status !== 0)
    throw Error('Git history scan could not complete.');
let offset = 0, textBlobs = 0;
for (const object of objects) {
    const end = batch.stdout.indexOf(10, offset), header = batch.stdout.subarray(offset, end).toString().split(' ');
    offset = end + 1;
    const size = Number(header[2]), body = batch.stdout.subarray(offset, offset + size);
    offset += size + 1;
    if (header[1] === 'commit' || header[1] === 'tag') {
        scan(body, '[Git ' + header[1] + ' metadata]', 'available-history-metadata', object.id);
    }
    if (header[1] === 'blob') {
        if (body.includes(0)) {
            binaryOrLarge++;
            continue;
        }
        textBlobs++;
        scan(body, object.file, 'available-history', object.id);
    }
}
const refs = git('for-each-ref', '--format=%(refname)').toString().trim().split('\n');
const result = { tool: 'Local alternative scanner (Gitleaks unavailable)', createdAt: new Date().toISOString(), scanned: { textFilesAndBlobs: scanned, historyObjects: objects.length, historyTextBlobs: textBlobs, stagedFiles: staged.length, trackedFiles: tracked.length, binaryOrLargeNotContentScanned: binaryOrLarge }, refs, findings, personalReferences: identities, limitations: ['Only reachable locally available refs including fetched remote-tracking refs, branches, tags and checkpoints; unreachable/deleted objects are not covered.', 'Exact configured-secret and structured-pattern detection is not proof that unknown low-entropy credentials are absent.', 'Binary screenshots and recordings are inventoried, not OCR scanned; do not commit generated artifacts.', 'Ignored local .env files are used only for in-memory comparisons and are never copied to reports or clones.', 'No external scanning service or permanent scanner dependency used.'] };
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(output, JSON.stringify(result, null, 2));
console.log(JSON.stringify({ result: findings.length ? 'REVIEW REQUIRED' : 'NO MATCHES IN SCANNED SCOPE', scanned: result.scanned, findings: findings.length, personalReferences: identities.length, report: path.relative(root, output) }));
if (findings.length)
    process.exitCode = 2;
