import { createHash } from 'node:crypto';
import path from 'node:path';
import { LAYER_METADATA } from '../layers.js';
import type { AnalysisResult } from '../types.js';

export const STICKY_COMMENT_MARKER = '<!-- difforder:sticky -->';

export interface MarkdownFormatOptions {
  /** Base GitHub PR URL, e.g. https://github.com/owner/repo/pull/42 */
  prUrl?: string;
  includeMermaid?: boolean;
  maxMermaidNodes?: number;
  maxBlastRadius?: number;
  includeStickyMarker?: boolean;
}

/**
 * GitHub PR "Files changed" anchors are `#diff-${sha256(posixPath)}`.
 */
export function getGitHubDiffAnchor(filePath: string): string {
  const digest = createHash('sha256').update(filePath, 'utf8').digest('hex');
  return `diff-${digest}`;
}

function singleLine(value: string): string {
  return value.replace(/[\x00-\x1f\x7f]/g, (char) => '\\x' + char.charCodeAt(0).toString(16).padStart(2, '0'));
}

function code(value: string): string {
  const clean = singleLine(value).replace(/\|/g, '\\|');
  if (!clean.includes('`')) return '`' + clean + '`';
  const longest = clean.match(/`+/g)!.reduce((max, run) => Math.max(max, run.length), 0);
  const fence = '`'.repeat(longest + 1);
  return fence + ' ' + clean + ' ' + fence;
}

function prose(value: string): string {
  return singleLine(value).replace(/([\\`*_<>\[\]|])/g, '\\$1');
}

function escapeMermaidLabel(text: string): string {
  return singleLine(text).replace(/"/g, "'").replace(/[<>`]/g, '');
}

function buildMermaidDiagram(
  result: AnalysisResult,
  maxNodes: number
): string | null {
  const reviewableSteps = result.steps.filter((s) => !s.generated);
  if (reviewableSteps.length === 0) return null;

  const shownSteps = reviewableSteps.slice(0, maxNodes);
  const shownSet = new Set(shownSteps.map((s) => s.path));
  const idMap = new Map<string, string>();
  shownSteps.forEach((s, i) => idMap.set(s.path, `N${i + 1}`));

  const lines: string[] = [];
  lines.push('```mermaid');
  lines.push('flowchart LR');
  lines.push('  classDef config fill:#f3e8ff,stroke:#9333ea,color:#3b0764;');
  lines.push('  classDef types fill:#dbeafe,stroke:#2563eb,color:#1e3a8a;');
  lines.push('  classDef core fill:#cffafe,stroke:#0891b2,color:#164e63;');
  lines.push('  classDef service fill:#d1fae5,stroke:#059669,color:#064e3b;');
  lines.push('  classDef ui fill:#fef3c7,stroke:#d97706,color:#78350f;');
  lines.push('  classDef test fill:#fce7f3,stroke:#db2777,color:#831843;');
  lines.push('  classDef docs fill:#f1f5f9,stroke:#64748b,color:#334155;');
  lines.push('  classDef blast fill:#fff7ed,stroke:#ea580c,stroke-dasharray: 4 3,color:#7c2d12;');

  for (const step of shownSteps) {
    const id = idMap.get(step.path)!;
    const label = escapeMermaidLabel(`${step.index}. ${path.posix.basename(step.path)}`);
    lines.push(`  ${id}["${label}"]:::${step.layer}`);
  }

  let edgeCount = 0;
  for (const edge of result.edges) {
    if (!shownSet.has(edge.from) || !shownSet.has(edge.to)) continue;
    const depId = idMap.get(edge.to)!;
    const consumerId = idMap.get(edge.from)!;
    const arrow = edge.isTypeOnly ? '-.->' : '-->';
    lines.push(`  ${depId} ${arrow} ${consumerId}`);
    edgeCount++;
  }

  // Add top direct blast radius nodes so reviewers can see untouched impact
  const directBlast = result.blastRadius
    .filter((b) => b.distance === 1)
    .slice(0, 5);

  directBlast.forEach((entry, idx) => {
    const bId = `B${idx + 1}`;
    const label = escapeMermaidLabel(`untouched: ${path.posix.basename(entry.path)}`);
    lines.push(`  ${bId}["${label}"]:::blast`);
    for (const dep of entry.directDepsChanged) {
      const depId = idMap.get(dep);
      if (depId) {
        lines.push(`  ${depId} -.-> ${bId}`);
        edgeCount++;
      }
    }
  });

  if (edgeCount === 0) return null;

  lines.push('```');
  return lines.join('\n');
}

function formatFileLink(filePath: string, prUrl?: string): string {
  if (!prUrl || !/^https?:\/\/[^\s()<>]+$/i.test(prUrl)) return code(filePath);
  const cleanUrl = prUrl.replace(/\/+$/, '');
  const anchor = getGitHubDiffAnchor(filePath);
  return `[${code(filePath)}](${cleanUrl}/files#${anchor})`;
}

export function formatMarkdown(
  result: AnalysisResult,
  options: MarkdownFormatOptions = {}
): string {
  const {
    prUrl,
    includeMermaid = true,
    maxMermaidNodes = 25,
    maxBlastRadius = 15,
    includeStickyMarker = true
  } = options;

  const lines: string[] = [];

  if (includeStickyMarker) {
    lines.push(STICKY_COMMENT_MARKER);
  }

  lines.push('## Guided Review Order (`difforder`)');
  lines.push('');

  if (result.totalFiles === 0) {
    lines.push('_No changed files detected in this diff._');
    return lines.join('\n');
  }

  const inversionText =
    result.alphabeticalInversions > 0
      ? `**${result.alphabeticalInversions} → ${result.remainingInversions}** backwards reads eliminated`
      : '**0** dependency inversions';

  lines.push(
    `| Files | Diff Size | Est. Review | Alphabetical Inversions | Blast Radius |`
  );
  lines.push(`| :---: | :---: | :---: | :---: | :---: |`);
  lines.push(
    `| **${result.totalFiles}** (${result.reviewableFiles} core) | \`+${result.totalAdditions}\` / \`-${result.totalDeletions}\` | **~${result.estimatedMinutes} min** | ${inversionText} | **${result.blastRadius.length}** untouched |`
  );
  lines.push('');

  if (result.breakingExports.length > 0) {
    lines.push('> [!WARNING]');
    lines.push(
      `> **Potential Breaking Export Removal:** ${result.breakingExports.length} changed ${
        result.breakingExports.length === 1 ? 'file removed an export' : 'files removed exports'
      } still referenced by untouched files:`
    );
    for (const alert of result.breakingExports) {
      const syms = alert.removedExports.map(code).join(', ');
      const targets = alert.referencedByUntouched.map((u) => code(u.file)).join(', ');
      lines.push(`> - ${code(alert.file)} removed ${syms} → still referenced in ${targets}`);
    }
    lines.push('');
  }

  if (result.cycles.length > 0) {
    lines.push(
      `> **Note:** Detected **${result.cycles.length}** circular dependency ${
        result.cycles.length === 1 ? 'group' : 'groups'
      }. Files in a cycle are grouped consecutively so they can be reviewed together.`
    );
    lines.push('');
  }

  if (includeMermaid) {
    const diagram = buildMermaidDiagram(result, maxMermaidNodes);
    if (diagram) {
      lines.push('<details>');
      lines.push('<summary><strong>Dependency & Reading Flow Graph</strong> (read left → right)</summary>');
      lines.push('');
      lines.push(diagram);
      lines.push('');
      lines.push('</details>');
      lines.push('');
    }
  }

  const highImpactSet = new Set(result.highImpactFiles);

  for (const phase of result.phases) {
    lines.push(`### ${phase.title}`);
    lines.push(`_${phase.description}_`);
    lines.push('');

    for (const step of phase.steps) {
      const link = formatFileLink(step.path, prUrl);
      const stats = step.binary
        ? '`binary`'
        : `\`+${step.additions} -${step.deletions}\``;
      const layer = `\`${LAYER_METADATA[step.layer].id}\``;
      const badges: string[] = [];
      if (highImpactSet.has(step.path)) badges.push('`high-impact`');
      if (step.cycleId !== null) badges.push(`\`cycle #${step.cycleId}\``);
      const badgeStr = badges.length > 0 ? ` ${badges.join(' ')}` : '';

      lines.push(
        `- [ ] **${step.index}.** ${link} ${layer} ${stats}${badgeStr} — ${prose(step.reason)}`
      );
    }
    lines.push('');
  }

  if (result.blastRadius.length > 0) {
    lines.push('<details>');
    lines.push(
      `<summary><strong>Blast Radius: ${result.blastRadius.length} untouched ${
        result.blastRadius.length === 1 ? 'file depends' : 'files depend'
      } on these changes</strong></summary>`
    );
    lines.push('');
    lines.push('| Untouched File | Distance | Depends On Changed |');
    lines.push('| :--- | :---: | :--- |');
    for (const entry of result.blastRadius.slice(0, maxBlastRadius)) {
      const dist = entry.distance === 1 ? 'Direct (1-hop)' : `${entry.distance}-hop`;
      const deps = entry.directDepsChanged.map(code).join(', ');
      lines.push(`| ${code(entry.path)} | ${dist} | ${deps} |`);
    }
    if (result.blastRadius.length > maxBlastRadius) {
      lines.push(
        `| _… and ${result.blastRadius.length - maxBlastRadius} more_ | | |`
      );
    }
    lines.push('');
    lines.push('</details>');
    lines.push('');
  }

  const notableRisks = result.risks.filter(
    (r) => r.kind !== 'breaking-export' && r.kind !== 'circular-dep'
  );
  if (notableRisks.length > 0) {
    lines.push('<details>');
    lines.push(
      `<summary><strong>Review Risk Signals (${notableRisks.length})</strong></summary>`
    );
    lines.push('');
    for (const risk of notableRisks.slice(0, 12)) {
      lines.push(`- **${risk.severity.toUpperCase()}** ${code(risk.file)} — ${prose(risk.message)}`);
    }
    lines.push('');
    lines.push('</details>');
    lines.push('');
  }

  lines.push('---');
  lines.push(
    '<sub>Generated by <a href="https://github.com/KaioFerreira1/difforder">difforder</a>.</sub>'
  );

  return lines.join('\n');
}
