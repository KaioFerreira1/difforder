import { spawnSync } from 'node:child_process';
import readline from 'node:readline';
import { formatTerminal } from './formatters/terminal.js';
import type { AnalysisOptions, AnalysisResult } from './types.js';

function buildFileGitDiffArgs(filePath: string, options: AnalysisOptions): string[] {
  if (options.staged) return ['diff', '--cached', '--', filePath];
  if (options.ref) return ['diff', options.ref, '--', filePath];
  return ['diff', 'HEAD', '--', filePath];
}

/**
 * Zero-dependency interactive terminal walkthrough (`difforder review`).
 * Lets reviewers step through files in topological order, inspect each file's git diff,
 * view untouched blast-radius dependents, and check files off as reviewed.
 */
export async function runInteractiveReview(
  result: AnalysisResult,
  options: AnalysisOptions
): Promise<number> {
  if (!process.stdin.isTTY || !process.stdout.isTTY || result.steps.length === 0) {
    process.stdout.write(formatTerminal(result));
    return 0;
  }

  let selectedIdx = 0;
  let showBlast = true;
  const reviewed = new Set<string>();

  const render = (): void => {
    const out: string[] = [];
    out.push('\x1b[2J\x1b[H'); // clear screen & home cursor
    out.push(
      `\x1b[1m\x1b[36mdifforder review\x1b[0m \x1b[2m· ${result.refSpec} · ` +
        `${reviewed.size}/${result.steps.length} reviewed · ` +
        `${result.alphabeticalInversions} → ${result.remainingInversions} inversions\x1b[0m`
    );

    if (result.breakingExports.length > 0) {
      out.push(
        `\x1b[31m\x1b[1m⚠ ${result.breakingExports.length} breaking export removal(s) affecting untouched files!\x1b[0m`
      );
    }

    out.push(
      `\x1b[2mKeys: [j/↓] next  [k/↑] prev  [Enter/d] view diff  [x/Space] mark reviewed  [b] blast radius  [q] quit\x1b[0m`
    );
    out.push(`\x1b[90m${'─'.repeat(78)}\x1b[0m`);

    const maxVisible = Math.max(8, (process.stdout.rows || 28) - 13);
    const start = Math.max(
      0,
      Math.min(selectedIdx - Math.floor(maxVisible / 2), Math.max(0, result.steps.length - maxVisible))
    );
    const slice = result.steps.slice(start, start + maxVisible);

    for (let i = 0; i < slice.length; i++) {
      const idx = start + i;
      const step = slice[i]!;
      const isSelected = idx === selectedIdx;
      const isDone = reviewed.has(step.path);
      const pointer = isSelected ? '\x1b[36m▶\x1b[0m' : ' ';
      const box = isDone ? '\x1b[32m[✓]\x1b[0m' : '[ ]';
      const num = String(step.index).padStart(2, '0');
      const pathStyle = isSelected ? '\x1b[1m\x1b[97m' : isDone ? '\x1b[2m' : '';
      const riskTag = step.risks.some((r) => r.severity === 'high') ? ' \x1b[31m[RISK]\x1b[0m' : '';
      out.push(
        `${pointer} ${box} \x1b[36m${num}.\x1b[0m ${pathStyle}${step.path}\x1b[0m ` +
          `\x1b[2m[${step.layer}]\x1b[0m \x1b[32m+${step.additions}\x1b[0m \x1b[31m-${step.deletions}\x1b[0m${riskTag}`
      );
    }

    const current = result.steps[selectedIdx]!;
    out.push(`\x1b[90m${'─'.repeat(78)}\x1b[0m`);
    out.push(`\x1b[1mWhy now:\x1b[0m ${current.reason}`);

    if (current.dependsOnInDiff.length > 0) {
      out.push(`\x1b[2mDepends on:\x1b[0m ${current.dependsOnInDiff.join(', ')}`);
    }
    if (current.removedExports.length > 0) {
      out.push(`\x1b[31mRemoved exports:\x1b[0m ${current.removedExports.join(', ')}`);
    }
    if (showBlast) {
      const blastHits = result.blastRadius.filter((b) =>
        b.directDepsChanged.includes(current.path)
      );
      if (blastHits.length > 0) {
        out.push(
          `\x1b[33mUntouched blast radius (${blastHits.length}):\x1b[0m ` +
            blastHits
              .slice(0, 4)
              .map((b) => b.path)
              .join(', ') +
            (blastHits.length > 4 ? ` (+${blastHits.length - 4} more)` : '')
        );
      }
    }

    process.stdout.write(out.join('\n') + '\n');
  };

  return await new Promise<number>((resolve) => {
    readline.emitKeypressEvents(process.stdin);
    if (process.stdin.isTTY) {
      process.stdin.setRawMode(true);
    }
    process.stdin.resume();
    process.stdout.write('\x1b[?25l'); // hide cursor

    const cleanup = (): void => {
      process.stdout.write('\x1b[?25h\x1b[0m'); // show cursor
      if (process.stdin.isTTY) {
        process.stdin.setRawMode(false);
      }
      process.stdin.pause();
      process.stdin.removeListener('keypress', onKeypress);
    };

    const openFileDiff = (): void => {
      const step = result.steps[selectedIdx]!;
      cleanup();
      process.stdout.write('\x1b[2J\x1b[H');
      spawnSync('git', buildFileGitDiffArgs(step.path, options), {
        cwd: result.repoRoot,
        windowsHide: true,
        stdio: 'inherit'
      });
      // Re-attach TUI
      readline.emitKeypressEvents(process.stdin);
      if (process.stdin.isTTY) {
        process.stdin.setRawMode(true);
      }
      process.stdin.resume();
      process.stdout.write('\x1b[?25l');
      process.stdin.on('keypress', onKeypress);
      render();
    };

    const onKeypress = (str: string, key: readline.Key): void => {
      if (key.ctrl && key.name === 'c') {
        cleanup();
        resolve(0);
        return;
      }

      if (str === 'q' || key.name === 'escape') {
        cleanup();
        resolve(0);
        return;
      }

      if (str === 'j' || key.name === 'down') {
        selectedIdx = Math.min(result.steps.length - 1, selectedIdx + 1);
        render();
      } else if (str === 'k' || key.name === 'up') {
        selectedIdx = Math.max(0, selectedIdx - 1);
        render();
      } else if (str === 'x' || str === ' ') {
        const p = result.steps[selectedIdx]!.path;
        if (reviewed.has(p)) reviewed.delete(p);
        else reviewed.add(p);
        render();
      } else if (str === 'b') {
        showBlast = !showBlast;
        render();
      } else if (str === 'd' || key.name === 'return') {
        openFileDiff();
      }
    };

    process.stdin.on('keypress', onKeypress);
    render();
  });
}
