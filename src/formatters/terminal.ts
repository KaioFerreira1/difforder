import path from 'node:path';
import { LAYER_METADATA } from '../layers.js';
import type { AnalysisResult, ArchitecturalLayer, ChangeStatus } from '../types.js';

export interface TerminalFormatOptions {
  color?: boolean;
  maxBlastRadius?: number;
}

interface AnsiPalette {
  reset: string;
  bold: string;
  dim: string;
  cyan: string;
  green: string;
  red: string;
  yellow: string;
  blue: string;
  magenta: string;
  gray: string;
  white: string;
}

function createPalette(enabled: boolean): AnsiPalette {
  if (!enabled) {
    return {
      reset: '',
      bold: '',
      dim: '',
      cyan: '',
      green: '',
      red: '',
      yellow: '',
      blue: '',
      magenta: '',
      gray: '',
      white: ''
    };
  }
  return {
    reset: '\x1b[0m',
    bold: '\x1b[1m',
    dim: '\x1b[2m',
    cyan: '\x1b[36m',
    green: '\x1b[32m',
    red: '\x1b[31m',
    yellow: '\x1b[33m',
    blue: '\x1b[34m',
    magenta: '\x1b[35m',
    gray: '\x1b[90m',
    white: '\x1b[97m'
  };
}

function colorForStatus(status: ChangeStatus, c: AnsiPalette): string {
  switch (status) {
    case 'A':
      return `${c.green}A${c.reset}`;
    case 'D':
      return `${c.red}D${c.reset}`;
    case 'R':
    case 'C':
      return `${c.magenta}${status}${c.reset}`;
    default:
      return `${c.yellow}${status}${c.reset}`;
  }
}

function colorForLayer(layer: ArchitecturalLayer, c: AnsiPalette): string {
  const label = LAYER_METADATA[layer].id;
  switch (layer) {
    case 'config':
      return `${c.magenta}${label}${c.reset}`;
    case 'types':
      return `${c.blue}${label}${c.reset}`;
    case 'core':
      return `${c.cyan}${label}${c.reset}`;
    case 'service':
      return `${c.green}${label}${c.reset}`;
    case 'ui':
      return `${c.yellow}${label}${c.reset}`;
    case 'test':
      return `${c.magenta}${label}${c.reset}`;
    default:
      return `${c.gray}${label}${c.reset}`;
  }
}

function formatFilePath(filePath: string, c: AnsiPalette): string {
  const dir = path.posix.dirname(filePath);
  const base = path.posix.basename(filePath);
  if (dir === '.') {
    return `${c.bold}${c.white}${base}${c.reset}`;
  }
  return `${c.dim}${dir}/${c.reset}${c.bold}${c.white}${base}${c.reset}`;
}

export function formatTerminal(
  result: AnalysisResult,
  options: TerminalFormatOptions = {}
): string {
  const shouldColor =
    options.color ??
    (process.stdout.isTTY === true && !process.env.NO_COLOR);
  const c = createPalette(shouldColor);
  const maxBlast = options.maxBlastRadius ?? 10;
  const lines: string[] = [];

  lines.push('');
  lines.push(
    `${c.bold}${c.cyan}difforder${c.reset} ${c.dim}· Guided Review Order (${result.refSpec})${c.reset}`
  );

  if (result.totalFiles === 0) {
    lines.push(`${c.dim}No changed files found for "${result.refSpec}".${c.reset}`);
    lines.push(
      `${c.dim}Try: difforder main...HEAD  |  difforder HEAD~1  |  difforder --staged${c.reset}`
    );
    lines.push('');
    return lines.join('\n');
  }

  const invSummary =
    result.alphabeticalInversions > 0
      ? `${c.yellow}${result.alphabeticalInversions} alphabetical inversions${c.reset} ${c.dim}→${c.reset} ${c.green}${result.remainingInversions}${c.reset}`
      : `${c.green}0 dependency inversions${c.reset}`;

  lines.push(
    `${c.bold}${result.totalFiles}${c.reset} files ` +
      `(${c.green}+${result.totalAdditions}${c.reset} ${c.red}-${result.totalDeletions}${c.reset}) ` +
      `${c.dim}·${c.reset} ~${result.estimatedMinutes} min review ` +
      `${c.dim}·${c.reset} ${invSummary}`
  );

  if (result.cycles.length > 0) {
    lines.push(
      `${c.yellow}⚠ ${result.cycles.length} circular dependency ${
        result.cycles.length === 1 ? 'group' : 'groups'
      } detected and grouped atomically${c.reset}`
    );
  }

  if (result.breakingExports.length > 0) {
    lines.push('');
    lines.push(`${c.bold}${c.red}⚠ BREAKING EXPORT REMOVALS (${result.breakingExports.length})${c.reset}`);
    for (const alert of result.breakingExports) {
      const syms = alert.removedExports.join(', ');
      const targets = alert.referencedByUntouched.map((u) => u.file).join(', ');
      lines.push(
        `  ${c.red}✖${c.reset} ${c.bold}${alert.file}${c.reset} removed ${c.red}${syms}${c.reset}`
      );
      lines.push(`    ${c.dim}still referenced by untouched:${c.reset} ${c.yellow}${targets}${c.reset}`);
    }
  }

  lines.push(`${c.gray}${'─'.repeat(72)}${c.reset}`);

  const highImpactSet = new Set(result.highImpactFiles);

  for (const phase of result.phases) {
    lines.push('');
    lines.push(`${c.bold}${phase.title}${c.reset} ${c.dim}— ${phase.description}${c.reset}`);

    for (const step of phase.steps) {
      const num = String(step.index).padStart(2, '0');
      const status = colorForStatus(step.status, c);
      const fileDisplay = formatFilePath(step.path, c);
      const statDisplay = step.binary
        ? `${c.dim}binary${c.reset}`
        : `${c.green}+${step.additions}${c.reset} ${c.red}-${step.deletions}${c.reset}`;
      const layerTag = `[${colorForLayer(step.layer, c)}]`;

      const badges: string[] = [];
      if (step.removedExports.length > 0) {
        badges.push(`${c.red}✖ -${step.removedExports.length} export${step.removedExports.length > 1 ? 's' : ''}${c.reset}`);
      }
      if (highImpactSet.has(step.path)) {
        badges.push(`${c.yellow}★ high-impact${c.reset}`);
      }
      if (step.cycleId !== null) {
        badges.push(`${c.yellow}↻ cycle #${step.cycleId}${c.reset}`);
      }
      const badgeSuffix = badges.length > 0 ? `  ${badges.join(' ')}` : '';

      lines.push(`  ${c.cyan}${num}.${c.reset} [${status}] ${fileDisplay}  ${layerTag}  ${statDisplay}${badgeSuffix}`);
      lines.push(`      ${c.dim}↳ ${step.reason}${c.reset}`);

      if (step.exportedSymbols.length > 0 && !step.generated) {
        const preview = step.exportedSymbols.slice(0, 5).join(', ');
        const more = step.exportedSymbols.length > 5 ? ', …' : '';
        lines.push(`      ${c.gray}exports: ${preview}${more}${c.reset}`);
      }
    }
  }

  // Dependency chains summary
  if (result.edges.length > 0) {
    lines.push('');
    lines.push(`${c.bold}Dependency Flow (${result.edges.length} internal edges)${c.reset}`);
    const edgePreview = result.edges.slice(0, 12);
    for (const edge of edgePreview) {
      // Display in reading direction: prerequisite -> consumer
      lines.push(
        `  ${c.cyan}${edge.to}${c.reset} ${c.dim}──▶${c.reset} ${edge.from}` +
          (edge.isTypeOnly ? ` ${c.dim}(type)${c.reset}` : '')
      );
    }
    if (result.edges.length > edgePreview.length) {
      lines.push(
        `  ${c.dim}… and ${result.edges.length - edgePreview.length} more edges${c.reset}`
      );
    }
  }

  // Blast radius
  if (result.blastRadius.length > 0) {
    lines.push('');
    lines.push(
      `${c.bold}${c.yellow}Blast Radius${c.reset} ${c.dim}(${result.blastRadius.length} untouched ${
        result.blastRadius.length === 1 ? 'file depends' : 'files depend'
      } on these changes)${c.reset}`
    );
    for (const entry of result.blastRadius.slice(0, maxBlast)) {
      const hop = entry.distance === 1 ? `${c.yellow}direct${c.reset}` : `${c.dim}${entry.distance}-hop${c.reset}`;
      const via = entry.directDepsChanged
        .slice(0, 2)
        .map((p) => path.posix.basename(p))
        .join(', ');
      lines.push(`  ${c.dim}•${c.reset} ${entry.path}  (${hop} via ${c.cyan}${via}${c.reset})`);
    }
    if (result.blastRadius.length > maxBlast) {
      lines.push(
        `  ${c.dim}… and ${result.blastRadius.length - maxBlast} more untouched files${c.reset}`
      );
    }
  }

  const notableRisks = result.risks.filter((r) => r.kind !== 'breaking-export' && r.kind !== 'circular-dep');
  if (notableRisks.length > 0) {
    lines.push('');
    lines.push(`${c.bold}Review Risk Signals (${notableRisks.length})${c.reset}`);
    for (const risk of notableRisks.slice(0, 8)) {
      const sevColor =
        risk.severity === 'high' ? c.red : risk.severity === 'medium' ? c.yellow : c.dim;
      lines.push(
        `  ${sevColor}[${risk.severity.toUpperCase()}]${c.reset} ${risk.file} — ${risk.message}`
      );
    }
  }

  lines.push('');
  lines.push(`${c.gray}${'─'.repeat(72)}${c.reset}`);
  lines.push(
    `${c.dim}Tip: run ${c.reset}${c.cyan}difforder review${c.reset}${c.dim} for interactive TUI, ${c.reset}${c.cyan}difforder diff${c.reset}${c.dim} for ordered git diff, or ${c.reset}${c.cyan}difforder --html${c.reset}${c.dim}.${c.reset}`
  );
  lines.push('');

  return lines.join('\n');
}
