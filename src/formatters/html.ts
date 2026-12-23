import { createHash } from 'node:crypto';
import path from 'node:path';
import type { AnalysisResult } from '../types.js';
import type { HtmlFormatOptions, ReviewData } from '../review-types.js';
import { formatMarkdown } from './markdown.js';
import { shell } from './ui/shell.js';
import { styles } from './ui/styles.js';
import { icon } from './ui/icons.js';
import { preferenceSchema } from '../preferences.js';
import { preferences } from './ui/preferences.js';
import { settingsPanel } from './ui/settings-panel.js';
import { commands } from './ui/commands.js';
import { themes } from './ui/themes.js';
import { settingsStyles } from './ui/settings-styles.js';
import { fontStyles } from './fonts.js';
import { mount } from './ui/client.js';
import { createMenus } from './ui/menus.js';
import { menuStyles } from './ui/menu-styles.js';
import { parseDiffLines, renderPatch } from './ui/diff.js';
import { connect } from './ui/live.js';
import { projectPicker } from './ui/projects.js';
import { rangePicker } from './ui/ranges.js';
import { projectStyles } from './ui/project-styles.js';
import { drawMap } from './ui/map.js';

export type { HtmlFormatOptions, LiveSettings, ReviewData } from '../review-types.js';

const digest = (text: string) => createHash('sha256').update(text).digest('hex');

// Serialize patches once. Leave absolute paths out of portable reports and
// scope checkmarks to the repository, range and exact patch being reviewed.
export function reviewData(analysis: AnalysisResult): ReviewData {
  const { repoRoot, steps, phases, ...rest } = analysis;
  return {
    name: path.basename(repoRoot),
    reviewKey: 'review:' + digest(repoRoot + '\0' + analysis.refSpec),
    markdown: formatMarkdown(analysis),
    result: {
      ...rest,
      steps: steps.map((step) => ({
        ...step, reviewId: digest(step.path + '\0' + step.status + '\0' + (step.diffText || analysis.generatedAt))
      })),
      phases: phases.map(({ steps, ...phase }) => ({ ...phase, stepPaths: steps.map((s) => s.path) }))
    }
  };
}

export function formatHtml(result: AnalysisResult, options: HtmlFormatOptions = {}): string {
  const payload = JSON.stringify({ ...reviewData(result), live: options.liveServer })
    .replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  const browser = options.liveServer ? `, ${connect}, ${projectPicker}, ${rangePicker}` : '';
  const script = `(${mount})(${icon}, ${parseDiffLines}, ${renderPatch}, ${drawMap}, ${createMenus}, ${preferenceSchema}, ${preferences}, ${commands}, ${settingsPanel}${browser});`;
  return `<!DOCTYPE html>
<html lang="en" data-theme="dark">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>difforder</title>
  <link rel="icon" href="data:,">
  <style>${fontStyles()}${styles}${menuStyles}${options.liveServer ? projectStyles : ''}${themes}${settingsStyles}</style>
</head>
<body>
  ${shell(!!options.liveServer)}
  <script id="difforder-data" type="application/json">${payload}</script>
  <script>${script}</script>
</body>
</html>`;
}
