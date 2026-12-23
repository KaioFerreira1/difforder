import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { analyzeDiff } from './analyzer.js';
import { STICKY_COMMENT_MARKER, formatMarkdown } from './formatters/markdown.js';

interface PullRequestEventPayload {
  pull_request?: {
    number: number;
    html_url: string;
    base?: { sha?: string; ref?: string };
    head?: { sha?: string; ref?: string };
  };
  repository?: {
    full_name?: string;
  };
}

interface GitHubIssueComment {
  id: number;
  body?: string;
}

function getInput(name: string, fallback = ''): string {
  const envKey = `INPUT_${name.replace(/ /g, '_').toUpperCase()}`;
  const envKeyHyphen = `INPUT_${name.replace(/-/g, '_').toUpperCase()}`;
  const raw = process.env[envKey] ?? process.env[envKeyHyphen];
  return (raw ?? fallback).trim();
}

function getBoolInput(name: string, fallback: boolean): boolean {
  const val = getInput(name);
  if (!val) return fallback;
  return val.toLowerCase() === 'true' || val === '1';
}

function writeOutput(name: string, value: string | number): void {
  const outPath = process.env.GITHUB_OUTPUT;
  if (!outPath) return;
  appendFileSync(outPath, `${name}=${String(value)}\n`, 'utf8');
}

function writeStepSummary(markdown: string): void {
  const summaryPath = process.env.GITHUB_STEP_SUMMARY;
  if (!summaryPath) return;
  appendFileSync(summaryPath, `${markdown}\n\n`, 'utf8');
}

function loadEventPayload(): PullRequestEventPayload {
  const eventPath = process.env.GITHUB_EVENT_PATH;
  if (!eventPath || !existsSync(eventPath)) {
    return {};
  }
  try {
    return JSON.parse(readFileSync(eventPath, 'utf8')) as PullRequestEventPayload;
  } catch {
    return {};
  }
}

async function upsertPrComment(params: {
  apiUrl: string;
  repo: string;
  prNumber: number;
  token: string;
  body: string;
  sticky: boolean;
}): Promise<void> {
  const { apiUrl, repo, prNumber, token, body, sticky } = params;
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token}`,
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'difforder-github-action'
  };

  let existingCommentId: number | null = null;

  if (sticky) {
    const listUrl = `${apiUrl}/repos/${repo}/issues/${prNumber}/comments?per_page=100`;
    const listRes = await fetch(listUrl, { headers });
    if (listRes.ok) {
      const comments = (await listRes.json()) as GitHubIssueComment[];
      const match = comments.find((c) => c.body?.includes(STICKY_COMMENT_MARKER));
      if (match) {
        existingCommentId = match.id;
      }
    }
  }

  const targetUrl = existingCommentId
    ? `${apiUrl}/repos/${repo}/issues/comments/${existingCommentId}`
    : `${apiUrl}/repos/${repo}/issues/${prNumber}/comments`;
  const method = existingCommentId ? 'PATCH' : 'POST';

  const res = await fetch(targetUrl, {
    method,
    headers: {
      ...headers,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ body })
  });

  if (!res.ok) {
    const text = await res.text();
    if (res.status === 403) {
      throw new Error(
        `GitHub API returned 403 Forbidden while posting PR comment. Ensure your workflow grants:\n` +
          `  permissions:\n    pull-requests: write\nDetails: ${text}`
      );
    }
    throw new Error(`GitHub API ${method} ${targetUrl} failed (${res.status}): ${text}`);
  }

  console.log(
    existingCommentId
      ? `difforder: updated sticky review-order comment #${existingCommentId} on PR #${prNumber}`
      : `difforder: posted guided review-order comment on PR #${prNumber}`
  );
}

async function main(): Promise<void> {
  const token = getInput('github-token') || process.env.GITHUB_TOKEN || '';
  const baseRefOverride = getInput('base-ref');
  const includeMermaid = getBoolInput('include-mermaid', true);
  const maxBlastRadius = Number.parseInt(getInput('max-blast-radius', '15'), 10) || 15;
  const depth = Number.parseInt(getInput('blast-depth', '2'), 10);
  const blastDepth = Number.isFinite(depth) ? Math.max(0, Math.min(5, depth)) : 2;
  const failOnCycles = getBoolInput('fail-on-cycles', false);
  const failOnBreaking = getBoolInput('fail-on-breaking', false);
  const commentMode = (getInput('comment-mode', 'sticky') || 'sticky').toLowerCase();

  const event = loadEventPayload();
  const pr = event.pull_request;
  const repo = process.env.GITHUB_REPOSITORY || event.repository?.full_name || '';
  const apiUrl = (process.env.GITHUB_API_URL || 'https://api.github.com').replace(/\/+$/, '');

  let refSpec = baseRefOverride;
  if (!refSpec && pr?.base?.sha && pr?.head?.sha) {
    refSpec = `${pr.base.sha}...${pr.head.sha}`;
  } else if (!refSpec && process.env.GITHUB_BASE_REF) {
    refSpec = `origin/${process.env.GITHUB_BASE_REF}...HEAD`;
  } else if (!refSpec) {
    refSpec = 'HEAD~1...HEAD';
  }

  console.log(`difforder: analyzing git diff for "${refSpec}"...`);

  const result = analyzeDiff({
    cwd: process.cwd(),
    ref: refSpec,
    maxBlastRadiusDepth: blastDepth
  });

  const markdown = formatMarkdown(result, {
    prUrl: pr?.html_url,
    includeMermaid,
    maxBlastRadius,
    includeStickyMarker: true
  });

  writeStepSummary(markdown);
  writeOutput('files', result.totalFiles);
  writeOutput('inversions_fixed', Math.max(0, result.alphabeticalInversions - result.remainingInversions));
  writeOutput('cycles', result.cycles.length);
  writeOutput('blast_radius', result.blastRadius.length);
  writeOutput('breaking_exports', result.breakingExports.length);
  writeOutput('risk_signals', result.risks.length);
  writeOutput('estimated_minutes', result.estimatedMinutes);

  console.log(
    `difforder: ordered ${result.totalFiles} files (${result.alphabeticalInversions} -> ${result.remainingInversions} inversions, ${result.blastRadius.length} untouched blast-radius files, ${result.breakingExports.length} breaking exports)`
  );

  if (commentMode !== 'summary-only' && pr?.number && repo) {
    if (!token) {
      console.warn('difforder: skipping PR comment (no github-token provided).');
    } else {
      await upsertPrComment({
        apiUrl,
        repo,
        prNumber: pr.number,
        token,
        body: markdown,
        sticky: commentMode !== 'new'
      });
    }
  }

  if (failOnBreaking && result.breakingExports.length > 0) {
    console.error(
      `difforder: failing job because fail-on-breaking=true and ${result.breakingExports.length} breaking export removal(s) affect untouched files.`
    );
    process.exitCode = 1;
    return;
  }

  if (failOnCycles && result.cycles.length > 0) {
    console.error(
      `difforder: failing job because fail-on-cycles=true and ${result.cycles.length} cycle group(s) were found.`
    );
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(`difforder action error: ${(err as Error).message}`);
  process.exitCode = 1;
});
