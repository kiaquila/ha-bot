import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { classifyCodexSummaryComment as classifyReceipt, latestCodexCommentResult as selectSummary, isAcceptableCodexSummaryComment as accepts, classifyCodexNativeReview, latestCodexNativeReviewResult, latestCodexCommentResult } from '../scripts/ai-review-helpers.mjs';
import { shouldRouteAiReviewRerunEvent as routes, selectAiReviewRun, rerunAiReviewForPrHead, rerunEvidenceUpdatedAt } from '../scripts/ai-review-rerun.mjs';
const sha = '2667f79cd7676ff331730cabf661d38dbbcddb0d';
const before = '2026-10-15T10:00:00Z', after = '2026-10-15T10:01:00Z';
const bot = { login: 'chatgpt-codex-connector[bot]', type: 'Bot' };
const legacy = "Codex Review: Didn't find any major issues. :rocket:\n\n**Reviewed commit:** `2667f79cd7`";
const observed = JSON.parse(readFileSync(new URL('./fixtures/native-codex-review.json', import.meta.url), 'utf8'));
const receipt = observed.receipt;
const marker = { agent: 'codex', sha, requestedAt: before };
const comment = (body, extra = {}) => ({ id: 2, user: bot, body, created_at: after, ...extra });
function summary(code = {}, security = {}) {
  return '<!-- codex-pull-request-review-summary -->\n<!-- codex-review-state:v1 ' + JSON.stringify({
    code_review: { commit_sha: sha, has_any_findings: false, has_unresolved_findings: false, status: 'completed', ...code },
    security_review: { commit_sha: null, has_any_findings: null, has_unresolved_findings: null, status: null, ...security }
  }) + ' -->\n\n## Codex Review Summary\n\n| Review | Status | Commit | Review trigger |\n| 📝 **Code Review** | ✅ **Completed** <relative-time datetime="2026-10-15T10:01:00Z">2026-10-15T10:01:00Z</relative-time> | `2667f79` | Manual request |';
}
function detailsSummary(code = {}, security = {}) {
  const footer = observed.summary.slice(observed.summary.indexOf('<details>'));
  return summary(code, security)
    .replace('## Codex Review Summary', '<details>\n<summary><strong>Codex Review Summary</strong>: ✅ Completed</summary>') +
    `\n\n${footer}\n\n</details>`;
}
test('observed receipt, legacy and informational footer pass', () => {
  assert.equal(accepts(comment(observed.summary, { updated_at: "2026-10-15T21:49:23Z" }), sha, marker), true);
  for (const body of [legacy, receipt, receipt.replace(':rocket:', 'Keep it up!'), legacy + '\n' + observed.receipt.slice(observed.receipt.indexOf('<details>'))]) assert.equal(accepts(comment(body), sha, marker), true);
  const noSha = comment("Codex Review: Didn't find any major issues.");
  assert.equal(accepts(noSha, sha, marker), true); assert.equal(accepts(noSha, sha), false);
});
test('receipt rejects wrong/missing/ambiguous SHA, spoofing, malformed markers and conflicts', () => {
  for (const body of [receipt.replace('2667f79cd7', 'aaaaaaaaaa'), receipt.replace('2667f79cd7', sha.slice(0, 9)), receipt.split('\n\n**')[0], receipt + '\n**Reviewed commit:** `aaaaaaaaaa`', '<!-- codex-review-receipt:v1 -->\n' + receipt, receipt.replace('receipt:v1', 'receipt:v2'), receipt + '\nP2: blocker', receipt + '\nUnresolved issues.', receipt.replace("Didn't find any major issues.", 'Running.'), receipt.replace("Didn't find any major issues.", 'Found issues.')]) assert.equal(accepts(comment(body), sha, marker), false, body);
  assert.equal(accepts(comment(receipt, { user: { login: 'spoof[bot]' } }), sha, marker), false);
  assert.equal(accepts(comment(receipt), ''), false);
});
test('structured summary requires exact schema, full SHA, explicit verdict, completed state and matching row', () => {
  assert.equal(accepts(comment(summary()), sha, marker), true);
  for (const code of [{ commit_sha: sha.slice(0, 10) }, { commit_sha: 'a'.repeat(40) }, { commit_sha: null }, { status: 'in_progress' }, { status: 'failed' }, { status: null }, { has_any_findings: 'false' }, { has_any_findings: null }, { has_any_findings: true }, { has_unresolved_findings: true }, { extra: false }]) assert.equal(accepts(comment(summary(code)), sha, marker), false, JSON.stringify(code));
  for (const body of [summary().replace('"has_any_findings":false', '"has_any_findings":true,"has_any_findings":false'), summary().replace('"code_review":', '"other":'), summary().replace('"completed"', 'completed'), summary() + '\n<!-- codex-review-state:v1 {} -->', summary().replace('**Completed**', '**Running**'), summary().replace('`2667f79`', '`aaaaaaa`'), summary() + '\n[P1] Defect', summary() + '\n| Unexpected | Found major issues |', summary() + '\nFound unresolved issues.', summary().replace('**Completed**', '**Completed** Failed'), summary() + '\n<!-- codex-review-receipt:v1 -->']) assert.equal(accepts(comment(body), sha, marker), false, body);
  assert.equal(accepts(comment(summary({}, { has_any_findings: 'false' })), sha, marker), false);
  assert.equal(accepts(comment(summary({}, { commit_sha: [sha], has_any_findings: false, has_unresolved_findings: false, status: 'completed' })), sha, marker), false);
});
test('details summary accepts clean state and exposes resolved findings for gate corroboration', () => {
  assert.equal(accepts(comment(detailsSummary()), sha, marker), true);
  assert.equal(classifyReceipt(comment(detailsSummary({ has_any_findings: true })), sha, marker), 'resolved_findings');
  assert.equal(accepts(comment(detailsSummary({ has_any_findings: true })), sha, marker), false);
  assert.equal(accepts(comment(detailsSummary({ has_unresolved_findings: true })), sha, marker), false);
  assert.equal(accepts(comment(detailsSummary().replace(': ✅ Completed', ': Running')), sha, marker), false);
  assert.equal(classifyReceipt(comment(detailsSummary({ has_any_findings: true }).replaceAll(after, '2026-10-15T10:02:00Z'), { updated_at: after }), sha, marker), null);
  const security = { commit_sha: sha, has_any_findings: false, has_unresolved_findings: false, status: 'completed' };
  const missingSecurityClock = detailsSummary({ has_any_findings: true }, security).replace('\n\n<details> <summary>', '\n| 🔒 **Security Review** | ✅ **Completed** | `2667f79` | Manual request |\n\n<details> <summary>');
  assert.equal(classifyReceipt(comment(missingSecurityClock), sha, marker), null);
});
test('edited summary uses updated_at; newer negative/unfinished result overrides previous clean receipt', () => {
  const old = comment(receipt, { created_at: before });
  const edited = comment(summary(), { id: 1, created_at: '2026-10-14T10:00:00Z', updated_at: after });
  assert.equal(latestCodexCommentResult([old, edited], sha, marker), 'pass');
  assert.equal(latestCodexCommentResult([old, comment(receipt.replace('receipt:v1', 'receipt:v2'))], sha, marker), 'fail');
  assert.equal(latestCodexCommentResult([old, { ...edited, body: summary({ status: 'in_progress' }) }], sha, marker), 'pending');
  assert.equal(latestCodexCommentResult([old, { ...edited, body: summary({ has_any_findings: true, has_unresolved_findings: true }) }], sha, marker), 'fail');
  assert.equal(latestCodexCommentResult([comment(receipt), { ...edited, body: summary({ status: 'in_progress' }) }], sha, marker), 'pending');
});
test('formal reviews preserve P0-P2 severity and require exact commit_id', () => {
  const review = { id: 1, user: bot, commit_id: sha, state: 'COMMENTED' };
  assert.equal(classifyCodexNativeReview(review, [], sha), 'pass');
  for (const commit_id of [undefined, 'a'.repeat(40), sha.slice(0, 10)]) assert.equal(classifyCodexNativeReview({ ...review, commit_id }, [], sha), null);
  for (const body of ['P0', 'P1', 'P2', 'unknown']) assert.equal(classifyCodexNativeReview(review, [{ pull_request_review_id: 1, user: bot, body }], sha), 'fail');
  assert.equal(classifyCodexNativeReview(review, [{ pull_request_review_id: 1, user: bot, body: 'P3 advisory' }], sha), 'pass');
});
const workflow = readFileSync(new URL('../.github/workflows/ai-review-rerun.yml', import.meta.url), 'utf8');
const filter = workflow.match(/    if: \|\n([\s\S]*?)    runs-on:/)[1];
const workflowRoutes = (event, name = 'issue_comment') => new Function('github', 'startsWith', 'contains', `return (${filter});`)({ event_name: name, event }, (s, p) => s?.toLowerCase().startsWith(p.toLowerCase()), (s, p) => s?.toLowerCase().includes(p.toLowerCase()));
test('actual workflow filter and runtime router handle created/edited signals', () => {
  assert.match(workflow, /types: \[created, edited, deleted\]/); assert.match(workflow, /cancel-in-progress: false/);
  for (const action of ['created', 'edited']) for (const body of [legacy, '\n  ' + legacy, receipt, summary(), receipt.replace('receipt:v1', 'receipt:v2'), '<!-- codex-review-state:v2 {} -->']) {
    const event = { action, issue: { number: 1, pull_request: {} }, comment: comment(body) };
    assert.equal(workflowRoutes(event), true); assert.equal(routes(event), true);
    assert.equal(routes({ ...event, comment: comment(body, { user: { login: 'spoof[bot]', type: 'Bot' } }) }), false);
    assert.equal(routes({ ...event, issue: {} }), false); assert.equal(routes({ ...event, action: 'deleted' }), true);
    assert.equal(routes({ ...event, action: 'unsupported' }), false);
  }
  assert.equal(routes({ action: 'created', issue: { pull_request: {} }, comment: comment('👍 Completed') }), true);
  assert.equal(routes({ action: 'submitted', review: { user: bot } }), true);
  assert.equal(workflowRoutes({ review: { user: bot } }, 'pull_request_review'), true);
});
const run = (extra = {}) => ({ id: 10, event: 'pull_request', head_sha: sha, created_at: before, run_started_at: before, status: 'completed', conclusion: 'failure', ...extra });
test('newest current-head run wins over old failed runs', () => {
  assert.equal(selectAiReviewRun([run(), run({ id: 11, created_at: after, conclusion: 'success' })], sha).action, 'already_success');
  assert.equal(selectAiReviewRun([run({ head_sha: 'a'.repeat(40) })], sha).action, 'not_found');
  assert.equal(selectAiReviewRun([run(), run({ id: 11, conclusion: 'success' })], sha).action, 'already_success');
  assert.equal(selectAiReviewRun([run({ event: 'workflow_dispatch', conclusion: 'success' }), run({ id: 11, created_at: after, conclusion: 'skipped' })], sha).action, 'already_success');
  assert.equal(selectAiReviewRun([run({ id: 10, conclusion: 'success' }), run({ id: 11, created_at: after, event: 'workflow_dispatch' })], sha).run.id, 10);
});
async function requeue({ runs = [run()], move = false, evidenceUpdatedAt = after, waitMs = 5000 } = {}) {
  let time = 0, gets = 0, lists = 0, posts = 0;
  const result = await rerunAiReviewForPrHead({ token: 'fixture', repository: 'example/repo', headSha: sha, prNumber: 1, evidenceUpdatedAt, waitMs,
    now: () => time, sleep: async (ms) => { time += ms; },
    request: async (_token, _repo, path, options = {}) => {
      if (options.method === 'POST') { posts++; return null; }
      if (path.endsWith('/pulls/1')) { gets++; return { state: 'open', head: { sha: move && gets > 1 ? 'b'.repeat(40) : sha } }; }
      assert.doesNotMatch(path, /event=pull_request/);
      return { workflow_runs: [runs[Math.min(lists++, runs.length - 1)]] };
    }
  }); return { result, posts, lists };
}
test('rerun covers active/completed gate, deduplication, updated successful gate and push race', async () => {
  assert.equal((await requeue()).posts, 1);
  const manual = await requeue({ runs: [run({ event: 'workflow_dispatch', conclusion: 'success' })] });
  assert.equal(manual.posts, 1); assert.equal(manual.result.run.event, 'workflow_dispatch');
  const active = await requeue({ runs: [run({ status: 'in_progress' }), run()] }); assert.equal(active.posts, 1); assert.equal(active.lists, 2);
  assert.equal((await requeue({ move: true })).posts, 0); assert.equal((await requeue({ evidenceUpdatedAt: '2026-10-15T09:59:59Z' })).posts, 0);
  assert.equal((await requeue({ evidenceUpdatedAt: before })).posts, 1);
  assert.equal((await requeue({ evidenceUpdatedAt: before, runs: [run({ conclusion: 'success' })] })).posts, 1);
  assert.equal((await requeue({ evidenceUpdatedAt: null, runs: [run({ conclusion: 'success' })] })).posts, 1);
  assert.equal((await requeue({ runs: [run({ conclusion: 'success' })] })).posts, 1);
  await assert.rejects(requeue({ runs: [run({ status: 'in_progress' })], waitMs: 100 }), /bounded rerun wait expired/);
});
function gate(fixture = {}) {
  return spawnSync(process.execPath, ['--import', './tests/fixtures/ai-review-fetch.mjs', 'scripts/ai-review-gate.mjs'], { encoding: 'utf8', env: { ...process.env,
    GITHUB_TOKEN: 'fixture', GITHUB_REPOSITORY: 'example/repo', AI_REVIEW_PR_NUMBER: '1', AI_REVIEW_HEAD_SHA: sha, AI_REVIEW_AGENT: 'codex', AI_REVIEW_TRIGGER_MODE: 'skip', AI_REVIEW_WAIT_MS: '1', AI_REVIEW_POLL_MS: '1', AI_REVIEW_DEBOUNCE_MS: '0', AI_REVIEW_FIXTURE: JSON.stringify({ sha, receipt, ...fixture }) }
  });
}
test('actual gate CLI accepts receipt, legacy, edited summary and formal review', () => {
  for (const fixture of [{}, { body: legacy }, { body: summary(), edited: true }, { body: receipt, comments: [{ id: 3, user: bot, created_at: after, updated_at: after, body: detailsSummary({ has_any_findings: true }) }] }, { formal: true }, { formal: true, advisory: true }, { noSha: true }]) { const result = gate(fixture); assert.equal(result.status, 0, result.stderr + result.stdout); }
});
test('actual gate blocks stale/missing SHA, findings before new request, unresolved P3 and races', () => {
  const unresolvedSecurity = detailsSummary({}, { commit_sha: sha, has_any_findings: true, has_unresolved_findings: true, status: 'completed' });
  const cleanCodeOnly = detailsSummary();
  for (const fixture of [{ body: receipt.replace('2667f79cd7', 'aaaaaaaaaa') }, { noMarker: true }, { body: receipt.split('\n\n**')[0] }, { unresolved: true }, { unresolvedGraphqlBot: true }, { previousFailure: true }, { headRace: true }, { timelineRace: true }, { body: summary({ status: 'in_progress' }) }, { body: summary({ has_any_findings: true }) }, { body: detailsSummary({ has_any_findings: true }) }, { body: detailsSummary({ has_unresolved_findings: true }) }, { noSha: true, comments: [{ id: 3, user: bot, created_at: after, updated_at: after, body: detailsSummary({ has_any_findings: true }) }] }, { body: receipt, editedReceipt: true, extraBodies: [detailsSummary({ has_any_findings: true })] }, { body: receipt, timelineRace: true, extraBodies: [detailsSummary({ has_any_findings: true })] }, { body: receipt, comments: [{ id: 3, user: bot, created_at: '2026-10-15T10:02:00Z', updated_at: '2026-10-15T10:02:00Z', body: unresolvedSecurity }, { id: 4, user: bot, created_at: '2026-10-15T10:03:00Z', updated_at: '2026-10-15T10:03:00Z', body: cleanCodeOnly }] }, { body: summary({}, { commit_sha: sha, has_any_findings: true, has_unresolved_findings: true, status: 'completed' }) }, { spoof: true }, { graphqlError: true }, { missingFormalSha: true, body: 'Completed' }]) { const result = gate(fixture); assert.equal(result.status, 1, JSON.stringify(fixture) + result.stdout); }
});

test('actual manual runtime selection pins dispatch, checkout and PR head; ordinary events use main', async () => {
  const { mkdtempSync, rmSync, writeFileSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const yaml = readFileSync(new URL('../.github/workflows/ai-review.yml', import.meta.url), 'utf8');
  assert.match(yaml, /permissions:\n  contents: read\n  pull-requests: read\n  issues: read/);
  assert.doesNotMatch(yaml, /first_install|skip\|comment/);
  const block = yaml.match(/- name: Select reviewed gate runtime[\s\S]*?        run: \|\n([\s\S]*?)\n      - name:/)[1].replace(/^          /gm, '');
  const dir = mkdtempSync(join(tmpdir(), 'ha-bot-review-selection-'));
  try {
    writeFileSync(join(dir, 'git'), '#!/bin/sh\nif [ "$1" = rev-parse ]; then echo "$FIXTURE_CHECKOUT_SHA"; else exit "$FIXTURE_DIRTY"; fi\n', { mode: 0o700 });
    for (const [extra, expected] of [
      [{}, 0], [{ REVIEWED_GATE_SHA: '' }, 0], [{ EVENT_NAME: 'pull_request' }, 1],
      [{ CURRENT_HEAD_SHA: 'a'.repeat(40) }, 1], [{ GITHUB_SHA: 'a'.repeat(40) }, 1],
      [{ FIXTURE_CHECKOUT_SHA: 'a'.repeat(40) }, 1], [{ FIXTURE_DIRTY: '1' }, 1],
      [{ REVIEWED_GATE_SHA: '', GITHUB_SHA: 'a'.repeat(40) }, 1],
      [{ REVIEWED_GATE_SHA: sha.slice(0, 10) }, 1], [{ SELECTED_AGENT: 'claude' }, 1]
    ]) {
      const output = join(dir, 'output');
      writeFileSync(output, '');
      const result = spawnSync('bash', ['-c', block], { encoding: 'utf8', env: { ...process.env,
        PATH: `${dir}:${process.env.PATH}`, FIXTURE_CHECKOUT_SHA: sha, FIXTURE_DIRTY: '0',
        REVIEWED_GATE_SHA: sha, CURRENT_HEAD_SHA: sha, GITHUB_SHA: sha,
        EVENT_ACTION: '', REVIEW_LABEL: '', EVENT_HEAD_SHA: sha, PR_LABELS: '[]',
        EVENT_NAME: 'workflow_dispatch', SELECTED_AGENT: 'codex', GITHUB_OUTPUT: output, ...extra
      } });
      assert.equal(result.status, expected, JSON.stringify(extra) + result.stderr);
      if (expected === 0) assert.equal(readFileSync(output, 'utf8').trim(),
        extra.REVIEWED_GATE_SHA === '' ? 'script_dir=.gate-trusted/scripts' : 'script_dir=scripts');
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});


test('equal-time formal reviews prefer failure independently of API order or ID', () => {
  const positive = { id: 20, user: bot, commit_id: sha, state: 'APPROVED', submitted_at: after };
  const negative = { ...positive, id: 10, state: 'CHANGES_REQUESTED' };
  for (const reviews of [[positive, negative], [negative, positive]]) {
    assert.equal(latestCodexNativeReviewResult(reviews, [], sha), 'fail');
  }
  assert.equal(latestCodexNativeReviewResult([positive, { ...negative, submitted_at: undefined }], [], sha), 'fail');
  assert.equal(latestCodexNativeReviewResult([{ ...positive, submitted_at: undefined }], [], sha), null);
});


test('eligible labeled PR validation requires a writer and exact event, checkout and live SHA', async () => {
  const { mkdtempSync, rmSync, writeFileSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const yaml = readFileSync(new URL('../.github/workflows/ai-review.yml', import.meta.url), 'utf8');
  assert.match(yaml, /types: \[opened, synchronize, reopened, ready_for_review, labeled\]/);
  const condition = yaml.match(/    if: \|\n([\s\S]*?)    runs-on:/)[1];
  const eligible = (action, label, draft = false) => new Function('github', 'startsWith', `return (${condition});`)(
    { event_name: 'pull_request', event: { action, label: { name: label }, pull_request: { draft } } },
    (s, p) => s?.toLowerCase().startsWith(p.toLowerCase()));
  assert.equal(eligible('labeled', 'gate:' + sha), true);
  // Unrelated labels must run the real trusted gate: a skipped required job would count as success.
  assert.equal(eligible('labeled', 'unrelated'), true);
  assert.equal(eligible('labeled', 'gate:' + sha, true), false);
  assert.equal(eligible('synchronize', ''), true);
  const block = yaml.match(/- name: Select reviewed gate runtime[\s\S]*?        run: \|\n([\s\S]*?)\n      - name:/)[1].replace(/^          /gm, '');
  const dir = mkdtempSync(join(tmpdir(), 'ha-bot-labeled-gate-'));
  try {
    writeFileSync(join(dir, 'git'), '#!/bin/sh\nif [ "$1" = rev-parse ]; then echo "$FIXTURE_CHECKOUT_SHA"; else exit "$FIXTURE_DIRTY"; fi\n', { mode: 0o700 });
    writeFileSync(join(dir, 'gh'), '#!/bin/sh\necho "$*" >> "$FIXTURE_GH_LOG"\ncase "$*" in *\"/events?\"*) echo "$FIXTURE_LABEL_EVENTS";; *) echo "$FIXTURE_PERMISSION";; esac\n', { mode: 0o700 });
    for (const [extra, expected, script] of [
      [{}, 0, 'scripts'], [{ FIXTURE_PERMISSION: 'write' }, 0, 'scripts'],
      [{ FIXTURE_PERMISSION: 'read' }, 1], [{ FIXTURE_PERMISSION: 'triage' }, 1],
      [{ FIXTURE_PERMISSION: '' }, 1], [{ FIXTURE_LABEL_ACTOR: '' }, 1],
      [{ GITHUB_ACTOR: 'read-only-trigger' }, 0, 'scripts'], [{ REVIEW_LABEL: 'gate:' + sha.slice(0, 10) }, 1],
      [{ REVIEW_LABEL: 'gate:' + 'a'.repeat(40) }, 1], [{ EVENT_HEAD_SHA: 'a'.repeat(40) }, 1],
      [{ CURRENT_HEAD_SHA: 'a'.repeat(40) }, 1], [{ FIXTURE_CHECKOUT_SHA: 'a'.repeat(40) }, 1],
      [{ FIXTURE_DIRTY: '1' }, 1], [{ SELECTED_AGENT: 'claude' }, 1],
      [{ EVENT_ACTION: 'synchronize', REVIEW_LABEL: 'gate:' + sha }, 0, 'scripts'],
      [{ EVENT_ACTION: 'reopened' }, 0, 'scripts'], [{ EVENT_ACTION: 'ready_for_review' }, 0, 'scripts'],
      [{ REVIEW_LABEL: 'unrelated' }, 0, 'scripts'],
      [{ REVIEW_LABEL: 'unrelated', PR_LABELS: '[]' }, 0, '.gate-trusted/scripts'],
      [{ EVENT_ACTION: 'synchronize', EVENT_HEAD_SHA: 'a'.repeat(40), CURRENT_HEAD_SHA: 'a'.repeat(40), FIXTURE_CHECKOUT_SHA: 'a'.repeat(40) }, 0, '.gate-trusted/scripts']
    ]) {
      const output = join(dir, 'output'); writeFileSync(output, '');
      const result = spawnSync('bash', ['-c', block], { encoding: 'utf8', env: { ...process.env,
        PATH: `${dir}:${process.env.PATH}`, FIXTURE_CHECKOUT_SHA: sha, FIXTURE_DIRTY: '0', FIXTURE_PERMISSION: 'admin',
        FIXTURE_LABEL_EVENTS: JSON.stringify([[{ event: 'labeled', label: { name: 'gate:' + sha }, actor: { login: extra.FIXTURE_LABEL_ACTOR ?? 'writer' } }]]), FIXTURE_GH_LOG: join(dir, 'gh-log'), PR_NUMBER: '1',
        REVIEWED_GATE_SHA: '', CURRENT_HEAD_SHA: sha, GITHUB_SHA: 'b'.repeat(40), EVENT_HEAD_SHA: sha,
        EVENT_NAME: 'pull_request', EVENT_ACTION: 'labeled', REVIEW_LABEL: 'gate:' + sha, PR_LABELS: JSON.stringify(['gate:' + sha]),
        GITHUB_REPOSITORY: 'example/repo', GITHUB_ACTOR: 'writer', SELECTED_AGENT: 'codex', GITHUB_OUTPUT: output, ...extra
      } });
      assert.equal(result.status, expected, JSON.stringify(extra) + result.stderr);
      if (expected === 0) assert.equal(readFileSync(output, 'utf8').trim(), 'script_dir=' + script);
      if (extra.GITHUB_ACTOR) {
        assert.match(readFileSync(join(dir, 'gh-log'), 'utf8'), /collaborators\/writer\/permission/);
        assert.doesNotMatch(readFileSync(join(dir, 'gh-log'), 'utf8'), /collaborators\/read-only-trigger/);
      }
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('pre-merge rollout watcher requeues real PR gates on edited evidence and thread changes', async () => {
  const { watchRolloutReview } = await import('../scripts/ai-review-rollout-watch.mjs');
  async function watch({ changed = true, threadChange = false, move = false, missingRun = false, apiError = false, gateComments = false } = {}) {
    let tick = 0;
    const posts = [];
    await watchRolloutReview({ repository: 'example/repo', prNumber: 1, headSha: sha,
      now: () => tick * 1000, sleep: async () => { tick++; }, log: () => {}, maxMs: 10000,
      request: async (_token, _repo, path, options = {}) => {
        if (apiError) throw new Error('GitHub unavailable');
        if (path === '/graphql') return { data: { repository: { pullRequest: { reviewThreads: {
          pageInfo: { hasNextPage: false }, nodes: [{ id: 'thread', isResolved: !threadChange || tick === 0 }]
        } } } } };
        if (options.method === 'POST') { posts.push(path); return null; }
        if (path.endsWith('/pulls/1')) return { state: tick >= 2 ? 'closed' : 'open', merged: tick >= 2,
          head: { sha: move && tick > 0 ? 'a'.repeat(40) : sha } };
        if (path.includes('/actions/workflows/')) return { workflow_runs: missingRun ? [] : [run({ conclusion: 'success' })] };
        if (path.includes('/issues/1/comments')) return [{ id: 1, user: bot, body: changed && tick > 0 ? summary({ status: 'in_progress' }) : summary() }, ...(gateComments && tick > 0 ? [{ id: 2, user: { login: 'github-actions[bot]' }, body: 'AI Review gate failed.' }] : [])];
        return [];
      }
    });
    return posts;
  }
  assert.deepEqual(await watch(), ['/repos/example/repo/actions/runs/10/rerun']);
  assert.deepEqual(await watch({ changed: false }), []);
  assert.deepEqual(await watch({ changed: false, gateComments: true }), []);
  assert.deepEqual(await watch({ changed: false, threadChange: true }), ['/repos/example/repo/actions/runs/10/rerun']);
  await assert.rejects(watch({ move: true }), /head moved/);
  await assert.rejects(watch({ missingRun: true }), /could not invalidate/);
  await assert.rejects(watch({ apiError: true }), /GitHub unavailable/);
});

test('marker-removing edits route from the old body and cannot hide behind previous success', () => {
  for (const from of [receipt, summary(), '<!-- codex-review-state:v2 {} -->']) {
    const event = { action: 'edited', issue: { pull_request: {} }, comment: comment(''), changes: { body: { from } } };
    assert.equal(workflowRoutes(event), true); assert.equal(routes(event), true);
    assert.equal(routes({ ...event, comment: comment('', { user: { login: 'spoof[bot]' } }) }), false);
  }
  assert.equal(latestCodexCommentResult([comment(receipt, { updated_at: before }), comment('')], sha, marker), 'pending');
  const result = gate({ formal: true, formalSubmittedAt: '2026-10-15T10:00:30Z', body: '', edited: true });
  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.doesNotMatch(workflow, /first-install|script_dir=scripts/);
});


test('formal review edits and dismissals requeue without the original submission timestamp', () => {
  assert.match(workflow, /types: \[submitted, edited, dismissed\]/);
  for (const action of ['submitted', 'edited', 'dismissed']) {
    const event = { action, review: { user: bot, submitted_at: before } };
    assert.equal(workflowRoutes(event, 'pull_request_review'), true);
    assert.equal(routes(event), true);
    assert.equal(rerunEvidenceUpdatedAt(event), action === 'submitted' ? before : null);
    assert.equal(routes({ ...event, review: { ...event.review, user: { login: 'spoof[bot]' } } }), false);
  }
  const approval = { id: 1, user: bot, commit_id: sha, state: 'APPROVED', submitted_at: after };
  assert.equal(classifyCodexNativeReview({ ...approval, state: 'DISMISSED' }, [], sha), 'fail');
  assert.equal(classifyCodexNativeReview(approval, [{ pull_request_review_id: 1, user: bot, body: '[P1] defect' }], sha), 'fail');
  assert.equal(latestCodexNativeReviewResult([{ ...approval, id: 2 }, { ...approval, body: '[P1] edited old review', submitted_at: before }], [], sha), 'fail');
});


test('inline review mutations route and all blocking priority mentions are preserved', () => {
  for (const action of ['created', 'edited', 'deleted']) {
    const event = { action, pull_request: { number: 1 }, comment: { ...comment('[P3] advisory'), updated_at: after } };
    assert.equal(workflowRoutes(event, 'pull_request_review_comment'), true);
    assert.equal(routes(event), true);
    assert.equal(rerunEvidenceUpdatedAt(event), action === 'created' ? after : null);
    assert.equal(routes({ ...event, comment: comment('', { user: { login: 'spoof[bot]' } }) }), false);
  }
  const review = { id: 1, user: bot, commit_id: sha, state: 'COMMENTED' };
  assert.equal(classifyCodexNativeReview(review, [{ pull_request_review_id: 1, user: bot, body: '[P3] advisory with P1 blocker' }], sha), 'fail');
});


test('all new trusted Codex top-level comments route consistently with pending classification', () => {
  for (const body of ['', 'Unrecognized format', '<!-- CODEX-REVIEW-RECEIPT:v2 -->']) {
    const event = { action: 'created', issue: { pull_request: {} }, comment: comment(body) };
    assert.equal(workflowRoutes(event), true); assert.equal(routes(event), true);
    assert.equal(routes({ ...event, action: 'deleted' }), true);
    assert.equal(rerunEvidenceUpdatedAt({ ...event, action: 'deleted' }), null);
    assert.equal(latestCodexCommentResult([comment(receipt, { updated_at: before }), event.comment], sha, marker), 'pending');
  }
  assert.equal(routes({ action: 'created', issue: { pull_request: {} }, comment: comment('AI Review gate failed.', { user: { login: 'github-actions[bot]' } }) }), false);
});


test("unseen closings require an authoritative later structured verdict", () => {
  const head = '2667f79cd7676ff331730cabf661d38dbbcddb0d';
  const trusted = { login: 'chatgpt-codex-connector[bot]' };
  const request = { agent: 'codex', sha: head, requestedAt: '2026-10-15T01:00:00Z' };
  const make = (body, timestamp = '2026-10-15T02:00:00Z') => ({ id: 7, user: trusted, body, created_at: timestamp, updated_at: timestamp });
  for (const closing of ['May your coffee stay warm.', 'Authentication leaks credentials.', 'The deployment deletes all customer data.']) {
    const unknown = make(`<!-- codex-review-receipt:v1 -->\nCodex Review: Didn't find any major issues. ${closing}\n\n**Reviewed commit:** \`${head}\``);
    assert.notEqual(classifyReceipt(unknown, head, request), 'pass', closing);
    const clean = make(summary().replaceAll('2026-10-15T10:01:00Z', '2026-10-15T03:00:00Z').replaceAll('2026-10-15T02:00:00Z', '2026-10-15T03:00:00Z'), '2026-10-15T03:00:00Z');
    assert.equal(selectSummary([unknown, clean], head, request), 'pass');
    assert.notEqual(selectSummary([clean, { ...unknown, updated_at: '2026-10-15T04:00:00Z' }], head, request), 'pass');
  }
  const clean = make(summary().replaceAll('2026-10-15T10:01:00Z', '2026-10-15T03:00:00Z').replaceAll('2026-10-15T02:00:00Z', '2026-10-15T03:00:00Z'), '2026-10-15T03:00:00Z');
  for (const invalid of [
    summary({ status: 'in_progress' }), summary({ has_any_findings: true }),
    summary({ has_unresolved_findings: true }), summary({ commit_sha: 'a'.repeat(40) }),
    summary().replace('"has_any_findings":false', '"has_any_findings":true,"has_any_findings":false'),
    summary() + '\n<!-- codex-review-state:v1 {} -->', summary().replace('state:v1', 'state:v2'),
    summary() + '\nFound unresolved issues.'
  ]) assert.notEqual(selectSummary([clean, make(invalid, '2026-10-15T04:00:00Z')], head, request), 'pass', invalid);
});


test('actual gate requires newer structured authority and rejects late invalidation', () => {
  const unknown = receipt.replace(':rocket:', 'May your coffee stay warm.');
  for (const fixture of [{ body: unknown, extraBodies: [summary().replaceAll('2026-10-15T10:01:00Z', '2026-10-15T10:03:00Z')] }]) {
    const result = gate(fixture); assert.equal(result.status, 0, result.stderr);
  }
  for (const body of [unknown, summary({ status: 'in_progress' }), summary({ has_any_findings: true }),
    summary({}, { commit_sha: sha, has_any_findings: false, has_unresolved_findings: false, status: 'running' })]) {
    const result = gate({ body: summary(), extraBodies: [unknown, body] }); assert.equal(result.status, 1, result.stdout);
  }
});


test("security-only edits cannot refresh or reorder old code completion", () => {
  const head = '2667f79cd7676ff331730cabf661d38dbbcddb0d';
  const user = { login: 'chatgpt-codex-connector[bot]' };
  const request = { agent: 'codex', sha: head, requestedAt: '2026-10-15T01:00:00Z' };
  const dated = (body, updated_at) => ({ user, body, created_at: '2026-10-15T00:00:00Z', updated_at });
  const codeAt = (time) => summary().replace(/datetime="[^"]+">[^<]+<\/relative-time>/g, `datetime="${time}">${time}</relative-time>`);
  const unknown = dated(`<!-- codex-review-receipt:v1 -->\nCodex Review: Didn't find any major issues. Needs work.\n\n**Reviewed commit:** \`${head}\``, '2026-10-15T02:30:00Z');
  const edited = dated(codeAt('2026-10-15T02:00:00Z'), '2026-10-15T03:00:00Z');
  assert.equal(selectSummary([unknown, edited], head, request), 'pending');
  const sameSecond = dated(codeAt('2026-10-15T02:30:00.070Z'), '2026-10-15T03:00:00Z');
  assert.equal(selectSummary([unknown, sameSecond], head, request), 'pending');
  assert.notEqual(classifyReceipt(dated(codeAt('2026-10-15T01:00:00.070Z'), '2026-10-15T03:00:00Z'), head, request), 'pass');
  assert.notEqual(classifyReceipt(dated(codeAt('2026-10-15T01:00:00Z'), '2026-10-15T03:00:00Z'), head, request), 'pass');
  assert.notEqual(classifyReceipt(dated(codeAt('2026-10-15T00:30:00Z'), '2026-10-15T03:00:00Z'), head, request), 'pass');
  assert.notEqual(classifyReceipt(dated(codeAt('2026-10-15T04:00:00Z'), '2026-10-15T03:00:00Z'), head, request), 'pass');
  assert.equal(selectSummary([unknown, dated(codeAt('2026-10-15T02:45:00Z'), '2026-10-15T03:00:00Z')], head, request), 'pass');
  assert.notEqual(classifyReceipt(dated(codeAt('2026-10-15T02:00:00Z').replace(/<relative-time[^>]+>[^<]+<\/relative-time>/, ''), '2026-10-15T03:00:00Z'), head, request), 'pass');
});


test('editing a static clean receipt cannot renew or reorder its approval', () => {
  const positive = comment(receipt, { created_at: '2026-10-15T10:01:00Z', updated_at: '2026-10-15T10:03:00Z' });
  const pending = comment(summary({ status: 'in_progress' }), { created_at: '2026-10-15T10:02:00Z', updated_at: '2026-10-15T10:02:00Z' });
  assert.equal(latestCodexCommentResult([positive, pending], sha, marker), 'pending');
  assert.notEqual(latestCodexCommentResult([comment(receipt, { created_at: '2026-10-15T09:00:00Z', updated_at: '2026-10-15T10:03:00Z' })], sha, marker), 'pass');
});


test('new review requests can supersede historical prose failures and stale positive edits', () => {
  const oldFailure = comment('Codex Review: Found issues.', { created_at: '2026-10-15T09:00:00Z', updated_at: '2026-10-15T09:00:00Z' });
  const stale = comment(receipt, { created_at: '2026-10-15T09:00:00Z', updated_at: '2026-10-15T10:03:00Z' });
  const fresh = comment(receipt, { created_at: '2026-10-15T10:02:00Z', updated_at: '2026-10-15T10:02:00Z' });
  assert.equal(latestCodexCommentResult([oldFailure, fresh], sha, marker), 'pass');
  assert.equal(latestCodexCommentResult([stale, fresh], sha, marker), 'pass');
});


test('formal review ordering uses code completion rather than security edit time', () => {
  const oldCode = comment(summary(), { created_at: '2026-10-15T10:01:00Z', updated_at: '2026-10-15T10:05:00Z' });
  const unknown = comment(receipt.replace(' :rocket:', ' Needs work.'), { created_at: '2026-10-15T10:03:00Z', updated_at: '2026-10-15T10:03:00Z' });
  const result = gate({ body: oldCode.body, comments: [oldCode, unknown], formal: true, formalSubmittedAt: '2026-10-15T10:04:00Z' });
  assert.equal(result.status, 0, result.stdout + result.stderr);
});


test('stale clean legacy edit cannot overtake current approval', () => {
  const stale = comment("Codex Review: Didn't find any major issues.", { created_at: '2026-10-15T09:00:00Z', updated_at: '2026-10-15T10:03:00Z' });
  const fresh = comment(receipt, { created_at: '2026-10-15T10:02:00Z', updated_at: '2026-10-15T10:02:00Z' });
  assert.equal(latestCodexCommentResult([stale, fresh], sha, marker), 'pass');
  const result = gate({ body: fresh.body, comments: [stale] });
  assert.equal(result.status, 0, result.stdout + result.stderr);
});


test('historical security findings require newer explicit clean security state', () => {
  const security = { commit_sha: sha, has_any_findings: true, has_unresolved_findings: true, status: 'completed' };
  const old = comment(summary({}, security), { created_at: '2026-10-15T09:00:00Z', updated_at: '2026-10-15T09:00:00Z' });
  assert.notEqual(gate({ body: '', comments: [old], formal: true }).status, 0);
  const cleanBody = summary({}, { ...security, has_any_findings: false, has_unresolved_findings: false })
    .replaceAll('2026-10-15T10:01:00Z', '2026-10-15T10:05:00Z') + '\n| 🔒 **Security Review** | ✅ **Completed** <relative-time datetime="2026-10-15T10:05:00Z">2026-10-15T10:05:00Z</relative-time> | `2667f79` | Manual request |';
  const clean = comment(cleanBody, { created_at: '2026-10-15T10:05:00Z', updated_at: '2026-10-15T10:05:00Z' });
  assert.equal(gate({ body: '', comments: [old, clean] }).status, 0);
  const staleSecurity = { ...clean, body: clean.body.split('\n').map((line) => line.includes('**Security Review**') ? line.replaceAll('2026-10-15T10:05:00Z', '2026-10-15T09:00:00Z') : line).join('\n') };
  assert.notEqual(gate({ body: '', comments: [old, staleSecurity], formal: true }).status, 0);
  const missingTime = { ...clean, body: clean.body.split('\n').map((line) => line.includes('**Security Review**') ? line.replace(/ <relative-time[^>]+>[^<]+<\/relative-time>/, '') : line).join('\n') };
  assert.notEqual(gate({ body: '', comments: [old, missingTime], formal: true }).status, 0);
  for (const body of [old.body.replaceAll(sha, 'a'.repeat(40)), old.body.replace('"has_any_findings":true', '"has_any_findings":true,"has_any_findings":false')]) {
    assert.equal(gate({ body: '', comments: [{ ...old, body }], formal: true }).status, 0);
  }
});


test('security-only edits do not refresh a canonical typed finding clock', () => {
  const old = comment(summary({ has_any_findings: true }).replaceAll('2026-10-15T10:01:00Z', '2026-10-15T09:00:00Z'), { created_at: '2026-10-15T09:00:00Z', updated_at: '2026-10-15T10:05:00Z' });
  const clean = comment(summary().replaceAll('2026-10-15T10:01:00Z', '2026-10-15T10:04:00Z'), { created_at: '2026-10-15T10:04:00Z', updated_at: '2026-10-15T10:04:00Z' });
  assert.equal(gate({ body: '', comments: [old, clean] }).status, 0);
});


test('security finding completion survives unrelated newer code/comment edits', () => {
  const sec = { commit_sha: sha, has_any_findings: true, has_unresolved_findings: true, status: 'completed' };
  const securityRow = (time) => '\n| 🔒 **Security Review** | ✅ **Completed** <relative-time datetime="' + time + '">' + time + '</relative-time> | `2667f79` | Manual request |';
  const old = comment(summary({}, sec).replaceAll('2026-10-15T10:01:00Z', '2026-10-15T10:05:00Z') + securityRow('2026-10-15T09:00:00Z'), { created_at: '2026-10-15T09:00:00Z', updated_at: '2026-10-15T10:05:00Z' });
  const clean = comment(summary({}, { ...sec, has_any_findings: false, has_unresolved_findings: false }).replaceAll('2026-10-15T10:01:00Z', '2026-10-15T10:04:00Z') + securityRow('2026-10-15T10:04:00Z'), { created_at: '2026-10-15T10:04:00Z', updated_at: '2026-10-15T10:04:00Z' });
  assert.equal(gate({ body: '', comments: [old, clean] }).status, 0);
});


test('running section edit retains observation timestamp after code finding clearance', () => {
  const old = comment(summary({ has_any_findings: true }, { commit_sha: sha, status: 'in_progress', has_any_findings: false, has_unresolved_findings: false }).replaceAll('2026-10-15T10:01:00Z', '2026-10-15T09:00:00Z'), { created_at: '2026-10-15T09:00:00Z', updated_at: '2026-10-15T10:05:00Z' });
  const clean = comment(summary().replaceAll('2026-10-15T10:01:00Z', '2026-10-15T10:04:00Z'), { created_at: '2026-10-15T10:04:00Z', updated_at: '2026-10-15T10:04:00Z' });
  assert.notEqual(gate({ body: '', comments: [old, clean] }).status, 0);
});


test('historically resolved typed finding stays resolved across repeated requests', () => {
  const old = comment(summary({ has_any_findings: true }).replaceAll('2026-10-15T10:01:00Z', '2026-10-15T08:00:00Z'), { created_at: '2026-10-15T08:00:00Z', updated_at: '2026-10-15T08:00:00Z' });
  const clean = comment(summary().replaceAll('2026-10-15T10:01:00Z', '2026-10-15T09:00:00Z'), { created_at: '2026-10-15T09:00:00Z', updated_at: '2026-10-15T09:00:00Z' });
  assert.equal(gate({ body: '', comments: [old, clean], formal: true }).status, 0);
});


test('historical code resolution is section-local with unrelated running security', () => {
  const old = comment(summary({ has_any_findings: true }).replaceAll('2026-10-15T10:01:00Z', '2026-10-15T08:00:00Z'), { created_at: '2026-10-15T08:00:00Z', updated_at: '2026-10-15T08:00:00Z' });
  const clear = comment((summary({}, { commit_sha: sha, status: 'in_progress', has_any_findings: false, has_unresolved_findings: false }).replaceAll('2026-10-15T10:01:00Z', '2026-10-15T09:00:00Z') + '\n| 🔒 **Security Review** | 🔄 **Running** since <relative-time datetime="2026-10-15T09:00:00Z">2026-10-15T09:00:00Z</relative-time> | `' + sha.slice(0, 7) + '` | Manual request |'), { created_at: '2026-10-15T09:00:00Z', updated_at: '2026-10-15T09:00:00Z' });
  assert.equal(gate({ body: '', comments: [old, clear], formal: true }).status, 0);
});


test('contradictory historical section clear cannot resolve a typed finding', () => {
  const old = comment(summary({ has_any_findings: true }).replaceAll('2026-10-15T10:01:00Z', '2026-10-15T08:00:00Z'), { created_at: '2026-10-15T08:00:00Z', updated_at: '2026-10-15T08:00:00Z' });
  for (const extra of ['Found P1 issues.', 'Security review failed.']) {
    const clear = comment(summary().replaceAll('2026-10-15T10:01:00Z', '2026-10-15T09:00:00Z') + '\n' + extra, { created_at: '2026-10-15T09:00:00Z', updated_at: '2026-10-15T09:00:00Z' });
    assert.notEqual(gate({ body: '', comments: [old, clear], formal: true }).status, 0);
  }
});


test('mismatched visible finding head cannot lend an old clearance clock', () => {
  const old = comment(summary({ has_any_findings: true }).replaceAll('2026-10-15T10:01:00Z', '2026-10-15T09:00:00Z').replaceAll('`' + sha.slice(0, 7) + '`', '`aaaaaaa`'), { created_at: '2026-10-15T09:00:00Z', updated_at: '2026-10-15T10:05:00Z' });
  const clean = comment(summary().replaceAll('2026-10-15T10:01:00Z', '2026-10-15T10:04:00Z'), { created_at: '2026-10-15T10:04:00Z', updated_at: '2026-10-15T10:04:00Z' });
  assert.notEqual(gate({ body: '', comments: [old, clean] }).status, 0);
});


test('security-only completed finding keeps its canonical clock after clearance', () => {
  const absent = { commit_sha: null, status: null, has_any_findings: null, has_unresolved_findings: null };
  const sec = { commit_sha: sha, status: 'completed', has_any_findings: false, has_unresolved_findings: false };
  const row = (time) => '\n| 🔒 **Security Review** | ✅ **Completed** <relative-time datetime="' + time + '">' + time + '</relative-time> | `' + sha.slice(0, 7) + '` | Manual request |';
  const old = comment(summary(absent, { ...sec, has_any_findings: true }).replace(/\n\| 📝[^\n]*/, '') + row('2026-10-15T09:00:00Z'), { created_at: '2026-10-15T09:00:00Z', updated_at: '2026-10-15T10:05:00Z' });
  const clear = comment(summary({}, sec) + row('2026-10-15T10:01:00Z'));
  assert.equal(gate({ body: summary(), comments: [old, clear], formal: true }).status, 0);
});


test('historical typed findings survive multiline JSON and unrelated HTML comments', () => {
  const body = summary({ has_any_findings: true });
  const multiline = body.replace(/(<!-- codex-review-state:v1 )(.*?)( -->)/, (_, prefix, json, suffix) => prefix + JSON.stringify(JSON.parse(json), null, 2) + suffix);
  for (const variant of [multiline, body.replace('<!-- codex-review-state:', '<!-- TODO -->\n<!-- codex-review-state:')]) {
    const old = comment(variant.replaceAll('2026-10-15T10:01:00Z', '2026-10-15T09:00:00Z'), { created_at: '2026-10-15T09:00:00Z', updated_at: '2026-10-15T09:00:00Z' });
    assert.notEqual(gate({ body: '', comments: [old], formal: true }).status, 0);
  }
});


test('canonical later security clear retires mismatched finding rendering', () => {
  const sec = { commit_sha: sha, status: 'completed', has_any_findings: false, has_unresolved_findings: false };
  const row = (time, short = sha.slice(0, 7)) => '\n| 🔒 **Security Review** | ✅ **Completed** <relative-time datetime="' + time + '">' + time + '</relative-time> | `' + short + '` | Manual request |';
  const old = comment(summary({}, { ...sec, has_any_findings: true }) + row('2026-10-15T10:01:00Z', 'aaaaaaa'), { updated_at: '2026-10-15T10:02:00Z' });
  const clear = comment(summary({}, sec).replaceAll('2026-10-15T10:01:00Z', '2026-10-15T10:01:30Z') + row('2026-10-15T10:03:00Z'), { updated_at: '2026-10-15T10:03:00Z' });
  const outcome = gate({ body: '', comments: [old, clear] }); assert.equal(outcome.status, 0, outcome.stdout + outcome.stderr);
});


test('invalid completed companion retains newer observation after finding resolution', () => {
  const sec = { commit_sha: 'a'.repeat(40), status: 'completed', has_any_findings: false, has_unresolved_findings: false };
  const row = '\n| 🔒 **Security Review** | ✅ **Completed** <relative-time datetime="2026-10-15T10:05:00Z">2026-10-15T10:05:00Z</relative-time> | `2667f79` | Manual request |';
  const old = comment(summary({ has_any_findings: true }, sec).replaceAll('2026-10-15T10:01:00Z', '2026-10-15T09:00:00Z') + row, { created_at: '2026-10-15T09:00:00Z', updated_at: '2026-10-15T10:05:00Z' });
  const clear = comment(summary().replaceAll('2026-10-15T10:01:00Z', '2026-10-15T10:04:00Z'), { updated_at: '2026-10-15T10:04:00Z' });
  assert.notEqual(gate({ body: '', comments: [old, clear] }).status, 0);
  const valid = { ...old, body: old.body.replace(row, row.replace('`2667f79`', '`aaaaaaa`')) };
  assert.equal(gate({ body: '', comments: [valid, clear] }).status, 0);
});


test('foreign-only negative edits remain observations and indented protocol is no historical finding', () => {
  const old = comment(summary({ commit_sha: 'a'.repeat(40), has_any_findings: true }).replaceAll('`2667f79`', '`aaaaaaa`').replaceAll(after, '2026-10-15T09:00:00Z'), { created_at: '2026-10-15T09:00:00Z', updated_at: '2026-10-15T10:05:00Z' });
  const clean = comment(summary().replaceAll(after, '2026-10-15T10:04:00Z'), { updated_at: '2026-10-15T10:04:00Z' });
  assert.notEqual(gate({ body: '', comments: [old, clean] }).status, 0);
  for (const prefix of [' ', '  ', '   ']) assert.equal(accepts(comment(summary().replace(/^<!-- codex-/gm, prefix + '<!-- codex-')), sha, marker), true);
  for (const prefix of ['    ', '\t', '\uFEFF    ', '\uFEFF\t']) {
    const example = comment(summary({ has_any_findings: true }).replace(/^<!-- codex-/gm, prefix + '<!-- codex-').replaceAll(after, '2026-10-15T09:00:00Z'), { created_at: '2026-10-15T09:00:00Z', updated_at: '2026-10-15T09:00:00Z' });
    assert.equal(gate({ body: '', comments: [example], formal: true }).status, 0);
    assert.notEqual(gate({ body: summary().replace(/^<!-- codex-/gm, prefix + '<!-- codex-') }).status, 0);
    const finding = comment(summary({ has_any_findings: true }).replaceAll(after, '2026-10-15T08:00:00Z'), { created_at: '2026-10-15T08:00:00Z' });
    const exampleClear = comment(summary().replace(/^<!-- codex-/gm, prefix + '<!-- codex-').replaceAll(after, '2026-10-15T09:00:00Z'), { created_at: '2026-10-15T09:00:00Z' });
    assert.notEqual(gate({ body: '', comments: [finding, exampleClear], formal: true }).status, 0);
  }
});

test('finding-bearing foreign companion requires its own visible row and configured identity survives', () => {
  const sec = { commit_sha: 'a'.repeat(40), status: 'completed', has_any_findings: true, has_unresolved_findings: false };
  const old = comment(summary({ has_any_findings: true }, sec).replaceAll(after, '2026-10-15T09:00:00Z'), { created_at: '2026-10-15T09:00:00Z', updated_at: '2026-10-15T10:05:00Z' });
  const clean = comment(summary().replaceAll(after, '2026-10-15T10:04:00Z'), { updated_at: '2026-10-15T10:04:00Z' });
  assert.notEqual(gate({ body: '', comments: [old, clean] }).status, 0);
  const custom = { login: 'configured-codex[bot]' };
  const coherent = comment(summary({ has_any_findings: true }).replaceAll(after, '2026-10-15T09:00:00Z'), { user: custom, created_at: '2026-10-15T09:00:00Z', updated_at: '2026-10-15T10:05:00Z' });
  assert.equal(selectSummary([coherent, { ...clean, user: custom }], sha, marker, { trustedReviewLogins: [custom.login] }), 'pass');
});


test('case-varied unknown protocol cannot clear typed finding history', () => {
  const old = comment(summary({ has_any_findings: true }).replaceAll(after, '2026-10-15T08:00:00Z'), { created_at: '2026-10-15T08:00:00Z' });
  const invalidClear = comment(summary().replaceAll(after, '2026-10-15T09:00:00Z') + '\n<!-- CODEX-unknown -->', { created_at: '2026-10-15T09:00:00Z' });
  assert.notEqual(gate({ body: '', comments: [old, invalidClear], formal: true }).status, 0);
});


test('protocol discovery and partial projection preserve pending and genuine findings', () => {
  const clean = comment(summary().replaceAll(after, '2026-10-15T10:04:00Z'), { updated_at: '2026-10-15T10:04:00Z' });
  const upper = comment(summary().replace('codex-pull-request-review-summary', 'CODEX-PULL-REQUEST-REVIEW-SUMMARY'), { updated_at: '2026-10-15T10:05:00Z' });
  assert.notEqual(gate({ body: '', comments: [clean, upper] }).status, 0);
  const oldBody = summary({ has_any_findings: true }).replaceAll(after, '2026-10-15T08:00:00Z');
  const old = comment(oldBody + '\nExample:\n    <!-- codex-review-state:v1 {} -->', { created_at: '2026-10-15T08:00:00Z', updated_at: '2026-10-15T08:00:00Z' });
  assert.notEqual(gate({ body: '', comments: [old], formal: true }).status, 0);
  const running = { commit_sha: sha, status: 'in_progress', has_any_findings: false, has_unresolved_findings: false };
  const invalidClear = comment(summary({}, running).replaceAll(after, '2026-10-15T09:00:00Z') + '\n| 🔒 **Security Review** | ⚠️ Do not merge | `2667f79` | Manual request |', { created_at: '2026-10-15T09:00:00Z', updated_at: '2026-10-15T09:00:00Z' });
  assert.notEqual(gate({ body: '', comments: [comment(oldBody, { created_at: '2026-10-15T08:00:00Z' }), invalidClear], formal: true }).status, 0);
  const inactiveWarning = { ...invalidClear, body: summary().replaceAll(after, '2026-10-15T09:00:00Z') + '\n| 🔒 **Security Review** | ⚠️ Do not merge | `2667f79` | Manual request |' };
  assert.notEqual(gate({ body: '', comments: [comment(oldBody, { created_at: '2026-10-15T08:00:00Z' }), inactiveWarning], formal: true }).status, 0);
  for (const extraRow of ['🔒 **Security Review** | ✅ **Completed** <relative-time datetime="' + before + '">' + before + '</relative-time> | `2667f79` | Manual request |', '<details><summary>ℹ️ About Codex in GitHub</summary>\n> | 🛡️ **Security&#32;Review** | ✅ **Completed** <relative-time datetime="' + before + '">' + before + '</relative-time> | `2667f79` | Manual request |\n</details>']) {
    const ambiguous = comment(summary().replaceAll(after, before) + '\n' + extraRow, { created_at: before, updated_at: before });
    assert.notEqual(gate({ body: '', comments: [comment(oldBody, { created_at: '2026-10-15T08:00:00Z', updated_at: '2026-10-15T08:00:00Z' }), ambiguous], formal: true }).status, 0);
  }
  for (const label of ['**SECURITY REVIEW**', '**Security&#32;Review**', '**Security&nbsp;Review**', '**Security <em>Review</em>**']) {
    const encodedWarning = { ...inactiveWarning, body: inactiveWarning.body.replace('**Security Review**', label) };
    assert.notEqual(gate({ body: '', comments: [comment(oldBody, { created_at: '2026-10-15T08:00:00Z' }), encodedWarning], formal: true }).status, 0);
  }
  const canonical = { ...invalidClear, body: invalidClear.body.replace('⚠️ Do not merge', '🔄 **Running** since <relative-time datetime="2026-10-15T09:00:00Z">2026-10-15T09:00:00Z</relative-time>') };
  const misplacedRunning = { ...canonical, body: canonical.body.replace('🔄 **Running** since', '✅ **Completed**').replace(/\| Manual request \|$/, '| 🔄 **Running** since |') };
  assert.notEqual(gate({ body: '', comments: [comment(oldBody, { created_at: '2026-10-15T08:00:00Z' }), misplacedRunning], formal: true }).status, 0);
  assert.equal(gate({ body: '', comments: [comment(oldBody, { created_at: '2026-10-15T08:00:00Z' }), canonical], formal: true }).status, 0);
  for (const prefix of ['    ', '\t', '\uFEFF    ', '<!-- presentation metadata -->    ']) {
    const todoClear = { ...canonical, body: summary().replaceAll(after, '2026-10-15T09:00:00Z') + '\n' + prefix + '<!-- TODO -->' };
    assert.notEqual(gate({ body: '', comments: [comment(oldBody, { created_at: '2026-10-15T08:00:00Z' }), todoClear], formal: true }).status, 0);
  }
  const warningLabel = { ...canonical, body: canonical.body.replace('🔒 **Security Review**', '⚠️ Do not merge 🔒 **Security Review**') };
  assert.notEqual(gate({ body: '', comments: [comment(oldBody, { created_at: '2026-10-15T08:00:00Z' }), warningLabel], formal: true }).status, 0);
});


test('leading typed findings survive trailing presentation without authorizing examples', () => {
  const time = '2026-10-15T08:00:00Z';
  const negative = summary({ has_any_findings: true }).replaceAll(after, time);
  for (const tail of ['\n> ```html\n> <!-- codex-review-state:v1 {} -->\n> ```', '\n<!-- codex-review-state:v1 {} -->']) {
    assert.notEqual(gate({ body: '', comments: [comment(negative + tail, { created_at: time, updated_at: time })], formal: true }).status, 0);
    assert.equal(accepts(comment(summary() + tail), sha, marker), false);
  }
  for (const body of ['```html\n' + negative + '\n```', negative.split('\n').map(line => '> ' + line).join('\n'), negative.replace('## Codex Review Summary', '<!-- codex-review-state:v1 {} -->\n## Codex Review Summary')]) {
    assert.equal(gate({ body: '', comments: [comment(body, { created_at: time, updated_at: time })], formal: true }).status, 0);
  }
  const fencedClear = comment('```html\n' + summary().replaceAll(after, '2026-10-15T09:00:00Z') + '\n```', { created_at: '2026-10-15T09:00:00Z', updated_at: '2026-10-15T09:00:00Z' });
  assert.notEqual(gate({ body: '', comments: [comment(negative, { created_at: time, updated_at: time }), fencedClear], formal: true }).status, 0);
});


test('warning-bearing own finding row keeps edit-time invalidation', () => {
  const old = comment(summary({ has_any_findings: true }).replaceAll(after, '2026-10-15T09:00:00Z').replace('📝 **Code Review**', '⚠️ Do not merge 📝 **Code Review**'), { created_at: '2026-10-15T09:00:00Z', updated_at: '2026-10-15T10:05:00Z' });
  const clean = comment(summary().replaceAll(after, '2026-10-15T10:04:00Z'), { updated_at: '2026-10-15T10:04:00Z' });
  assert.notEqual(gate({ body: '', comments: [old, clean], formal: true }).status, 0);
  for (const prose of ['Found P1 issues.', 'Security review failed.']) {
    const edited = { ...old, body: old.body.replace('⚠️ Do not merge 📝 **Code Review**', '📝 **Code Review**') + '\n' + prose };
    assert.notEqual(gate({ body: '', comments: [edited, clean], formal: true }).status, 0);
  }
});


test('leading metadata cannot hide a newer malformed protocol observation', () => {
  const malformed = comment('<!-- TODO -->\n<!-- codex-review-state:v1 broken -->', { created_at: '2026-10-15T10:05:00Z', updated_at: '2026-10-15T10:05:00Z' });
  assert.notEqual(gate({ body: '', comments: [comment(receipt), malformed] }).status, 0);
});


test('canonical newer clear resolves post-request typed finding prose only', () => {
  const clean = comment(summary().replaceAll(after, '2026-10-15T10:03:00Z'), { created_at: '2026-10-15T10:03:00Z', updated_at: '2026-10-15T10:03:00Z' });
  for (const prose of ['P1: defect', 'Found issues.']) {
    const typed = comment(summary({ has_any_findings: true }) + '\n' + prose);
    assert.equal(gate({ body: '', comments: [typed, clean] }).status, 0);
    assert.notEqual(gate({ body: '', comments: [comment(receipt + '\n' + prose), clean] }).status, 0);
    assert.notEqual(gate({ body: '', comments: [typed, comment(summary())] }).status, 0);
  }
});


test('code-indented heading and formatted warning triggers cannot approve', () => {
  const row = summary().split('\n').find((line) => line.startsWith('| 📝 **Code Review**'));
  assert.equal(accepts(comment(summary().replace('<!-- codex-pull-request-review-summary -->', '    \u00A0<!-- codex-pull-request-review-summary -->')), sha, marker), false);
  assert.equal(accepts(comment(summary().replace('<!-- codex-pull-request-review-summary -->', '    \uFEFF<!-- codex-pull-request-review-summary -->')), sha, marker), false);
  for (const body of [summary() + '\n<!--\n```html\n-->\n' + row, summary().replace('| 📝 **Code Review**', '<!--\n| 📝 **Code Review**'), summary().replace('<relative-time', '<!-- presentation\nmetadata --><relative-time')]) assert.equal(accepts(comment(body), sha, marker), false);
  for (const prefix of ['    ', '\t', '\uFEFF    ', '<!-- presentation metadata -->    ']) assert.equal(accepts(comment(summary().replace('## Codex Review Summary', prefix + '## Codex Review Summary')), sha, marker), false);
  for (const trigger of ['Do **not** merge', 'Do not&nbsp;merge', 'P&#8203;1 blocker', 'Do [not](https://example.com/(x)) merge', '<img src="invalid" alt="P1 blocker">', '[safe](P1 blocker)', 'Do [not][x] merge\n\n[x]: https://example.com', 'Do [not][ẞ] merge\n\n[ss]: https://example.com', 'Do [not][] merge\n\n[not]: https://example.com', 'Do [not] merge\n\n[not]: https://example.com', 'Do [not](https://example.com "title") merge', "Do [not](https://example.com 'title') merge", 'Do [not](https://example.com (title)) merge', 'Do <span title="&#34;>">not</span> merge', '<!--[x](foo-->P1)', '[safe][P1 blocker]', '[safe](P1\\ blocker)', '[safe](P1>)', 'Found issues.', 'Found an issue.', 'Found one issue.', 'Found twenty-one issues.', 'Security review failed.', 'Review pending.', 'Changes requested.', 'Do [not]( https://example.com ) merge', 'Do [not]() merge', '\\[safe](P1)', '`[safe](P1)`', '```text\n[safe](P1)\n```', '~~~text\n[safe](P1)\n~~~', '<code>[safe](P1)</code>', '<P1?> blocker', '[safe\\]( P1)', '[safe [inner](url)](P1)', '    [safe](P1)', '\t[safe](P1)', '`<P1> blocker`', '```text\n<P1> blocker\n```', '> ~~~\n> [safe](P1)\n> ~~~', '- ~~~\n  [safe](P1)\n  ~~~', 'Do [not] merge\n\n[not]:\n  https://example.com', '[doc]: <https://example.test/P1', '    [doc]: https://example.test/P1', '`[doc]: https://example.test/P1`', '[safe\n\nlabel](P1)', '[foo[bar]: https://example.test/P1', '[doc]: P1)', '<div>\n[safe](P1)\n</div>', '<div>\n[doc]: https://example.test/P1\n</div>', 'Found\nan issue', 'note[^doc]\n\n[^doc]: P1', '[safe][^doc]\n\n[^doc]: P1', '</span P1>', '<span P1?>safe</span>', '<img / P1>', '<img =P1>', 'note[^DOC]\n\n[^doc]: P1', 'note[^SS]\n\n[^ß]: P1 blocker', '[safe[^note]](https://example.test)\n\n[^note]: P1', 'root[^a]\n\n[^a]: safe [^b]\n[^b]: P1', 'note[^doc]\n\n[^doc]: safe\n  P1', 'note[^doc]\n\n[^doc]: safe\n    P1', 'There is an issue.', 'Detected an issue.', 'Bug found.', 'One issue found.', 'Multiple findings remain.', 'An issue was detected.', 'Several issues were detected.', 'Some problems remain.', 'There is a bug.', '<!-->P1 blocker', '<!--->P1 blocker', '<div>Do&nbsp not&nbsp merge</div>', '-  <div>\n \t[safe](P1)\n   </div>', 'There is 1 issue', 'Detected 1 issue', '1 unresolved finding', '[safe](' + '('.repeat(33) + 'P1' + ')'.repeat(33) + ')', '[safe][doc]\n\n[doc]: ' + '('.repeat(33) + 'P1' + ')'.repeat(33), 'Found 0 code issues and 1 security issue.', '> <div>\n> [safe](P1)\n> </div>', '> - <div>\n>   [safe](P1)', '- > <div>\n  > [safe](P1)', '- <div>\n  [safe](P1)\n  </div>', '<div>\n<span>P&#49</span> blocker\n</div>', '<div>\n<span>Do&#32not&#32merge</span>\n</div>', 'Do<br>not<br>merge', 'P`1` blocker', 'Do `not` merge']) assert.equal(accepts(comment(summary().replace('Manual request', trigger)), sha, marker), false);
});


test('rendered footer warnings cannot approve or clear findings', () => {
  const rawNegative = comment(summary() + '\n<details><summary>ℹ️ About Codex in GitHub</summary>P1: defect</details>');
  const independentSecurityWarning = comment(summary({ has_any_findings: true }) + '\n<details><summary>ℹ️ About Codex in GitHub</summary>Security review failed</details>');
  const rawLaterClear = comment(summary().replaceAll('2026-10-15T10:01:00Z', '2026-10-15T13:00:00Z'), { created_at: '2026-10-15T13:00:00Z', updated_at: '2026-10-15T13:00:00Z' });
  assert.notEqual(gate({ body: summary(), comments: [rawNegative, rawLaterClear] }).status, 0);
  assert.notEqual(gate({ body: summary(), comments: [independentSecurityWarning, rawLaterClear] }).status, 0);
  const time = '2026-10-15T09:00:00Z';
  const old = comment(summary({ has_any_findings: true }).replaceAll(after, time), { created_at: time, updated_at: time });
  const resolvedEdit = { ...old, body: old.body + '\n<details><summary>ℹ️ About Codex in GitHub</summary>A security issue got eliminated.</details>', updated_at: '2026-10-15T12:00:00Z' };
  assert.notEqual(gate({ body: summary(), comments: [resolvedEdit] }).status, 0);
  const contiguousLegacy = summary() + '\n<details><summary>ℹ️ About Codex in GitHub</summary>Do&nbsp not&nbsp merge</details>';
  assert.equal(accepts(comment(contiguousLegacy), sha, marker), false);
  assert.notEqual(gate({ body: '', comments: [old, comment(contiguousLegacy)], formal: true }).status, 0);
  for (const unresolvedStatement of ['One bug fix remains incomplete.', 'Users are able to bypass authentication.', 'The review mentioned a bug that remains.', 'We discussed a bug that persists.', 'The review mentioned a bug that remains unresolved.', 'We discussed a bug that remains open.', 'Users can bypass authentication.', 'The application is vulnerable to SQL injection.', 'Authentication can be bypassed.', 'I see a bug.', 'We identify an issue.', 'This change introduces multiple bugs.', 'This change contains some issues.', 'This change has several regressions.', 'This change causes a regression.', 'This patch exposes a vulnerability.', 'A security risk remains.', 'The security issue does not exist locally but remains in production.', 'A security issue is already fixed in tests but exploitable in production.', 'The issue does not remain fixed.', 'No issues were found except one already fixed that has reappeared.', 'A bug must be fixed.', 'This change introduces a bug.', 'This change creates a bug.', 'This change contains a bug.', 'This change has a bug.', 'Most issues remain.', 'Every issue remains.', 'Numerous issues remain.', 'An eliminated issue reappeared.', 'An eliminated issue has reappeared.', 'A resolved issue has reappeared.', 'A fixed bug recurred.', 'The security issue is harmless in tests but exploitable in production.', 'Critical security issue remains.', 'Authentication vulnerability exists.', 'A defect remains.', 'A regression remains.', 'A defect exists.', 'This is a defect.', '\n\nDo [not](<https://example.test/a b>) merge', 'No issues were found except two.', 'A security issue<br>was found.', 'One issue persists.', 'An eliminated issue may reappear.', 'A resolved issue could recur.', 'The bug still exists.', 'There still is a bug.', 'We have one security issue.', 'Both issues remain.', 'Many issues remain.', 'All issues remain unresolved.', 'A security flaw was found.', 'Two security issues were found.', 'The issue allows code execution.', 'An issue can expose secrets.', 'The vulnerability is exploitable.', 'No issues or findings were found—except one.', 'An eliminated issue was found again.', 'This eliminated issue persists.', 'No<center>An issue remains</center>', 'This is an issue.', 'That is a bug.', '1 bug is not fixed', 'There is an issue that was not resolved', 'This is not safe because there is a bug.', 'Found 1,000 issues.', '1 issue: zero', 'No code issues: 1 security issue found', 'Found an issue that is not yet resolved.', 'A bug is present.', 'Security issue—authentication bypass.', 'Security issue: was not fixed.', 'Security issue: no authentication on endpoint.', 'A vulnerability was detected.', 'A security issue has gotten flagged.', 'A security issue had gotten flagged.', 'Security issue: authentication bypass.', 'A security issue: was flagged.', 'This issue is not resolved.', 'Issues persist.', 'Findings are outstanding.', 'No code changes were needed and one security issue remains.', 'A security issue got flagged.', 'One security issue was identified.', 'Multiple security issues remain.', 'A problem persists.', 'An issue is outstanding.', 'Not clean: one bug remains.', 'This is not resolved: a bug remains.']) {
    const body = summary() + '\n<details><summary>ℹ️ About Codex in GitHub</summary>' + unresolvedStatement + '</details>';
    const editedOld = { ...old, body: old.body + body.slice(summary().length), updated_at: '2026-10-15T12:00:00Z' };
    const newerClear = comment(summary().replaceAll(after, '2026-10-15T13:00:00Z'), { created_at: '2026-10-15T13:00:00Z', updated_at: '2026-10-15T13:00:00Z' });
    assert.notEqual(gate({ body: '', comments: [editedOld, comment(summary())] }).status, 0, unresolvedStatement);
    assert.equal(gate({ body: '', comments: [editedOld, newerClear] }).status, 0, unresolvedStatement);
    assert.equal(accepts(comment(body), sha, marker), false, unresolvedStatement);
    assert.notEqual(gate({ body: '', comments: [old, comment(body)], formal: true }).status, 0, unresolvedStatement);
  }
  const rawWrappedCount = summary() + '\n<details><summary>ℹ️ About Codex in GitHub</summary>Found **1** issue</details>';
  assert.equal(accepts(comment(rawWrappedCount), sha, marker), false);
  assert.notEqual(gate({ body: '', comments: [old, comment(rawWrappedCount)], formal: true }).status, 0);
  const balancedPlain = summary() + '\n<details><summary>ℹ️ About Codex in GitHub</summary>\n\n[safe [plain]](P1)</details>';
  assert.equal(accepts(comment(balancedPlain), sha, marker), false);
  for (const protectedPresentation of ['paragraph\n<span>\n[safe](P1)', 'P_1 is not a priority token', 'P*1', 'P_1_', '`P*1*`', '[safe]: /url\n  "title [^note]"\n[^note]: P1']) {
    const body = summary() + '\n<details><summary>ℹ️ About Codex in GitHub</summary>\n\n' + protectedPresentation + '\n</details>';
    assert.equal(accepts(comment(body), sha, marker), false);
    assert.notEqual(gate({ body: '', comments: [old, comment(body)], formal: true }).status, 0);
  }
  const securityRow = (when, label = '**Security Review**', short = '2667f79') => '\n| 🔒 ' + label + ' | ✅ **Completed** <relative-time datetime="' + when + '">' + when + '</relative-time> | `' + short + '` | Manual request |';
  const securityState = { commit_sha: sha, status: 'completed', has_any_findings: false, has_unresolved_findings: false };
  const oldSecurity = comment(summary({}, { ...securityState, has_any_findings: true }).replaceAll(after, time) + securityRow(time), { created_at: time, updated_at: time });
  const duplicateSecurity = summary({}, securityState) + securityRow(after) + securityRow(after, '**Security&#32;Review**', 'aaaaaaa');
  assert.equal(accepts(comment(duplicateSecurity), sha, marker), false);
  assert.notEqual(gate({ body: '', comments: [oldSecurity, comment(duplicateSecurity)], formal: true }).status, 0);
  const unbalancedFooter = summary() + '\n<details><summary>ℹ️ About Codex in GitHub</summary>Information\n</details>\n| 🔒 **Security Review** | ⚠️ Failed | `2667f79` | Manual request |\n</details>';
  assert.equal(accepts(comment(unbalancedFooter), sha, marker), false);
  assert.notEqual(gate({ body: '', comments: [old, comment(unbalancedFooter)], formal: true }).status, 0);
  const escapedBackticks = summary() + '\n<details><summary>ℹ️ About Codex in GitHub</summary>\n\n\\`[safe](P1)\\`</details>';
  assert.equal(accepts(comment(escapedBackticks), sha, marker), false);
  assert.notEqual(gate({ body: '', comments: [old, comment(escapedBackticks)], formal: true }).status, 0);
  const hiddenHtmlAttribute = summary() + '\n<details><summary>ℹ️ About Codex in GitHub</summary>\n\n<div>\n<span title="P1">safe</span>\n</div>\n</details>';
  assert.equal(accepts(comment(hiddenHtmlAttribute), sha, marker), false);
  for (const literalEntity of ['<span>P&#49</span> blocker', '<span>Do&#32not&#32merge</span>', '`P&#49` blocker']) {
    const body = summary() + '\n<details><summary>ℹ️ About Codex in GitHub</summary>\n\n' + literalEntity + '\n</details>';
    assert.equal(accepts(comment(body), sha, marker), false);
  }
  const rawEntityFooter = summary() + '\n<details><summary>ℹ️ About Codex in GitHub</summary><span>P&#49</span> blocker</details>';
  assert.equal(accepts(comment(rawEntityFooter), sha, marker), false);
  for (const cleanRendered of ['Users are not able to bypass authentication.', 'No users are able to bypass authentication.', 'No users can bypass authentication.', 'This patch documents a bug fix.', 'This release includes a bug fix.', 'The review mentioned a bug fix.', 'We discussed a bug.', 'Users cannot bypass authentication.', 'Users can no longer bypass authentication.', 'The application is not vulnerable to SQL injection.', 'Authentication cannot be bypassed.', 'Authentication can no longer be bypassed.', 'I never see a bug.', 'We do not identify an issue.', 'We prevent a bug.', 'I resolve an issue.', 'This change prevents a bug.', 'This patch mitigates an issue.', 'This avoids a regression.', 'This change fixes a bug.', 'This change resolves an issue.', 'This change never causes a regression.', 'This patch does not expose a vulnerability.', 'The words security issues were documented below.', 'No security risk remains.', 'No security risks remain.', 'A security risk was resolved.', 'Regression tests passed.', 'One regression test passed.', 'One defect report was closed.', 'Fixed one issue.', 'Issues do not exist.', 'Bugs do not remain.', 'No issues were found except one already fixed.', 'No findings are pending.', 'No issues remain unresolved.', 'The issue is harmless.', 'The issue is benign.', 'Security issues: none were found.', 'Security issues: none are outstanding.', 'Security issue: none currently exist.', 'No issues were found except one, which was fixed.', 'An eliminated issue was documented.', 'Found 1 fixed issue.', 'Security issues: none found.', 'Security issues: zero outstanding.', 'Security issue: none exist.', 'This is not an issue.', 'That is not a bug.', 'Security issue: was fixed.', 'The words security issues: documented below.', 'No issues or findings were found.', 'A security issue got eliminated.', 'Issues found: none', 'No code or security issues were found.', 'The word issues is emphasized.', 'No code or security issues were found.', 'Found an issue that is resolved.', 'This is not an issue.', 'This isn’t a bug.', 'This is not considered a bug.', 'This is a bug-free change', 'No longer an issue.', 'This is no longer an issue.', 'There is not an issue.', 'There is no bug.', 'Found zero bugs.', 'Found\n\na bug.', '[safe <https://example.com>](P1)', '[safe]: https://example.test/[^note]\n\n[^note]: P1', 'Found\n\nan issue.', '<span title="[^note]">safe</span>\n\n[^note]: P1', '[safe](https://example.test/[^note])\n\n[^note]: P1 example', '[^doc]: safe\n  P1', '[^doc]: safe\n    P1', '[^bad label]: P1', 'note[^bad label]\n\n[^bad label]: P1', '> <div>\n[safe](P1)', '- <div>\n[safe](P1)', '[safe](' + '('.repeat(32) + 'P1' + ')'.repeat(32) + ')', '[safe][doc]\n\n[doc]: ' + '('.repeat(32) + 'P1' + ')'.repeat(32), '[safe](<' + '('.repeat(33) + 'P1' + ')'.repeat(33) + '>)', '<div>\n</span P1>\n</div>']) {
    const body = summary() + '\n<details><summary>ℹ️ About Codex in GitHub</summary>\n\n' + cleanRendered + '\n</details>';
    assert.equal(accepts(comment(body), sha, marker), false);
  }
  const unusedFootnote = summary() + '\n<details><summary>ℹ️ About Codex in GitHub</summary>\n\n[^doc]: P1\n</details>';
  assert.equal(accepts(comment(unusedFootnote), sha, marker), false);
  const commentPipe = summary().replace('Manual request', 'Manual <!-- | --> request');
  assert.equal(accepts(comment(commentPipe), sha, marker), false);
  assert.notEqual(gate({ body: '', comments: [old, comment(commentPipe)], formal: true }).status, 0);
  const referenceDestination = summary() + '\n<details><summary>ℹ️ About Codex in GitHub</summary>\n\n[safe][doc]\n\n[doc]: https://example.test/P1</details>';
  assert.equal(accepts(comment(referenceDestination), sha, marker), false);
  assert.notEqual(gate({ body: '', comments: [old, comment(referenceDestination)], formal: true }).status, 0);
  for (const rawTag of ['script', 'style']) {
    const opaqueDetails = summary().replace(summary().split('\n').find((line) => line.startsWith('| 📝 **Code Review**')), '') + '\n<details><summary>ℹ️ About Codex in GitHub</summary>\n<' + rawTag + '>\n</details>\n</' + rawTag + '>\n' + summary().split('\n').find((line) => line.startsWith('| 📝 **Code Review**')) + '\n</details>';
    assert.equal(accepts(comment(opaqueDetails), sha, marker), false);
    assert.notEqual(gate({ body: '', comments: [old, comment(opaqueDetails)], formal: true }).status, 0);
  }
  for (const cleanCount of ['This is not an issue.', 'This isn’t a bug.', 'This is not considered a bug.', 'This is a bug-free change', 'No longer an issue.', 'This is no longer an issue.', 'There is not an issue.', 'Found no issues.', 'Found zero issues.', 'Found 0 issues.', 'Found **0** issues.', 'Found <em>no</em> issues.', 'Found <code>0</code> issues.', 'Found 0 code issues and 0 security issues.', 'There is no issue.']) {
    const cleanFooter = summary() + '\n<details><summary>ℹ️ About Codex in GitHub</summary>' + cleanCount + '</details>';
    assert.equal(accepts(comment(cleanFooter), sha, marker), false, cleanCount);
    const editedOld = { ...old, body: old.body + cleanFooter.slice(summary().length), updated_at: '2026-10-15T12:00:00Z' };
    assert.notEqual(gate({ body: summary(), comments: [editedOld, comment(summary())] }).status, 0, cleanCount);
  }
  const softLineLabel = summary() + '\n<details><summary>ℹ️ About Codex in GitHub</summary>\n\n[safe\nlabel](P1)</details>';
  assert.equal(accepts(comment(softLineLabel), sha, marker), false);
  const appendedPassive = { ...old, body: old.body + '\nAn issue was detected.', updated_at: '2026-10-15T12:00:00Z' };
  assert.notEqual(gate({ body: '', comments: [appendedPassive, comment(summary())] }).status, 0);
  const lateFooterFinding = { ...old, body: old.body + '\n<details><summary>ℹ️ About Codex in GitHub</summary>P1 blocker</details>', updated_at: '2026-10-15T12:00:00Z' };
  const articleFinding = { ...old, body: old.body + '\n<details><summary>ℹ️ About Codex in GitHub</summary>Found an issue.</details>', updated_at: '2026-10-15T12:00:00Z' };
  const renderedArticleFinding = { ...articleFinding, body: articleFinding.body.replace('Found an issue.', 'Found <em>an</em> issue.') };
  const bugFinding = { ...articleFinding, body: articleFinding.body.replace('Found an issue.', 'There is a bug.') };
  const laterBugClear = comment(summary().replaceAll(after, '2026-10-15T13:00:00Z'), { created_at: '2026-10-15T13:00:00Z', updated_at: '2026-10-15T13:00:00Z' });
  assert.notEqual(gate({ body: '', comments: [bugFinding, comment(summary())] }).status, 0);
  assert.equal(gate({ body: '', comments: [bugFinding, laterBugClear] }).status, 0);
  assert.notEqual(gate({ body: '', comments: [renderedArticleFinding, comment(summary())] }).status, 0);
  assert.notEqual(gate({ body: '', comments: [articleFinding, comment(summary())] }).status, 0);
  assert.notEqual(gate({ body: '', comments: [lateFooterFinding, comment(summary())] }).status, 0);
  const adjacent = summary() + '\n<details><summary>ℹ️ About Codex in GitHub</summary>P\uFE0F1 blocker</details>';
  assert.equal(accepts(comment(adjacent), sha, marker), false);
  assert.notEqual(gate({ body: '', comments: [old, comment(adjacent)], formal: true }).status, 0);
  const row = summary().split('\n').find((line) => line.startsWith('| 📝 **Code Review**'));
  const afterAboutDuplicate = summary() + '\n<details><summary>ℹ️ About Codex in GitHub</summary>\nInformational.\n</details>\n' + row;
  assert.equal(accepts(comment(afterAboutDuplicate), sha, marker), false);
  assert.notEqual(gate({ body: '', comments: [old, comment(afterAboutDuplicate)], formal: true }).status, 0);
  const visibleDuplicate = summary() + '\n<details><summary>ℹ️ About Codex in GitHub\n' + row.replace('`2667f79`', '`aaaaaaa`') + '\n</summary></details>';
  assert.equal(accepts(comment(visibleDuplicate), sha, marker), false);
  assert.notEqual(gate({ body: '', comments: [old, comment(visibleDuplicate)], formal: true }).status, 0);
  const nested = summary().replace(row, '') + '\n<details><summary>ℹ️ About Codex in GitHub</summary>\n<details><summary>inner</summary></details>\n' + row + '\n</details>';
  assert.equal(accepts(comment(nested), sha, marker), false);
  assert.notEqual(gate({ body: '', comments: [old, comment(nested)], formal: true }).status, 0);
  for (const tag of ['pre', 'code', 'div', 'script', 'style', 'textarea', 'table', 'section', 'article', 'blockquote', 'kbd']) {
    const wrapped = summary().replace(row, '<' + tag + '>\n' + row + '\n</' + tag + '>');
    const findingRow = old.body.split('\n').find((line) => line.startsWith('| 📝 **Code Review**'));
    const wrappedFinding = { ...old, body: old.body.replace(findingRow, '<' + tag + '>\n' + findingRow + '\n</' + tag + '>'), updated_at: '2026-10-15T12:00:00Z' };
    assert.equal(accepts(comment(wrapped), sha, marker), false);
    assert.notEqual(gate({ body: '', comments: [old, comment(wrapped)], formal: true }).status, 0);
    assert.notEqual(gate({ body: '', comments: [wrappedFinding, comment(summary())] }).status, 0);
  }
  const unmatched = summary().replace(row, '') + '\n<details><summary>ℹ️ About Codex in GitHub</summary>\n</pre>\n' + row + '\n</details>';
  assert.equal(accepts(comment(unmatched), sha, marker), false);
  assert.notEqual(gate({ body: '', comments: [old, comment(unmatched)], formal: true }).status, 0);
  const collapsed = summary().replace(row, '') + '\n<details> <summary>ℹ️ About Codex in GitHub</summary>\n' + row + '\n</details>';
  assert.equal(accepts(comment(collapsed), sha, marker), false);
  assert.notEqual(gate({ body: '', comments: [old, comment(collapsed)], formal: true }).status, 0);
  const blankCollapsed = summary().replace(row, '') + '\n<details> <summary>ℹ️ About Codex in GitHub</summary>\n\n' + row + '\n</details>';
  assert.equal(accepts(comment(blankCollapsed), sha, marker), false);
  assert.notEqual(gate({ body: '', comments: [old, comment(blankCollapsed)], formal: true }).status, 0);
  for (const body of [summary() + '\n<!--\n```html\n-->\n' + row, summary().replace('| 📝 **Code Review**', '<!--\n| 📝 **Code Review**'), summary().replace('<relative-time', '<!-- presentation\nmetadata --><relative-time')]) assert.notEqual(gate({ body: '', comments: [old, comment(body)], formal: true }).status, 0);
  for (const warning of ['> safe\n<span>\n[safe](P1)', '- safe\n<span>\n[safe](P1)', '    safe\n<span>\n[safe](P1)', 'P&#49; blocker', 'P*1* blocker', 'P**1** blocker', '**P1** blocker', 'Do&#32;not&#32;merge', 'Do&MediumSpace;not&MediumSpace;merge', 'Do&hairsp;not&hairsp;merge', 'Do [not](https://example.com) merge', 'P<strong>1</strong> blocker', 'Do <em>not</em> merge', 'P&#8203;1 blocker', 'Do&#8203;not&#8203;merge', 'Do&ThinSpace;not&ThinSpace;merge', 'Do&ZeroWidthSpace;not&ZeroWidthSpace;merge', 'P\uFE0F1 blocker', 'Do <sub>not</sub> merge', 'P<kbd>1</kbd> blocker', 'Do <!--hidden-->not merge', 'P<!--hidden-->1 blocker', 'P<span></span>1 blocker', 'Do<span>not</span>merge', 'Do <span title=">">not</span> merge', 'Do [not](https://example.com/(x)) merge', '<img src="invalid" alt="P1 blocker">', '[safe](P1 blocker)', 'Do [not][x] merge\n\n[x]: https://example.com', 'Do [not][ẞ] merge\n\n[ss]: https://example.com', 'Do [not][] merge\n\n[not]: https://example.com', 'Do [not] merge\n\n[not]: https://example.com', 'Do [not](https://example.com "title") merge', "Do [not](https://example.com 'title') merge", 'Do [not](https://example.com (title)) merge', 'Do <span title="&#34;>">not</span> merge', '<!--[x](foo-->P1)', '[safe][P1 blocker]', '[safe](P1\\ blocker)', '[safe](P1>)', 'Found issues.', 'Found an issue.', 'Found one issue.', 'Found twenty-one issues.', 'Security review failed.', 'Review pending.', 'Changes requested.', 'Do [not]( https://example.com ) merge', 'Do [not]() merge', '\\[safe](P1)', '`[safe](P1)`', '```text\n[safe](P1)\n```', '~~~text\n[safe](P1)\n~~~', '<code>[safe](P1)</code>', '<P1?> blocker', '[safe\\]( P1)', '[safe [inner](url)](P1)', '    [safe](P1)', '\t[safe](P1)', '`<P1> blocker`', '```text\n<P1> blocker\n```', '> ~~~\n> [safe](P1)\n> ~~~', '- ~~~\n  [safe](P1)\n  ~~~', 'Do [not] merge\n\n[not]:\n  https://example.com', '[doc]: <https://example.test/P1', '    [doc]: https://example.test/P1', '`[doc]: https://example.test/P1`', '[safe\n\nlabel](P1)', '[foo[bar]: https://example.test/P1', '[doc]: P1)', '<div>\n[safe](P1)\n</div>', '<div>\n[doc]: https://example.test/P1\n</div>', 'Found\nan issue', 'note[^doc]\n\n[^doc]: P1', '[safe][^doc]\n\n[^doc]: P1', '</span P1>', '<span P1?>safe</span>', '<img / P1>', '<img =P1>', 'note[^DOC]\n\n[^doc]: P1', 'note[^SS]\n\n[^ß]: P1 blocker', '[safe[^note]](https://example.test)\n\n[^note]: P1', 'root[^a]\n\n[^a]: safe [^b]\n[^b]: P1', 'note[^doc]\n\n[^doc]: safe\n  P1', 'note[^doc]\n\n[^doc]: safe\n    P1', 'There is an issue.', 'Detected an issue.', 'Bug found.', 'One issue found.', 'Multiple findings remain.', 'An issue was detected.', 'Several issues were detected.', 'Some problems remain.', 'There is a bug.', '<!-->P1 blocker', '<!--->P1 blocker', '<div>Do&nbsp not&nbsp merge</div>', '-  <div>\n \t[safe](P1)\n   </div>', 'There is 1 issue', 'Detected 1 issue', '1 unresolved finding', '[safe](' + '('.repeat(33) + 'P1' + ')'.repeat(33) + ')', '[safe][doc]\n\n[doc]: ' + '('.repeat(33) + 'P1' + ')'.repeat(33), 'Found 0 code issues and 1 security issue.', '> <div>\n> [safe](P1)\n> </div>', '> - <div>\n>   [safe](P1)', '- > <div>\n  > [safe](P1)', '- <div>\n  [safe](P1)\n  </div>', '<div>\n<span>P&#49</span> blocker\n</div>', '<div>\n<span>Do&#32not&#32merge</span>\n</div>', 'Do<br>not<br>merge', 'P`1` blocker', 'Do `not` merge']) {
    const body = summary() + '\n<details> <summary>ℹ️ About Codex in GitHub</summary>\n\n\n' + warning + '\n</details>';
    assert.equal(accepts(comment(body), sha, marker), false);
    assert.notEqual(gate({ body: '', comments: [old, comment(body)], formal: true }).status, 0);
  }
});

test('actual gate keeps warning clocks scoped to their section',()=>{
 const head=sha;
 const section={commit_sha:head,has_any_findings:false,has_unresolved_findings:false,status:'completed'};
 const empty={commit_sha:null,has_any_findings:null,has_unresolved_findings:null,status:null};
 const row=(label,time,trigger)=>'| '+(label==='Code'?'📝':'🛡️')+' **'+label+' Review** | ✅ **Completed** <relative-time datetime="'+time+'">'+time+'</relative-time> | `'+head.slice(0,7)+'` | '+trigger+' |';
 const body=(code,security,codeTime,securityTime,trigger='Manual request')=>'<!-- codex-pull-request-review-summary -->\n<!-- codex-review-state:v1 '+JSON.stringify({code_review:code,security_review:security})+' -->\n\n## Codex Review Summary\n\nThis comment shows the latest Codex review activity on this pull request.\n\n| Review | Status | Commit | Review trigger |\n| --- | --- | --- | --- |\n'+row('Code',codeTime,'Manual request')+(securityTime?'\n'+row('Security',securityTime,trigger):'');
 const codeclear=comment(body(section,empty,'2026-10-15T21:50:00Z',null),{id:802,created_at:'2026-10-15T21:50:00Z',updated_at:'2026-10-15T21:50:00Z'});
 const current=comment(receipt,{id:804,created_at:'2026-10-15T21:58:00Z',updated_at:'2026-10-15T21:58:00Z'});
 for(const mode of ['row','false-companion','global','malformed','older-clear']){
  let observed=body({...section,has_any_findings:true},{...section,has_any_findings:true},'2026-10-15T21:47:00Z','2026-10-15T21:55:00Z','P1 blocker');
  if(mode==='false-companion')observed=body({...section,has_any_findings:true},section,'2026-10-15T21:47:00Z','2026-10-15T21:55:00Z','P1 blocker');
  if(mode==='global')observed+='\nP1 blocker';
  if(mode==='malformed')observed=observed.replace('21:55:00Z</relative-time>','21:54:00Z</relative-time>');
  const old=comment(observed,{id:801,created_at:'2026-10-15T21:47:00Z',updated_at:'2026-10-15T21:55:00Z'});
  const time=mode==='older-clear'?'2026-10-15T21:54:00Z':'2026-10-15T21:56:00Z';
  const secclear=comment(body(section,section,'2026-10-15T21:47:00Z',time),{id:803,created_at:time,updated_at:time});
  const result=gate({body:'',comments:[old,codeclear,secclear,current]});
  assert.equal(result.status,mode==='row'?0:1,mode+'\n'+result.stdout+result.stderr);
 }
 const staleAt='2026-10-15T08:00:00Z';
 const historical=comment(body(section,{...section,has_any_findings:true,has_unresolved_findings:true},staleAt,'2026-10-15T21:55:00Z'),{id:805,created_at:staleAt,updated_at:'2026-10-15T21:55:00Z'});
 const securityClear=comment(body(section,section,staleAt,'2026-10-15T21:56:00Z'),{id:806,created_at:staleAt,updated_at:'2026-10-15T21:56:00Z'});
 const independent=gate({body:'',comments:[historical,securityClear,current]});
 assert.equal(independent.status,0,independent.stdout+independent.stderr);
});


test('completion before comment creation cannot retire a newly observed finding', async () => {
  const oldTime = '2026-10-15T10:01:00Z', clearTime = '2026-10-15T11:00:00Z', observedTime = '2026-10-15T12:00:00Z';
  const negative = comment(summary({ has_any_findings: true }).replaceAll(after, oldTime), { created_at: observedTime, updated_at: observedTime });
  const clean = comment(summary().replaceAll(after, clearTime), { created_at: clearTime, updated_at: clearTime });
  assert.notEqual(gate({ body: '', comments: [negative, clean], formal: true }).status, 0);
  const newer = comment(summary().replaceAll(after, '2026-10-15T13:00:00Z'), { created_at: '2026-10-15T13:00:00Z', updated_at: '2026-10-15T13:00:00Z' });
  assert.equal(gate({ body: '', comments: [negative, clean, newer] }).status, 0);
});

 test('approval requires canonical section labels and empty trailing cells', () => {
  const standalone = summary().replace('| Review | Status | Commit | Review trigger |\n', '');
  assert.equal(accepts(comment(summary()), sha, marker), true);
  assert.equal(accepts(comment(summary().replace('| Review | Status | Commit | Review trigger |', '| Review | Status | Commit | Review trigger |\n| --- | --- | --- | --- |')), sha, marker), true);
  assert.equal(accepts(comment(standalone), sha, marker), false);
  assert.notEqual(gate({ body: standalone }).status, 0);
  for (const body of [summary().replace('📝 **Code Review**', '⚠️ **Code Review**'), summary() + ' warning']) {
    assert.equal(accepts(comment(body), sha, marker), false);
  }
  const security = {commit_sha: sha, has_any_findings: false, has_unresolved_findings: false, status: 'completed'};
  const valid = summary({}, security) + '\n| 🛡️ **Security Review** | ✅ **Completed** <relative-time datetime="'+after+'">'+after+'</relative-time> | `'+sha.slice(0,7)+'` | Manual request |';
  assert.equal(accepts(comment(valid), sha, marker), true);
  assert.equal(accepts(comment(valid.replace(/ <relative-time[^>]*>[^<]*<\/relative-time>/g, '')), sha, marker), false);
  for (const body of [valid.replace('🛡️ **Security Review**', '⚠️ **Security Review**'), valid + ' warning', valid + '\n| 🛡️ **[Security](https://example.test) Review** | ✅ **Completed** | `bbbbbbb` | Manual request |']) assert.equal(accepts(comment(body), sha, marker), false);
 });

test('closer-only emphasis preserves long visible warning checks', async () => {
  const { containsBlockingSeverity } = await import('../scripts/ai-review-helpers.mjs');
  for (const repeated of ['a_ '.repeat(21_000), 'a_'.repeat(31_500)]) {
    assert.equal(containsBlockingSeverity(repeated, 'codex'), false);
    assert.equal(containsBlockingSeverity(repeated + ' P1 blocker', 'codex'), true);
  }
});

test('mention recurrence and negated authentication subject retain their polarity', async () => {
  for (const [prose, clean] of [['We discussed two bugs.', true], ['The review mentioned 2 bugs.', true], ['The review mentioned a bug that is still open.', false], ['The review mentioned a security issue that is still open.', false], ['A security issue was not found.', true], ['None of the findings remain.', true], ['It is possible to bypass authentication.', false], ['The review mentioned a bug that has not been fixed.', false], ['Neither user can bypass authentication.', true], ['None can bypass authentication.', true], ['The mentioned vulnerability allows code execution.', false], ['The discussed vulnerability is exploitable.', false], ['Users can trivially bypass authentication.', false], ['The review mentioned a bug that is open.', false], ['We discussed a vulnerability that is outstanding.', false], ['Security issue&colon; remains unresolved.', false], ['Nobody can bypass authentication.', true], ['Can bypass authentication without credentials.', false], ['No unauthenticated users can bypass authentication.', true], ['The review mentioned a bug that remains fixed.', true], ['The review mentioned a bug that remains resolved.', true], ['The review mentioned a bug that remains closed.', true], ['One bug fix remains incomplete.', false], ['Users are able to bypass authentication.', false], ['The review mentioned a bug that remains.', false], ['We discussed a bug that persists.', false], ['The review mentioned a bug that remains unresolved.', false], ['We discussed a bug that remains open.', false], ['Users are not able to bypass authentication.', true], ['No users are able to bypass authentication.', true], ['No users can bypass authentication.', true]]) {
    const body = summary() + '\n<details><summary>ℹ️ About Codex in GitHub</summary>' + prose + '</details>';
    const result = gate({ body }).status;
    assert.notEqual(result, 0, prose);
  }
});

test('missing populated companion keeps the newer negative observation', () => {
  const security = { commit_sha: sha, status: 'completed', has_any_findings: false, has_unresolved_findings: false };
  const old = comment(summary({ has_any_findings: true }, security).replaceAll(after, '2026-10-15T09:00:00Z'), { created_at: '2026-10-15T09:00:00Z', updated_at: '2026-10-15T10:05:00Z' });
  const clean = comment(summary().replaceAll(after, '2026-10-15T10:04:00Z'), { created_at: '2026-10-15T10:04:00Z', updated_at: '2026-10-15T10:04:00Z' });
  assert.notEqual(gate({ body: summary(), comments: [old, clean], formal: true }).status, 0);
  const newer = comment(summary().replaceAll(after, '2026-10-15T10:06:00Z'), { created_at: '2026-10-15T10:06:00Z', updated_at: '2026-10-15T10:06:00Z' });
  assert.equal(gate({ body: summary(), comments: [old, clean, newer], formal: true }).status, 0);
});


test('observed native closing catalog is bounded by whole verdict and exact SHA', () => {
  const closings = [":+1:", ":rocket:", ":tada:", "👍", "🚀", "🎉", "Already looking forward to the next diff.", "Another round soon, please!", "Bravo.", "Breezy!", "Can't wait for the next one!", "Chef's kiss.", "Delightful!", "Hooray!", "Keep it up!", "Keep them coming!", "More of your lovely PRs please.", "Nice work!", "Swish!", "What shall we delve into next?", "You're on a roll."];
  for (const closing of closings) {
    const body = `<!-- codex-review-receipt:v1 -->\nCodex Review: Didn't find any major issues. ${closing}\n\n**Reviewed commit:** \`${sha}\``;
    assert.equal(classifyReceipt(comment(body), sha, marker), 'pass', closing);
    assert.equal(classifyReceipt(comment(body + '\n[View task →](https://chatgpt.com/s/cd_' + 'a'.repeat(32) + ')'), sha, marker), 'pass', closing);
    for (const invalid of [body.replace(closing + '\n', closing + ' Authentication leaks credentials.\n'), body.replace(sha, 'a'.repeat(40)), body + '\nP1 defect', body + '\n[View task →](https://example.test/task)']) assert.notEqual(classifyReceipt(comment(invalid), sha, marker), 'pass', invalid);
  }
});

test('null completion pairs only with immutable exact-head receipt from its own window', () => {
  const lifecycle = comment(summary({has_any_findings: null, has_unresolved_findings: null}), {updated_at: '2026-10-15T10:03:00Z'});
  const valid = comment(`<!-- codex-review-receipt:v1 -->\nCodex Review: Didn't find any major issues. Bravo.\n\n**Reviewed commit:** \`${sha}\``);
  assert.notEqual(selectSummary([lifecycle], sha, marker), 'pass');
  assert.equal(selectSummary([valid, lifecycle], sha, marker), 'pass');
  for (const trigger of ['Manual request', 'Automatic review', 'PR opened']) {
    assert.equal(classifyReceipt(comment(summary().replaceAll('Manual request', trigger)), sha, marker), 'pass');
    assert.equal(selectSummary([valid, {...lifecycle, body: lifecycle.body.replaceAll('Manual request', trigger)}], sha, marker), 'pass');
  }
  for (const invalid of [{...valid, updated_at: '2026-10-15T10:02:00Z'}, {...valid, body: valid.body.replace(sha, 'a'.repeat(40))}, {...valid, created_at: '2026-10-15T10:02:00Z', updated_at: '2026-10-15T10:02:00Z'}]) assert.notEqual(selectSummary([invalid, lifecycle], sha, marker), 'pass');
  assert.notEqual(selectSummary([valid, {...lifecycle, body: lifecycle.body + '\nUnknown text.'}], sha, marker), 'pass');
});


test('unknown presentation cannot backdate a negative before its observed edit', () => {
  const old = comment(summary({has_any_findings: true}).replaceAll(after, '2026-10-15T09:00:00Z') + '\n<details><summary>ℹ️ About Codex in GitHub</summary>A pleasant review.</details>', {created_at: '2026-10-15T09:00:00Z', updated_at: '2026-10-15T12:00:00Z'});
  assert.notEqual(gate({body: '', comments: [old, comment(summary())]}).status, 0);
  const equal = comment(summary().replaceAll(after, '2026-10-15T12:00:00Z'), {created_at: '2026-10-15T12:00:00Z', updated_at: '2026-10-15T12:00:00Z'});
  assert.notEqual(gate({body: '', comments: [old, equal]}).status, 0);
  const fresh = comment(summary().replaceAll(after, '2026-10-15T13:00:00Z'), {created_at: '2026-10-15T13:00:00Z', updated_at: '2026-10-15T13:00:00Z'});
  assert.equal(gate({body: '', comments: [old, fresh]}).status, 0);
});


test('completed null lifecycle never erases companion findings across repeated requests', () => {
  const full = { commit_sha: sha, status: 'completed', has_any_findings: false, has_unresolved_findings: false };
  const lifecycle = { ...full, has_any_findings: null, has_unresolved_findings: null };
  const securityRow = (time) => '\n| 🛡️ **Security Review** | ✅ **Completed** <relative-time datetime="' + time + '">' + time + '</relative-time> | `' + sha.slice(0, 7) + '` | Manual request |';
  const oldAt = '2026-10-15T09:00:00Z', clearAt = '2026-10-15T10:03:00Z';
  for (const finding of ['code_review', 'security_review']) {
    const state = finding === 'code_review' ? [{ ...full, has_any_findings: true, has_unresolved_findings: true }, lifecycle] : [lifecycle, { ...full, has_any_findings: true, has_unresolved_findings: true }];
    const old = comment(summary(...state).replaceAll(after, oldAt) + securityRow(oldAt), { id: 901, created_at: oldAt, updated_at: oldAt });
    const blocked = gate({ body: '', formal: true, comments: [old] });
    assert.equal(blocked.status, 1, finding + blocked.stdout + blocked.stderr);
    const clear = comment(summary(full, full).replaceAll(after, clearAt) + securityRow(clearAt), { id: 902, created_at: clearAt, updated_at: clearAt });
    const recovered = gate({ body: '', formal: true, comments: [old, clear] });
    assert.equal(recovered.status, 0, finding + recovered.stdout + recovered.stderr);
  }
});


test('rejected legacy presentation keeps its observed edit clock', () => {
  const oldAt = '2026-10-15T09:00:00Z', observedAt = '2026-10-15T12:00:00Z';
  const rejected = comment("Codex Review: Didn't find any major issues.\n\n<details><summary>About Codex in GitHub</summary>Unknown presentation.</details>", { id: 901, created_at: oldAt, updated_at: observedAt });
  for (const time of ['2026-10-15T11:00:00Z', observedAt, '2026-10-15T12:01:00Z']) {
    const clean = comment(legacy, { id: 902, created_at: time, updated_at: time });
    const outcome = gate({ body: '', comments: [rejected, clean] });
    assert.equal(outcome.status, time > observedAt ? 0 : 1, time + outcome.stdout + outcome.stderr);
  }
  const known = comment("Codex Review: Didn't find any major issues.\n" + observed.receipt.slice(observed.receipt.indexOf('<details>')), { id: 903, created_at: oldAt, updated_at: observedAt });
  const intervening = comment(legacy, { id: 904, created_at: '2026-10-15T11:00:00Z', updated_at: '2026-10-15T11:00:00Z' });
  const outcome = gate({ body: '', comments: [known, intervening] });
  assert.equal(outcome.status, 0, outcome.stdout + outcome.stderr);
});


test('late receipts cannot retire an unpaired null lifecycle', async () => {
  const completed = Date.parse(after);
  const observedAt = new Date(completed + 60000).toISOString();
  const lifecycle = comment(summary({ has_any_findings: null, has_unresolved_findings: null }), { id: 901, created_at: after, updated_at: observedAt });
  const lateAt = new Date(completed + 180000).toISOString();
  const late = comment(receipt, { id: 902, created_at: lateAt, updated_at: lateAt });
  const intermediateAt = new Date(completed + 30000).toISOString();
  const intermediate = comment(summary().replaceAll(after, intermediateAt), { id: 905, created_at: intermediateAt, updated_at: intermediateAt });
  const equal = comment(summary().replaceAll(after, observedAt), { id: 903, created_at: observedAt, updated_at: observedAt });
  const freshAt = new Date(completed + 120000).toISOString();
  const fresh = comment(summary().replaceAll(after, freshAt), { id: 904, created_at: freshAt, updated_at: freshAt });
  for (const [comments, expected] of [[[lifecycle, late], false], [[lifecycle, late, intermediate], false], [[lifecycle, late, equal], false], [[lifecycle, late, fresh], true]]) {
    const outcome = gate({ body: '', comments }); assert.equal(outcome.status, expected ? 0 : 1, outcome.stdout + outcome.stderr);
  }
});


test('security status requires a matching observed completion timestamp', () => {
  const security = { commit_sha: sha, has_any_findings: false, has_unresolved_findings: false, status: 'completed' };
  const row = (time, display = time) => `| 🔒 **Security Review** | ✅ **Completed** <relative-time datetime="${time}">${display}</relative-time> | \`${sha.slice(0, 7)}\` | Manual request |`;
  const body = (status) => summary({}, security) + '\n' + status;
  for (const status of [row(after), row('2026-10-15T10:01:00.999Z'), row('2026-10-15T09:30:00Z')]) {
    assert.equal(accepts(comment(body(status)), sha, marker), true);
    const result = gate({ body: body(status) }); assert.equal(result.status, 0, result.stdout + result.stderr);
  }
  const fractionalObservation = '2026-10-15T10:01:00.500Z';
  for (const section of ['code_review', 'security_review']) {
    for (const [completion, expected] of [['2026-10-15T10:01:00.999Z', true], ['2026-10-15T10:01:01.100Z', false]]) {
      let rendered = body(row(after));
      if (section === 'code_review') rendered = rendered.replace(after, completion).replace(after, completion);
      else rendered = body(row(completion));
      const record = comment(rendered, { id: 925, updated_at: fractionalObservation });
      assert.equal(accepts(record, sha, marker), expected, section + completion);
      const result = gate({ body: body(row(after)), comments: [record] }); assert.equal(result.status === 0, expected, section + completion + result.stdout + result.stderr);
    }
  }
  for (const status of [row('invalid', 'P1: Do not merge'), row('invalid'), row(after, 'P1: Do not merge'), row(after, before), row('2026-10-15T10:01:01Z'), row('2026-10-15T10:02:00Z'), row('2026-02-30T10:00:00Z'), row(after).replace(/ <relative-time[^>]*>[^<]*<\/relative-time>/, '')]) {
    assert.equal(accepts(comment(body(status)), sha, marker), false);
    const result = gate({ body: body(status) }); assert.notEqual(result.status, 0, status + result.stdout + result.stderr);
  }
});


test('null lifecycle retires independently when code and security clear in separate snapshots', () => {
  const at = (minute) => `2026-10-15T10:0${minute}:00Z`;
  const clean = { commit_sha: sha, has_any_findings: false, has_unresolved_findings: false, status: 'completed' };
  const row = (time) => `| 🔒 **Security Review** | ✅ **Completed** <relative-time datetime="${time}">${time}</relative-time> | \`${sha.slice(0, 7)}\` | Manual request |`;
  const snapshot = (code, security, codeAt, secAt, created, updated, id) => comment(summary(code, security).replaceAll(after, codeAt) + (secAt ? '\n' + row(secAt) : ''), { id, created_at: created, updated_at: updated });
  const lifecycle = snapshot({ has_any_findings: null, has_unresolved_findings: null }, { commit_sha: null, has_any_findings: null, has_unresolved_findings: null, status: null }, at(2), null, at(2), at(3), 920);
  const codeClear = snapshot({}, { ...clean, has_any_findings: true, has_unresolved_findings: true }, at(4), at(4), at(4), at(4), 921);
  const secClear = snapshot({}, clean, at(2), at(5), at(2), at(5), 922);
  const current = comment(receipt, { id: 923, created_at: at(6), updated_at: at(6) });
  const equalCode = snapshot({}, { ...clean, has_any_findings: true, has_unresolved_findings: true }, at(3), at(3), at(3), at(3), 924);
  for (const [comments, expected] of [[[lifecycle, codeClear, current], false], [[lifecycle, secClear, current], false], [[lifecycle, equalCode, secClear, current], false], [[lifecycle, codeClear, secClear, current], true]]) {
    const result = gate({ body: '', comments }); assert.equal(result.status, expected ? 0 : 1, result.stdout + result.stderr);
  }
});


test('negative heading whitespace retains both section findings until newer own clear', () => {
  const at = (minute) => `2026-10-15T10:0${minute}:00Z`;
  const clean = { commit_sha: sha, has_any_findings: false, has_unresolved_findings: false, status: 'completed' };
  const finding = { ...clean, has_any_findings: true, has_unresolved_findings: true };
  const row = (time) => `| 🔒 **Security Review** | ✅ **Completed** <relative-time datetime="${time}">${time}</relative-time> | \`${sha.slice(0, 7)}\` | Manual request |`;
  for (const kind of ['code_review', 'security_review']) {
    const raw = summary(kind === 'code_review' ? finding : {}, kind === 'security_review' ? finding : clean).replaceAll(after, at(2)) + '\n' + row(at(2));
    for (const ending of ['\n', '  \n', '\r\n', '  \r\n']) {
      const negative = comment(raw.replace('## Codex Review Summary\n', '## Codex Review Summary' + ending) + '\nUncatalogued presentation.', { id: 940, created_at: at(2), updated_at: at(4) });
      const laterReceipt = comment(receipt, { id: 941, created_at: at(5), updated_at: at(5) });
      const clearAt = (minute) => comment(summary({}, clean).replaceAll(after, at(minute)) + '\n' + row(at(minute)), { id: 942 + minute, created_at: at(minute), updated_at: at(minute) });
      for (const [extra, expected] of [[[], false], [[clearAt(3)], false], [[clearAt(4)], false], [[clearAt(6)], true]]) {
        const result = gate({ body: '', comments: [negative, laterReceipt, ...extra] });
        assert.equal(result.status === 0, expected, kind + JSON.stringify(ending) + result.stdout + result.stderr);
      }
    }
  }
});


test('running companion rows cannot erase a nonempty trailing cell during historical clear', () => {
  const at = (hour) => `2026-10-15T${hour}:00:00Z`;
  const clean = { commit_sha: sha, has_any_findings: false, has_unresolved_findings: false, status: 'completed' };
  const finding = { ...clean, has_any_findings: true, has_unresolved_findings: true };
  const snapshot = (code, security, time) => {
    const completed = `<relative-time datetime="${time}">${time}</relative-time>`;
    let body = summary(code, security).replaceAll(after, time) + `\n| 🔒 **Security Review** | ${security.status === 'completed' ? '✅ **Completed**' : '🔄 **Running** since'} ${completed} | \`${sha.slice(0, 7)}\` | Manual request |`;
    if (code.status !== 'completed') body = body.split('\n').map(line => line.includes('**Code Review**') ? line.replace('✅ **Completed**', '🔄 **Running** since') : line).join('\n');
    return body;
  };
  for (const kind of ['code_review', 'security_review']) for (const status of ['running', 'in_progress']) {
    const other = kind === 'code_review' ? 'security_review' : 'code_review';
    const oldState = { code_review: clean, security_review: clean, [kind]: finding };
    const clearState = { code_review: clean, security_review: clean, [other]: { ...clean, status } };
    const old = comment(snapshot(oldState.code_review, oldState.security_review, at('08')), { id: 960, created_at: at('08'), updated_at: at('08') });
    const current = comment(receipt, { id: 962, created_at: at('11'), updated_at: at('11') });
    for (const suffix of ['', ' P1: Do not merge', ' Uncatalogued presentation.']) {
      const rendered = snapshot(clearState.code_review, clearState.security_review, at('09')).split('\n').map(line => line.includes('**' + (other === 'code_review' ? 'Code' : 'Security') + ' Review**') ? line + suffix : line).join('\n');
      const candidate = comment(rendered, { id: 961, created_at: at('09'), updated_at: at('09') });
      const result = gate({ body: '', comments: [old, candidate, current] });
      assert.equal(result.status === 0, suffix === '', kind + status + suffix + result.stdout + result.stderr);
      if (!suffix) {
        for (const [runningAt, expected] of [['2026-10-15T09:00:00.999Z', true], ['2026-10-15T09:00:01.000Z', false]]) {
          const body = rendered.split('\n').map(line => line.includes('**' + (other === 'code_review' ? 'Code' : 'Security') + ' Review**') ? line.replaceAll(at('09'), runningAt) : line).join('\n');
          const fractional = { ...candidate, body, updated_at: '2026-10-15T09:00:00.999Z' };
          const boundary = gate({ body: '', comments: [old, fractional, current] }); assert.equal(boundary.status === 0, expected, kind + status + runningAt + boundary.stdout + boundary.stderr);
        }
      }
      if (suffix) {
        const equal = comment(snapshot(clean, clean, at('08')), { id: 963, created_at: at('08'), updated_at: at('08') });
        assert.notEqual(gate({ body: '', comments: [old, candidate, current, equal] }).status, 0);
        const recoveredAt = '2026-10-15T09:30:00Z';
        const recovered = comment(snapshot(clean, clean, recoveredAt), { id: 964, created_at: recoveredAt, updated_at: recoveredAt });
        const outcome = gate({ body: '', comments: [old, candidate, current, recovered] });
        assert.equal(outcome.status, 0, outcome.stdout + outcome.stderr);
      }
    }
  }
});
