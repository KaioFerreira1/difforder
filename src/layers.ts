import type { ArchitecturalLayer, LayerMetadata } from './types.js';

export const LAYER_METADATA: Record<ArchitecturalLayer, LayerMetadata> = {
  config: {
    id: 'config',
    rank: 0,
    label: 'Config & Schemas',
    phaseTitle: 'Foundations & Schemas',
    phaseDescription: 'Build manifests, configuration, database schemas, and protocol contracts.',
    color: '#a855f7'
  },
  types: {
    id: 'types',
    rank: 1,
    label: 'Types & Contracts',
    phaseTitle: 'Foundations & Schemas',
    phaseDescription: 'Shared types, interfaces, and data models imported by downstream code.',
    color: '#3b82f6'
  },
  core: {
    id: 'core',
    rank: 2,
    label: 'Core & Domain',
    phaseTitle: 'Core Logic & Domain',
    phaseDescription: 'Core modules, utilities, parsers, and domain primitives.',
    color: '#06b6d4'
  },
  service: {
    id: 'service',
    rank: 3,
    label: 'Services & API',
    phaseTitle: 'Services, Handlers & Integration',
    phaseDescription: 'Business workflows, API routes, controllers, middleware, and formatters.',
    color: '#10b981'
  },
  ui: {
    id: 'ui',
    rank: 4,
    label: 'UI & Entrypoints',
    phaseTitle: 'UI, Components & Entrypoints',
    phaseDescription: 'User-facing views, React/Vue/Svelte components, and CLI/app entrypoints.',
    color: '#f59e0b'
  },
  test: {
    id: 'test',
    rank: 5,
    label: 'Tests',
    phaseTitle: 'Tests & Verification',
    phaseDescription: 'Unit, integration, and end-to-end test suites verifying the behavior above.',
    color: '#ec4899'
  },
  docs: {
    id: 'docs',
    rank: 6,
    label: 'Docs & Misc',
    phaseTitle: 'Documentation & Metadata',
    phaseDescription: 'READMEs, changelogs, guides, and repository documentation.',
    color: '#64748b'
  },
  generated: {
    id: 'generated',
    rank: 7,
    label: 'Generated & Lockfiles',
    phaseTitle: 'Generated & Lockfiles (Low Priority)',
    phaseDescription: 'Lockfiles, snapshots, minified bundles, and generated artifacts.',
    color: '#475569'
  }
};

export function normalizePosixPath(filePath: string): string {
  return filePath.replace(/\\/g, '/').replace(/^\.\//, '');
}

const GENERATED_EXACT_NAMES = new Set([
  'package-lock.json',
  'pnpm-lock.yaml',
  'yarn.lock',
  'bun.lockb',
  'bun.lock',
  'cargo.lock',
  'poetry.lock',
  'uv.lock',
  'go.sum',
  'composer.lock',
  'gemfile.lock',
  'pipfile.lock',
  'packages.lock.json'
]);

const GENERATED_PATTERNS: RegExp[] = [
  /\.min\.(js|css|mjs)$/i,
  /\.snap$/i,
  /\.generated\.[a-z0-9]+$/i,
  /\.pb\.(go|ts|js|py)$/i,
  /\.g\.dart$/i,
  /(^|\/)(dist|build|out|coverage|vendor|__snapshots__)\//i
];

export function isGeneratedFile(filePath: string): boolean {
  const normalized = normalizePosixPath(filePath);
  const lower = normalized.toLowerCase();
  const base = lower.split('/').pop() ?? lower;

  if (GENERATED_EXACT_NAMES.has(base)) {
    return true;
  }

  return GENERATED_PATTERNS.some((re) => re.test(normalized));
}

export function classifyLayer(filePath: string): ArchitecturalLayer {
  const normalized = normalizePosixPath(filePath);
  const lower = normalized.toLowerCase();
  const base = lower.split('/').pop() ?? lower;

  if (isGeneratedFile(normalized)) {
    return 'generated';
  }

  // Tests
  if (
    /(^|\/)(__tests__|tests?|spec|e2e|cypress|playwright)\//i.test(lower) ||
    /\.(test|spec)\.[a-z0-9]+$/i.test(base) ||
    /_test\.(go|py|rs)$/i.test(base) ||
    /^test_.*\.py$/i.test(base) ||
    /tests?\.cs$/i.test(base)
  ) {
    return 'test';
  }

  // Docs
  if (
    /\.(md|mdx|rst|txt|adoc)$/i.test(base) ||
    /(^|\/)docs?\//i.test(lower) ||
    /^license(\.[a-z]+)?$/i.test(base)
  ) {
    return 'docs';
  }

  // Schemas, migrations, manifests, build/CI config
  if (
    /\.(sql|prisma|graphql|gql|proto|avsc|toml|ini|env\.example)$/i.test(base) ||
    /^(package|tsconfig|jsconfig|composer|deno)\.json$/i.test(base) ||
    /^(cargo\.toml|go\.mod|pyproject\.toml|dockerfile|makefile|justfile|action\.ya?ml)$/i.test(base) ||
    /^\.github\//i.test(lower) ||
    /(^|\/)(migrations?|schemas?|config)\//i.test(lower) ||
    /\.(config|rc)\.(js|ts|mjs|cjs|json|ya?ml)$/i.test(base)
  ) {
    return 'config';
  }

  // Types, interfaces, contracts, models
  if (
    /\.d\.[mc]?ts$/i.test(base) ||
    /(^|\/)(types?|interfaces?|contracts?|models?|entities|dtos?)\//i.test(lower) ||
    /(^|[._-])(types?|interfaces?|contracts?|models?|schema)\.[a-z0-9]+$/i.test(base)
  ) {
    return 'types';
  }

  // UI & Entrypoints
  if (
    /\.(tsx|jsx|vue|svelte|astro|css|scss|less|html)$/i.test(base) ||
    /(^|\/)(components?|pages?|views?|screens?|ui|app|frontend|layouts?)\//i.test(lower) ||
    /^(cli|main|app|server|index|program)\.(ts|js|mjs|py|go|rs|cs)$/i.test(base)
  ) {
    return 'ui';
  }

  // Services, API handlers, controllers, formatters, resolvers
  if (
    /(^|\/)(services?|api|routes?|controllers?|handlers?|middleware|endpoints?|resolvers?|formatters?|adapters?|clients?|hooks?|stores?|actions?)\//i.test(
      lower
    ) ||
    /(service|controller|handler|router|route|middleware|client|action)\.[a-z0-9]+$/i.test(base)
  ) {
    return 'service';
  }

  // Default: Core & Domain
  return 'core';
}

export function getLayerRank(layer: ArchitecturalLayer): number {
  return LAYER_METADATA[layer].rank;
}

export function estimateReadingMinutes(
  additions: number,
  deletions: number,
  generated: boolean,
  binary: boolean
): number {
  if (generated || binary) {
    return 0.25;
  }
  const weightedLines = additions + deletions * 0.6;
  if (weightedLines <= 0) {
    return 0.5;
  }
  // Experienced reviewers typically process ~35-45 meaningful changed lines/minute.
  const raw = Math.max(0.5, weightedLines / 40);
  return Math.round(raw * 2) / 2;
}
