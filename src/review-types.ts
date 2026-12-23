import type { AnalysisResult, OrderedStep, ReviewPhase } from './types.js';

export interface DiscoveredRepo {
  path: string;
  name: string;
  branch: string;
  dirtyCount: number;
}

export interface RepoRefsInfo {
  dirtyCount: number;
  repo: string;
  name: string;
  currentBranch: string;
  defaultBranch: string | null;
  branches: string[];
  recentCommits: Array<{ sha: string; subject: string }>;
  presets: Array<{ id: string; label: string; ref?: string; staged?: boolean }>;
}

export interface ProjectSession {
  branch: string;
  range: string;
  key: string;
  file: string;
  reviewed: string[];
  total: number;
  split: boolean;
  wrap: boolean;
  collapsed: boolean;
  alpha: boolean;
}

export interface Project {
  git?: boolean;
  id: string;
  name: string;
  path: string;
  color: string;
  icon: string;
  pinned: boolean;
  opened: number;
  session?: ProjectSession;
}

export type ProjectSummary = Omit<Project, 'session'> & {
  missing: boolean;
  git: boolean;
  progress?: { done: number; total: number; branch: string };
};

export interface ProjectList {
  active: string | null;
  projects: Project[];
}

export interface LiveSettings {
  preferences?: import('./preferences.js').Preferences;
  managed?: boolean;
  version?: string;
  startup?: boolean;
  platform?: string;
  projectColors?: string[];
  projectIcons?: string[];
  token: string;
  initialRepo: string | null;
  defaultScanRoot: string;
}

export interface HtmlFormatOptions {
  liveServer?: LiveSettings;
}

export interface ReviewData {
  name: string;
  reviewKey: string;
  result: Omit<AnalysisResult, 'repoRoot' | 'steps' | 'phases'> & {
    steps: (OrderedStep & { reviewId: string })[];
    phases: (Omit<ReviewPhase, 'steps'> & { stepPaths: string[] })[];
  };
  markdown: string;
  live?: LiveSettings;
}
