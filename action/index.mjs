// Bundled GitHub Action entrypoint for difforder (zero runtime dependencies)


// src/action.ts
import { appendFileSync, existsSync, readFileSync as readFileSync2 } from "node:fs";

// src/analyzer.ts
import path13 from "node:path";

// src/layers.ts
var LAYER_METADATA = {
  config: {
    id: "config",
    rank: 0,
    label: "Config & Schemas",
    phaseTitle: "Foundations & Schemas",
    phaseDescription: "Build manifests, configuration, database schemas, and protocol contracts.",
    color: "#a855f7"
  },
  types: {
    id: "types",
    rank: 1,
    label: "Types & Contracts",
    phaseTitle: "Foundations & Schemas",
    phaseDescription: "Shared types, interfaces, and data models imported by downstream code.",
    color: "#3b82f6"
  },
  core: {
    id: "core",
    rank: 2,
    label: "Core & Domain",
    phaseTitle: "Core Logic & Domain",
    phaseDescription: "Core modules, utilities, parsers, and domain primitives.",
    color: "#06b6d4"
  },
  service: {
    id: "service",
    rank: 3,
    label: "Services & API",
    phaseTitle: "Services, Handlers & Integration",
    phaseDescription: "Business workflows, API routes, controllers, middleware, and formatters.",
    color: "#10b981"
  },
  ui: {
    id: "ui",
    rank: 4,
    label: "UI & Entrypoints",
    phaseTitle: "UI, Components & Entrypoints",
    phaseDescription: "User-facing views, React/Vue/Svelte components, and CLI/app entrypoints.",
    color: "#f59e0b"
  },
  test: {
    id: "test",
    rank: 5,
    label: "Tests",
    phaseTitle: "Tests & Verification",
    phaseDescription: "Unit, integration, and end-to-end test suites verifying the behavior above.",
    color: "#ec4899"
  },
  docs: {
    id: "docs",
    rank: 6,
    label: "Docs & Misc",
    phaseTitle: "Documentation & Metadata",
    phaseDescription: "READMEs, changelogs, guides, and repository documentation.",
    color: "#64748b"
  },
  generated: {
    id: "generated",
    rank: 7,
    label: "Generated & Lockfiles",
    phaseTitle: "Generated & Lockfiles (Low Priority)",
    phaseDescription: "Lockfiles, snapshots, minified bundles, and generated artifacts.",
    color: "#475569"
  }
};
function normalizePosixPath(filePath) {
  return filePath.replace(/\\/g, "/").replace(/^\.\//, "");
}
var GENERATED_EXACT_NAMES = /* @__PURE__ */ new Set([
  "package-lock.json",
  "pnpm-lock.yaml",
  "yarn.lock",
  "bun.lockb",
  "bun.lock",
  "cargo.lock",
  "poetry.lock",
  "uv.lock",
  "go.sum",
  "composer.lock",
  "gemfile.lock",
  "pipfile.lock",
  "packages.lock.json"
]);
var GENERATED_PATTERNS = [
  /\.min\.(js|css|mjs)$/i,
  /\.snap$/i,
  /\.generated\.[a-z0-9]+$/i,
  /\.pb\.(go|ts|js|py)$/i,
  /\.g\.dart$/i,
  /(^|\/)(dist|build|out|coverage|vendor|__snapshots__)\//i
];
function isGeneratedFile(filePath) {
  const normalized = normalizePosixPath(filePath);
  const lower = normalized.toLowerCase();
  const base = lower.split("/").pop() ?? lower;
  if (GENERATED_EXACT_NAMES.has(base)) {
    return true;
  }
  return GENERATED_PATTERNS.some((re) => re.test(normalized));
}
function classifyLayer(filePath) {
  const normalized = normalizePosixPath(filePath);
  const lower = normalized.toLowerCase();
  const base = lower.split("/").pop() ?? lower;
  if (isGeneratedFile(normalized)) {
    return "generated";
  }
  if (/(^|\/)(__tests__|tests?|spec|e2e|cypress|playwright)\//i.test(lower) || /\.(test|spec)\.[a-z0-9]+$/i.test(base) || /_test\.(go|py|rs)$/i.test(base) || /^test_.*\.py$/i.test(base) || /tests?\.cs$/i.test(base)) {
    return "test";
  }
  if (/\.(md|mdx|rst|txt|adoc)$/i.test(base) || /(^|\/)docs?\//i.test(lower) || /^license(\.[a-z]+)?$/i.test(base)) {
    return "docs";
  }
  if (/\.(sql|prisma|graphql|gql|proto|avsc|toml|ini|env\.example)$/i.test(base) || /^(package|tsconfig|jsconfig|composer|deno)\.json$/i.test(base) || /^(cargo\.toml|go\.mod|pyproject\.toml|dockerfile|makefile|justfile|action\.ya?ml)$/i.test(base) || /^\.github\//i.test(lower) || /(^|\/)(migrations?|schemas?|config)\//i.test(lower) || /\.(config|rc)\.(js|ts|mjs|cjs|json|ya?ml)$/i.test(base)) {
    return "config";
  }
  if (/\.d\.[mc]?ts$/i.test(base) || /(^|\/)(types?|interfaces?|contracts?|models?|entities|dtos?)\//i.test(lower) || /(^|[._-])(types?|interfaces?|contracts?|models?|schema)\.[a-z0-9]+$/i.test(base)) {
    return "types";
  }
  if (/\.(tsx|jsx|vue|svelte|astro|css|scss|less|html)$/i.test(base) || /(^|\/)(components?|pages?|views?|screens?|ui|app|frontend|layouts?)\//i.test(lower) || /^(cli|main|app|server|index|program)\.(ts|js|mjs|py|go|rs|cs)$/i.test(base)) {
    return "ui";
  }
  if (/(^|\/)(services?|api|routes?|controllers?|handlers?|middleware|endpoints?|resolvers?|formatters?|adapters?|clients?|hooks?|stores?|actions?)\//i.test(
    lower
  ) || /(service|controller|handler|router|route|middleware|client|action)\.[a-z0-9]+$/i.test(base)) {
    return "service";
  }
  return "core";
}
function getLayerRank(layer) {
  return LAYER_METADATA[layer].rank;
}
function estimateReadingMinutes(additions, deletions, generated, binary) {
  if (generated || binary) {
    return 0.25;
  }
  const weightedLines = additions + deletions * 0.6;
  if (weightedLines <= 0) {
    return 0.5;
  }
  const raw = Math.max(0.5, weightedLines / 40);
  return Math.round(raw * 2) / 2;
}

// src/config.ts
function matchGlob(filePath, pattern) {
  if (pattern.length > 256) return false;
  const file = normalizePosixPath(filePath);
  const glob = normalizePosixPath(pattern).replace(/\*{3,}/g, "**").replace(/(\*\*\/)+/g, "**/");
  if (!/[?*]/.test(glob)) return file === glob;
  let prev = new Uint8Array(file.length + 1);
  let curr = new Uint8Array(file.length + 1);
  prev[0] = 1;
  for (let p = 0; p < glob.length; p++) {
    const char = glob[p];
    const star = char === "*";
    const deep = star && glob[p + 1] === "*";
    if (deep) p++;
    const dirs = deep && glob[p + 1] === "/";
    if (dirs) p++;
    curr[0] = star ? prev[0] : 0;
    let reachable = false;
    for (let i = 1; i <= file.length; i++) {
      const c = file[i - 1];
      if (dirs) {
        reachable ||= !!prev[i - 1];
        curr[i] = prev[i] || (reachable && c === "/" ? 1 : 0);
      } else if (star) {
        curr[i] = prev[i] || (deep || c !== "/" ? curr[i - 1] : 0);
      } else {
        curr[i] = (char === "?" ? c !== "/" : char === c) ? prev[i - 1] : 0;
      }
    }
    [prev, curr] = [curr, prev];
  }
  return !!prev[file.length];
}
function matchesAnyGlob(filePath, patterns) {
  if (!patterns || patterns.length === 0) return false;
  return patterns.some((pat) => matchGlob(filePath, pat));
}
function sanitizeConfig(raw) {
  if (!raw || typeof raw !== "object") return {};
  const obj = raw;
  const cfg = {};
  if (Array.isArray(obj.ignore)) {
    cfg.ignore = obj.ignore.filter((x) => typeof x === "string");
  }
  if (Array.isArray(obj.prioritize)) {
    cfg.prioritize = obj.prioritize.filter((x) => typeof x === "string");
  }
  if (typeof obj.blastDepth === "number" && Number.isFinite(obj.blastDepth)) {
    cfg.blastDepth = Math.max(0, Math.min(5, Math.floor(obj.blastDepth)));
  }
  if (typeof obj.failOnCycles === "boolean") {
    cfg.failOnCycles = obj.failOnCycles;
  }
  if (typeof obj.failOnBreaking === "boolean") {
    cfg.failOnBreaking = obj.failOnBreaking;
  }
  return cfg;
}
function loadDifforderConfig(readFile) {
  const dotConfig = readFile(".difforder.json");
  if (dotConfig) {
    try {
      return sanitizeConfig(JSON.parse(dotConfig));
    } catch {
      return {};
    }
  }
  const pkgRaw = readFile("package.json");
  if (pkgRaw) {
    try {
      const pkg = JSON.parse(pkgRaw);
      if (pkg.difforder) {
        return sanitizeConfig(pkg.difforder);
      }
    } catch {
      return {};
    }
  }
  return {};
}

// src/git.ts
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import path10 from "node:path";

// src/resolvers/index.ts
import path9 from "node:path";

// src/resolvers/csharp.ts
function stripCSharpComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
}
function extractCSharpNamespace(content) {
  const clean2 = stripCSharpComments(content);
  const m = /\bnamespace\s+([A-Za-z_][A-Za-z0-9_.]*)\s*[;{]/.exec(clean2);
  return m ? m[1] : null;
}
var csharpResolver = {
  id: "csharp",
  extensions: [".cs"],
  parse(content) {
    const clean2 = stripCSharpComments(content);
    const imports = [];
    const seen = /* @__PURE__ */ new Set();
    const exports = [];
    const seenExports = /* @__PURE__ */ new Set();
    const usingRe = /^\s*(?:global\s+)?using\s+(?:static\s+)?(?:[A-Za-z_][A-Za-z0-9_]*\s*=\s*)?([A-Za-z_][A-Za-z0-9_.]*)\s*;/gm;
    let m;
    while ((m = usingRe.exec(clean2)) !== null) {
      const ns = m[1];
      if (!seen.has(ns)) {
        seen.add(ns);
        imports.push({ specifier: ns });
      }
    }
    const typeRe = /\bpublic\s+(?:(?:static|abstract|sealed|partial|readonly)\s+)*(?:class|interface|struct|record|enum)\s+([A-Za-z_][A-Za-z0-9_]*)\b/g;
    while ((m = typeRe.exec(clean2)) !== null) {
      const sym = m[1];
      if (!seenExports.has(sym)) {
        seenExports.add(sym);
        exports.push(sym);
      }
    }
    return {
      language: "csharp",
      imports,
      exports
    };
  },
  resolve(specifier, fromFile, ctx) {
    if (!ctx.csharpNamespaceMap) return [];
    const files = ctx.csharpNamespaceMap.get(specifier);
    if (!files) return [];
    const normalizedFrom = normalizePosixPath(fromFile);
    return files.filter((f) => f !== normalizedFrom);
  }
};

// src/resolvers/go.ts
import path from "node:path";
function stripGoComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
}
var goResolver = {
  id: "go",
  extensions: [".go"],
  parse(content) {
    const clean2 = stripGoComments(content);
    const imports = [];
    const seen = /* @__PURE__ */ new Set();
    const exports = [];
    const seenExports = /* @__PURE__ */ new Set();
    const addImp = (spec) => {
      if (spec && !seen.has(spec)) {
        seen.add(spec);
        imports.push({ specifier: spec });
      }
    };
    const blockRe = /import\s*\(([\s\S]*?)\)/g;
    let m;
    while ((m = blockRe.exec(clean2)) !== null) {
      const inner = m[1];
      const strRe = /"([^"]+)"/g;
      let sm;
      while ((sm = strRe.exec(inner)) !== null) {
        addImp(sm[1]);
      }
    }
    const singleRe = /^import\s+(?:[A-Za-z0-9_.]+\s+)?"([^"]+)"/gm;
    while ((m = singleRe.exec(clean2)) !== null) {
      addImp(m[1]);
    }
    const expRe = /^(?:func\s+(?:\([^)]*\)\s*)?|type\s+|var\s+|const\s+)([A-Z][A-Za-z0-9_]*)\b/gm;
    while ((m = expRe.exec(clean2)) !== null) {
      const sym = m[1];
      if (!seenExports.has(sym)) {
        seenExports.add(sym);
        exports.push(sym);
      }
    }
    return {
      language: "go",
      imports,
      exports
    };
  },
  resolve(specifier, fromFile, ctx) {
    if (!ctx.goModulePath) return [];
    const modPrefix = `${ctx.goModulePath}/`;
    if (!specifier.startsWith(modPrefix)) return [];
    const pkgDir = normalizePosixPath(specifier.slice(modPrefix.length));
    const normalizedFrom = normalizePosixPath(fromFile);
    const matches2 = [];
    for (const candidate of ctx.allFiles) {
      if (!candidate.endsWith(".go") || candidate.endsWith("_test.go")) continue;
      if (candidate === normalizedFrom) continue;
      if (path.posix.dirname(candidate) === pkgDir) {
        matches2.push(candidate);
      }
    }
    return matches2.sort();
  }
};

// src/resolvers/js-ts.ts
import path2 from "node:path";
var JS_TS_EXTENSIONS = [
  ".ts",
  ".tsx",
  ".mts",
  ".cts",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs"
];
var RESOLUTION_EXTENSIONS = [
  ".ts",
  ".tsx",
  ".mts",
  ".cts",
  ".d.ts",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".vue",
  ".svelte",
  ".json"
];
var JS_TO_TS_EXT_MAP = {
  ".js": [".ts", ".tsx", ".d.ts", ".js", ".jsx"],
  ".jsx": [".tsx", ".ts", ".jsx", ".js"],
  ".mjs": [".mts", ".d.mts", ".mjs"],
  ".cjs": [".cts", ".d.cts", ".cjs"]
};
var REGEX_PRECEDING_KEYWORDS = /* @__PURE__ */ new Set([
  "return",
  "case",
  "throw",
  "in",
  "of",
  "typeof",
  "void",
  "delete",
  "new",
  "yield",
  "await",
  "else",
  "do",
  "export",
  "default"
]);
var REGEX_PRECEDING_PUNCT = /* @__PURE__ */ new Set([
  "(",
  "[",
  "{",
  ",",
  ";",
  ":",
  "?",
  "=",
  "!",
  "&",
  "|",
  "^",
  "~",
  "+",
  "-",
  "*",
  "%",
  "<",
  ">"
]);
function canStartRegex(prevToken) {
  if (!prevToken) return true;
  if (prevToken.type === "punct") {
    return REGEX_PRECEDING_PUNCT.has(prevToken.value);
  }
  if (prevToken.type === "ident") {
    return REGEX_PRECEDING_KEYWORDS.has(prevToken.value);
  }
  return false;
}
function tokenizeJsTs(source) {
  const tokens = [];
  const len = source.length;
  let i = 0;
  while (i < len) {
    const ch = source[i];
    if (ch === " " || ch === "	" || ch === "\r" || ch === "\n") {
      i++;
      continue;
    }
    if (ch === "/" && source[i + 1] === "/") {
      i += 2;
      while (i < len && source[i] !== "\n") i++;
      continue;
    }
    if (ch === "/" && source[i + 1] === "*") {
      i += 2;
      while (i < len && !(source[i] === "*" && source[i + 1] === "/")) i++;
      i += 2;
      continue;
    }
    if (ch === "/" && canStartRegex(tokens[tokens.length - 1])) {
      let j = i + 1;
      let inClass = false;
      let closed = false;
      while (j < len && source[j] !== "\n") {
        const rc = source[j];
        if (rc === "\\") {
          j += 2;
          continue;
        }
        if (rc === "[") inClass = true;
        else if (rc === "]") inClass = false;
        else if (rc === "/" && !inClass) {
          j++;
          while (j < len && /[a-z]/i.test(source[j])) j++;
          closed = true;
          break;
        }
        j++;
      }
      if (closed) {
        tokens.push({ type: "punct", value: "/re/" });
        i = j;
        continue;
      }
    }
    if (ch === "'" || ch === '"') {
      const quote = ch;
      i++;
      let value = "";
      while (i < len && source[i] !== quote) {
        if (source[i] === "\\" && i + 1 < len) {
          value += source[i + 1];
          i += 2;
        } else {
          value += source[i];
          i++;
        }
      }
      i++;
      tokens.push({ type: "string", value });
      continue;
    }
    if (ch === "`") {
      i++;
      let depth = 0;
      while (i < len) {
        if (source[i] === "\\") {
          i += 2;
          continue;
        }
        if (source[i] === "`" && depth === 0) {
          i++;
          break;
        }
        if (source[i] === "$" && source[i + 1] === "{") {
          depth++;
          i += 2;
          continue;
        }
        if (source[i] === "}" && depth > 0) {
          depth--;
          i++;
          continue;
        }
        i++;
      }
      tokens.push({ type: "punct", value: "`" });
      continue;
    }
    if (/[A-Za-z_$]/.test(ch)) {
      let start = i;
      i++;
      while (i < len && /[A-Za-z0-9_$]/.test(source[i])) i++;
      tokens.push({ type: "ident", value: source.slice(start, i) });
      continue;
    }
    tokens.push({ type: "punct", value: ch });
    i++;
  }
  return tokens;
}
function jsImportedNames(source, specifier) {
  const tokens = tokenizeJsTs(source);
  const names = /* @__PURE__ */ new Set();
  const namespaces = /* @__PURE__ */ new Set();
  const bindings = (start, end, commonJs = false) => {
    let i = start;
    if (tokens[i]?.value === "type" && tokens[i + 1]?.value !== "," && i + 1 < end) i++;
    if (tokens[i]?.type === "ident" && i < end) {
      if (commonJs) namespaces.add(tokens[i].value);
      else names.add("default");
      i++;
      if (tokens[i]?.value === ",") i++;
    }
    if (tokens[i]?.value === "*" && tokens[i + 1]?.value === "as") {
      if (tokens[i + 2]) namespaces.add(tokens[i + 2].value);
      return;
    }
    if (tokens[i]?.value !== "{") return;
    for (i++; i < end && tokens[i]?.value !== "}"; i++) {
      if (tokens[i]?.value === "type" && tokens[i + 1]?.type === "ident" && tokens[i + 1]?.value !== "as") i++;
      if (tokens[i]?.type === "ident" || tokens[i]?.type === "string") names.add(tokens[i].value);
      while (i < end && tokens[i]?.value !== "," && tokens[i]?.value !== "}") i++;
    }
  };
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (token.type !== "string" || token.value !== specifier) continue;
    if (tokens[i - 1]?.value === "from") {
      let start = i - 2;
      while (start >= 0 && !["import", "export", ";"].includes(tokens[start].value)) start--;
      if (start >= 0 && tokens[start]?.value !== ";") bindings(start + 1, i - 1);
    } else if (tokens[i - 1]?.value === "(" && ["require", "import"].includes(tokens[i - 2]?.value ?? "")) {
      if (tokens[i + 2]?.value === "." && tokens[i + 3]) names.add(tokens[i + 3].value);
      let assign = i - 3;
      if (tokens[assign]?.value === "await") assign--;
      if (tokens[assign]?.value === "=") {
        let start = assign - 1;
        if (tokens[start]?.value === "}") while (start > 0 && tokens[start]?.value !== "{") start--;
        if (start >= 0) bindings(start, assign, true);
      }
    }
  }
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i].type !== "ident" || !namespaces.has(tokens[i].value)) continue;
    const j = i + (tokens[i + 1]?.value === "?" ? 2 : 1);
    if (tokens[j]?.value === "." && tokens[j + 1]?.type === "ident") names.add(tokens[j + 1].value);
    if (tokens[j]?.value === "[" && tokens[j + 1]?.type === "string") names.add(tokens[j + 1].value);
  }
  return names;
}
function addUniqueImport(imports, seen, specifier, isTypeOnly = false) {
  const key = `${specifier}|${isTypeOnly ? "t" : "v"}`;
  if (!seen.has(key) && specifier.trim().length > 0) {
    seen.add(key);
    imports.push({ specifier, isTypeOnly });
  }
}
function parseJsTsSource(source) {
  const tokens = tokenizeJsTs(source);
  const imports = [];
  const seenImports = /* @__PURE__ */ new Set();
  const exports = [];
  const seenExports = /* @__PURE__ */ new Set();
  const addExport = (name) => {
    if (name && !seenExports.has(name)) {
      seenExports.add(name);
      exports.push(name);
    }
  };
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    const prev = i > 0 ? tokens[i - 1] : void 0;
    if (tok.type === "ident" && tok.value === "import" && prev?.value !== ".") {
      const next = tokens[i + 1];
      if (!next) continue;
      if (next.type === "punct" && next.value === "(") {
        const arg = tokens[i + 2];
        const close = tokens[i + 3];
        if (arg?.type === "string" && close?.value === ")") {
          addUniqueImport(imports, seenImports, arg.value, false);
          i += 3;
        }
        continue;
      }
      if (next.type === "string") {
        addUniqueImport(imports, seenImports, next.value, false);
        i += 1;
        continue;
      }
      let isTypeOnly = false;
      let j = i + 1;
      if (tokens[j]?.type === "ident" && tokens[j].value === "type") {
        isTypeOnly = true;
        j++;
      }
      let braceDepth = 0;
      const limit = Math.min(tokens.length, i + 200);
      while (j < limit) {
        const cur = tokens[j];
        if (cur.value === "{") braceDepth++;
        else if (cur.value === "}") braceDepth = Math.max(0, braceDepth - 1);
        else if (cur.value === ";" && braceDepth === 0) break;
        else if (braceDepth === 0 && cur.type === "ident" && cur.value === "from" && tokens[j + 1]?.type === "string") {
          addUniqueImport(imports, seenImports, tokens[j + 1].value, isTypeOnly);
          i = j + 1;
          break;
        }
        j++;
      }
      continue;
    }
    if (tok.type === "ident" && tok.value === "require" && prev?.value !== "." && tokens[i + 1]?.value === "(" && tokens[i + 2]?.type === "string" && tokens[i + 3]?.value === ")") {
      addUniqueImport(imports, seenImports, tokens[i + 2].value, false);
      i += 3;
      continue;
    }
    if (tok.type === "ident" && tok.value === "export" && prev?.value !== ".") {
      let j = i + 1;
      let isTypeOnly = false;
      if (tokens[j]?.type === "ident" && tokens[j].value === "type") {
        isTypeOnly = true;
        j++;
      }
      if (tokens[j]?.value === "*") {
        let k2 = j + 1;
        if (tokens[k2]?.type === "ident" && tokens[k2].value === "as") {
          if (tokens[k2 + 1]?.type === "ident") {
            addExport(tokens[k2 + 1].value);
          }
          k2 += 2;
        }
        if (tokens[k2]?.type === "ident" && tokens[k2].value === "from" && tokens[k2 + 1]?.type === "string") {
          addUniqueImport(imports, seenImports, tokens[k2 + 1].value, isTypeOnly);
          i = k2 + 1;
        }
        continue;
      }
      if (tokens[j]?.value === "{") {
        let k2 = j + 1;
        const exportedNames = [];
        while (k2 < tokens.length && tokens[k2].value !== "}") {
          if (tokens[k2].type === "ident" && tokens[k2].value !== "type") {
            if (tokens[k2 + 1]?.type === "ident" && tokens[k2 + 1].value === "as") {
              if (tokens[k2 + 2]?.type === "ident") {
                exportedNames.push(tokens[k2 + 2].value);
              }
              k2 += 3;
              continue;
            }
            exportedNames.push(tokens[k2].value);
          }
          k2++;
        }
        for (const name of exportedNames) addExport(name);
        if (tokens[k2 + 1]?.type === "ident" && tokens[k2 + 1].value === "from" && tokens[k2 + 2]?.type === "string") {
          addUniqueImport(imports, seenImports, tokens[k2 + 2].value, isTypeOnly);
          i = k2 + 2;
        }
        continue;
      }
      let k = i + 1;
      let isDefault = false;
      while (k < tokens.length && tokens[k].type === "ident" && ["default", "declare", "async", "abstract", "const"].includes(tokens[k].value)) {
        if (tokens[k].value === "default") isDefault = true;
        if (tokens[k].value === "const" && tokens[k + 1]?.value !== "enum") {
          break;
        }
        k++;
      }
      const decl = tokens[k];
      if (decl?.type === "ident" && ["function", "class", "interface", "type", "enum", "const", "let", "var"].includes(
        decl.value
      )) {
        let nameIdx = k + 1;
        if (tokens[nameIdx]?.value === "*") nameIdx++;
        const nameTok = tokens[nameIdx];
        if (isDefault) addExport("default");
        else if (nameTok?.type === "ident") addExport(nameTok.value);
      } else if (isDefault) {
        addExport("default");
      }
    }
  }
  return {
    language: "typescript/javascript",
    imports,
    exports
  };
}
function tryResolveCandidate(candidatePosix, allFiles) {
  const clean2 = normalizePosixPath(candidatePosix);
  if (allFiles.has(clean2)) {
    return clean2;
  }
  const ext = path2.posix.extname(clean2);
  if (ext && JS_TO_TS_EXT_MAP[ext]) {
    const stem = clean2.slice(0, -ext.length);
    for (const mappedExt of JS_TO_TS_EXT_MAP[ext]) {
      const candidate = stem + mappedExt;
      if (allFiles.has(candidate)) {
        return candidate;
      }
    }
  }
  for (const tryExt of RESOLUTION_EXTENSIONS) {
    const withExt = clean2 + tryExt;
    if (allFiles.has(withExt)) {
      return withExt;
    }
  }
  for (const tryExt of RESOLUTION_EXTENSIONS) {
    const idx = `${clean2}/index${tryExt}`;
    if (allFiles.has(idx)) {
      return idx;
    }
  }
  return null;
}
var jsTsResolver = {
  id: "js-ts",
  extensions: JS_TS_EXTENSIONS,
  parse(content) {
    return parseJsTsSource(content);
  },
  resolve(specifier, fromFile, ctx) {
    const cleaned = specifier.split("?")[0].split("#")[0];
    if (!cleaned) return [];
    if (cleaned.startsWith(".")) {
      const fromDir = path2.posix.dirname(normalizePosixPath(fromFile));
      const joined = path2.posix.normalize(path2.posix.join(fromDir, cleaned));
      const hit = tryResolveCandidate(joined, ctx.allFiles);
      return hit ? [hit] : [];
    }
    if (ctx.tsconfigPaths) {
      for (const rule of ctx.tsconfigPaths.paths) {
        const starIdx = rule.pattern.indexOf("*");
        if (starIdx === -1) {
          if (cleaned === rule.pattern) {
            for (const target of rule.targets) {
              const joined = path2.posix.normalize(
                path2.posix.join(ctx.tsconfigPaths.baseUrl, target)
              );
              const hit = tryResolveCandidate(joined, ctx.allFiles);
              if (hit) return [hit];
            }
          }
        } else {
          const prefix = rule.pattern.slice(0, starIdx);
          const suffix = rule.pattern.slice(starIdx + 1);
          if (cleaned.startsWith(prefix) && cleaned.endsWith(suffix) && cleaned.length >= prefix.length + suffix.length) {
            const matched = cleaned.slice(prefix.length, cleaned.length - suffix.length);
            for (const target of rule.targets) {
              const replaced = target.replace("*", matched);
              const joined = path2.posix.normalize(
                path2.posix.join(ctx.tsconfigPaths.baseUrl, replaced)
              );
              const hit = tryResolveCandidate(joined, ctx.allFiles);
              if (hit) return [hit];
            }
          }
        }
      }
      if (ctx.tsconfigPaths.baseUrl && ctx.tsconfigPaths.baseUrl !== ".") {
        const joined = path2.posix.normalize(
          path2.posix.join(ctx.tsconfigPaths.baseUrl, cleaned)
        );
        const hit = tryResolveCandidate(joined, ctx.allFiles);
        if (hit) return [hit];
      }
    }
    if (ctx.workspacePackages) {
      const exactEntry = ctx.workspacePackages.get(cleaned);
      if (exactEntry) {
        const hit = tryResolveCandidate(exactEntry, ctx.allFiles);
        if (hit) return [hit];
      }
      for (const [pkgName, entryPath] of ctx.workspacePackages.entries()) {
        if (cleaned.startsWith(`${pkgName}/`)) {
          const sub = cleaned.slice(pkgName.length + 1);
          const pkgRoot = path2.posix.dirname(entryPath);
          const hit = tryResolveCandidate(path2.posix.join(pkgRoot, sub), ctx.allFiles) ?? tryResolveCandidate(path2.posix.join(pkgRoot, "src", sub), ctx.allFiles);
          if (hit) return [hit];
        }
      }
    }
    return [];
  }
};

// src/resolvers/jvm.ts
function stripJvmComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
}
function extractJvmPackage(content) {
  const clean2 = stripJvmComments(content);
  const m = /^\s*package\s+([A-Za-z_][A-Za-z0-9_.]*)\s*;?/m.exec(clean2);
  return m ? m[1] : null;
}
var jvmResolver = {
  id: "java-kotlin",
  extensions: [".java", ".kt", ".kts"],
  parse(content, relPath) {
    const clean2 = stripJvmComments(content);
    const imports = [];
    const seen = /* @__PURE__ */ new Set();
    const exports = [];
    const seenExports = /* @__PURE__ */ new Set();
    const importRe = /^\s*import\s+(?:static\s+)?([A-Za-z_][A-Za-z0-9_.*]*)\s*;?/gm;
    let m;
    while ((m = importRe.exec(clean2)) !== null) {
      const spec = m[1];
      if (!seen.has(spec)) {
        seen.add(spec);
        imports.push({ specifier: spec });
      }
    }
    const typeRe = /\b(?:public\s+|open\s+|data\s+|sealed\s+|abstract\s+|final\s+)*(?:class|interface|enum|record|object)\s+([A-Za-z_][A-Za-z0-9_]*)\b/g;
    while ((m = typeRe.exec(clean2)) !== null) {
      const sym = m[1];
      if (!seenExports.has(sym)) {
        seenExports.add(sym);
        exports.push(sym);
      }
    }
    const isKotlin = relPath.toLowerCase().endsWith(".kt") || relPath.toLowerCase().endsWith(".kts");
    return {
      language: isKotlin ? "kotlin" : "java",
      imports,
      exports
    };
  },
  resolve(specifier, fromFile, ctx) {
    if (!ctx.jvmPackageMap) return [];
    const normalizedFrom = normalizePosixPath(fromFile);
    if (specifier.endsWith(".*")) {
      const pkg2 = specifier.slice(0, -2);
      return (ctx.jvmPackageMap.get(pkg2) ?? []).filter((f) => f !== normalizedFrom);
    }
    const lastDot = specifier.lastIndexOf(".");
    if (lastDot <= 0) return [];
    const pkg = specifier.slice(0, lastDot);
    const typeName = specifier.slice(lastDot + 1);
    const pkgFiles = ctx.jvmPackageMap.get(pkg);
    if (pkgFiles && pkgFiles.length > 0) {
      const exactMatch = pkgFiles.filter((f) => {
        const base = f.split("/").pop() ?? "";
        return base === `${typeName}.java` || base === `${typeName}.kt`;
      });
      const chosen = exactMatch.length > 0 ? exactMatch : pkgFiles;
      return chosen.filter((f) => f !== normalizedFrom);
    }
    const prevDot = pkg.lastIndexOf(".");
    if (prevDot > 0) {
      const outerPkg = pkg.slice(0, prevDot);
      const outerClass = pkg.slice(prevDot + 1);
      const outerFiles = ctx.jvmPackageMap.get(outerPkg) ?? [];
      const exact = outerFiles.filter((f) => {
        const base = f.split("/").pop() ?? "";
        return base === `${outerClass}.java` || base === `${outerClass}.kt`;
      });
      return exact.filter((f) => f !== normalizedFrom);
    }
    return [];
  }
};

// src/resolvers/lua.ts
import path3 from "node:path";
var posix = path3.posix;
function tokenize(text) {
  const tokens = [];
  const word = /[A-Za-z_]\w*/y;
  const long = /\[(=*)\[/y;
  for (let i = 0; i < text.length; ) {
    const ch = text[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    const comment = text.startsWith("--", i);
    if (comment) i += 2;
    long.lastIndex = i;
    const match = long.exec(text);
    if (match) {
      const close = "]" + match[1] + "]";
      const end = text.indexOf(close, long.lastIndex);
      if (end < 0) break;
      if (!comment) tokens.push({ value: text.slice(long.lastIndex, end), string: true });
      i = end + close.length;
    } else if (comment) {
      const end = text.indexOf("\n", i);
      if (end < 0) break;
      i = end + 1;
    } else if (ch === '"' || ch === "'" || ch === "`") {
      let value = "";
      for (i++; i < text.length && text[i] !== ch; i++) {
        if (text[i] === "\\") i++;
        value += text[i] ?? "";
      }
      i++;
      tokens.push({ value: ch === "`" ? "" : value, string: true });
    } else {
      word.lastIndex = i;
      const value = word.exec(text)?.[0] ?? ch;
      tokens.push({ value });
      i += value.length;
    }
  }
  return tokens;
}
function parseLua(text, file) {
  const tokens = tokenize(text);
  const at = (i) => tokens[i]?.string ? "" : tokens[i]?.value;
  const string = (i) => tokens[i]?.string ? tokens[i].value : "";
  const aliases = /* @__PURE__ */ new Map([["script", "script:"], ["game", "tree:"]]);
  const imports = /* @__PURE__ */ new Set();
  const exports = /* @__PURE__ */ new Set();
  const modules = /* @__PURE__ */ new Set();
  const ident = (i) => /^[A-Za-z_]\w*$/.test(at(i) ?? "");
  const chain = (i) => {
    let spec = aliases.get(at(i) ?? "");
    if (!spec) return null;
    i++;
    while (i < tokens.length) {
      let name;
      if (at(i) === "." && ident(i + 1)) {
        name = at(i + 1) === "Parent" ? ".." : at(i + 1);
        i += 2;
      } else if (at(i) === "[" && string(i + 1) && at(i + 2) === "]") {
        name = string(i + 1);
        i += 3;
      } else if (at(i) === ":" && ["WaitForChild", "FindFirstChild", "GetService"].includes(at(i + 1) ?? "") && at(i + 2) === "(" && string(i + 3) && at(i + 4) === ")") {
        name = string(i + 3);
        i += 5;
      } else break;
      spec += "/" + name;
    }
    return { spec, end: i };
  };
  for (let i = 0; i < tokens.length; i++) {
    if (at(i) === "local" && ident(i + 1)) {
      const name = at(i + 1);
      const target = at(i + 2) === "=" ? chain(i + 3) : null;
      if (target) aliases.set(name, target.spec);
      else aliases.delete(name);
    }
    if (at(i) === "require" && ![".", ":", "function"].includes(at(i - 1) ?? "")) {
      if (string(i + 1)) imports.add(string(i + 1));
      if (at(i + 1) !== "(") continue;
      if (string(i + 2) && at(i + 3) === ")") imports.add(string(i + 2));
      else {
        const target = chain(i + 2);
        if (target && at(target.end) === ")") imports.add(target.spec);
      }
    }
    if (at(i) === "export" && at(i + 1) === "type" && ident(i + 2)) exports.add(at(i + 2));
    if (at(i) === "return" && ident(i + 1)) modules.add(at(i + 1));
  }
  for (let i = 0; i < tokens.length; i++) {
    if (!modules.has(at(i) ?? "") || ![".", ":"].includes(at(i + 1) ?? "") || !ident(i + 2)) continue;
    if (at(i - 1) === "function" || at(i + 3) === "=" && at(i + 4) !== "=") exports.add(at(i + 2));
  }
  return {
    language: file.endsWith(".luau") ? "luau" : "lua",
    imports: [...imports].map((specifier) => ({ specifier })),
    exports: [...exports]
  };
}
function findModule(candidates, ctx) {
  for (const candidate of candidates) {
    const name = posix.normalize(candidate).replace(/\/$/, "");
    if (name.startsWith("../") || name.startsWith("/")) continue;
    const paths = /\.(lua|luau)$/.test(name) ? [name] : [name + ".luau", name + ".lua", name + "/init.luau", name + "/init.lua"];
    for (const file of paths) if (ctx.allFiles.has(file)) return [file];
  }
  return [];
}
var luaResolver = {
  id: "lua-luau",
  extensions: [".lua", ".luau"],
  parse: parseLua,
  resolve(spec, from, ctx) {
    const dir = posix.dirname(from);
    const self = from.replace(/(?:\.(?:client|server))?\.luau?$/, "").replace(/(?:^|\/)init$/, "");
    if (spec.startsWith("script:")) {
      return findModule([posix.join(self, spec.slice(7))], ctx);
    }
    if (spec.startsWith("tree:")) {
      const rel = spec.slice(5).replace(/^\//, "");
      const parts = rel.split("/");
      for (let n = parts.length; n > 0; n--) {
        const mapped = ctx.luaTree?.get(parts.slice(0, n).join("/"));
        if (mapped) return findModule([posix.join(mapped, ...parts.slice(n))], ctx);
      }
      return findModule([rel, "src/" + rel], ctx);
    }
    if (spec.startsWith("@self/")) return findModule([posix.join(self, spec.slice(6))], ctx);
    if (spec.startsWith("@")) {
      const [alias, ...rest] = spec.slice(1).split("/");
      let folder = dir;
      for (; ; ) {
        const prefix = ctx.luaAliases?.get(posix.join(folder, alias));
        if (prefix) return findModule([posix.join(prefix, ...rest)], ctx);
        if (folder === ".") break;
        folder = posix.dirname(folder);
      }
      return [];
    }
    if (spec.startsWith(".")) return findModule([posix.join(dir, spec)], ctx);
    const module = spec.includes("/") || /\.luau?$/.test(spec) ? spec : spec.replace(/\./g, "/");
    return findModule([module, posix.join(dir, module), "src/" + module], ctx);
  }
};

// src/resolvers/modules.ts
import path4 from "node:path";
var posix2 = path4.posix;
function parsed(language, imports, names) {
  return {
    language,
    imports: [...new Set(imports)].map((specifier) => ({ specifier })),
    exports: [...new Set(names)]
  };
}
function clean(source) {
  return source.replace(
    /"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g,
    (token) => token.startsWith("/") || token.startsWith('"""') || token.startsWith("'''") ? token.replace(/[^\n]/g, " ") : token
  );
}
function matches(source, regex) {
  return [...source.matchAll(regex)].map((m) => m[1]);
}
function lookup(files, from) {
  return files?.filter((file) => file !== from) ?? [];
}
var cFamilyResolver = {
  id: "c-cpp",
  extensions: [".c", ".h", ".cc", ".cpp", ".cxx", ".hh", ".hpp", ".hxx", ".inl", ".ipp", ".cppm", ".ixx"],
  parse(source, file) {
    const text = clean(source);
    const imports = matches(text, /^\s*#\s*include\s*["<]([^">\r\n]+)[">]/gm);
    for (const name of matches(text, /^\s*(?:export\s+)?import\s+([\w.:]+)\s*;/gm)) {
      imports.push("module:" + name);
    }
    return parsed(/\.[ch]$/.test(file) ? "c" : "cpp", imports, [
      ...matches(text, /^\s*(?:export\s+)?(?:typedef\s+)?(?:class|struct|enum(?:\s+class)?|union)\s+([A-Za-z_]\w*)/gm),
      ...matches(text, /^\s*#\s*define\s+([A-Za-z_]\w*)/gm)
    ]);
  },
  resolve(spec, from, ctx) {
    if (spec.startsWith("module:")) return lookup(ctx.cppModules?.get(spec.slice(7)), from);
    for (const dir of [posix2.dirname(from), ".", "include", "src"]) {
      const file = posix2.join(dir, spec);
      if (ctx.allFiles.has(file)) return [file];
    }
    return [];
  }
};
var dartResolver = {
  id: "dart",
  extensions: [".dart"],
  parse(source) {
    const text = clean(source);
    return parsed(
      "dart",
      matches(text, /^\s*(?:import|export|part)\s+['"]([^'"\r\n]+)['"]/gm),
      matches(text, /^\s*(?:(?:abstract|final|base|sealed|interface)\s+)*(?:class|mixin|enum|extension|typedef)\s+([A-Za-z]\w*)/gm)
    );
  },
  resolve(spec, from, ctx) {
    if (spec.startsWith("dart:")) return [];
    const pkg = /^package:([^/]+)\/(.+)$/.exec(spec);
    const dir = pkg ? ctx.dartPackages?.get(pkg[1]) : posix2.dirname(from);
    if (!dir) return [];
    const target = posix2.join(dir, pkg ? pkg[2] : spec);
    return ctx.allFiles.has(target) ? [target] : [];
  }
};
var swiftResolver = {
  id: "swift",
  extensions: [".swift"],
  parse(source) {
    const text = clean(source);
    return parsed(
      "swift",
      matches(text, /^\s*(?:@\w+\s+)*(?:(?:public|internal|private)\s+)?import\s+(?:(?:class|enum|struct|func|var|let|typealias|protocol)\s+)?(\w+)/gm),
      matches(text, /^\s*(?:public|open)\s+(?:(?:final|static|indirect)\s+)*(?:class|struct|enum|func|actor|protocol|typealias)\s+(\w+)/gm)
    );
  },
  resolve(spec, from, ctx) {
    return lookup(ctx.swiftTargets?.get(spec), from);
  }
};
function elixirSource(source) {
  return source.replace(/"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|#[^\n]*/g, " ");
}
var elixirResolver = {
  id: "elixir",
  extensions: [".ex", ".exs"],
  parse(source) {
    const text = elixirSource(source);
    const imports = [];
    for (const m of text.matchAll(/^\s*(?:alias|import|require|use)\s+([A-Z]\w*(?:\.[A-Z]\w*)*)(?:\.\{([^}]+)\})?/gm)) {
      if (m[2]) {
        for (const part of m[2].split(",")) imports.push(m[1] + "." + part.trim());
      } else imports.push(m[1]);
    }
    return parsed("elixir", imports, matches(text, /^\s*(?:def|defmacro)\s+([a-z]\w*[?!]?)/gm));
  },
  resolve(spec, from, ctx) {
    return lookup(ctx.elixirModules?.get(spec), from);
  }
};
function append(map, name, file) {
  const list = map.get(name) ?? [];
  list.push(file);
  map.set(name, list);
}
function indexModules(ctx) {
  ctx.swiftTargets = /* @__PURE__ */ new Map();
  ctx.cppModules = /* @__PURE__ */ new Map();
  ctx.dartPackages = /* @__PURE__ */ new Map();
  ctx.elixirModules = /* @__PURE__ */ new Map();
  ctx.luaTree = /* @__PURE__ */ new Map();
  ctx.luaAliases = /* @__PURE__ */ new Map();
  for (const file of ctx.allFiles) {
    const swift = /(?:^|\/)Sources\/([^/]+)\/.+\.swift$/.exec(file);
    if (swift) append(ctx.swiftTargets, swift[1], file);
    if (/\.(?:ixx|cppm|cpp|cc|cxx)$/.test(file)) {
      const name = /^\s*export\s+module\s+([\w.:]+)\s*;/m.exec(clean(ctx.readFile(file) ?? ""));
      if (name) append(ctx.cppModules, name[1], file);
    }
    if (/\.exs?$/.test(file)) {
      const names = matches(elixirSource(ctx.readFile(file) ?? ""), /^\s*defmodule\s+([A-Z][\w.]*)/gm);
      for (const name of names) append(ctx.elixirModules, name, file);
    }
    if (posix2.basename(file) === "pubspec.yaml") {
      const name = /^name:\s*['"]?([\w-]+)/m.exec(ctx.readFile(file) ?? "");
      if (name) ctx.dartPackages.set(name[1], posix2.join(posix2.dirname(file), "lib"));
    }
    if (posix2.basename(file) === ".luaurc" || file.endsWith(".project.json")) {
      const dir = posix2.dirname(file);
      try {
        const json = JSON.parse(ctx.readFile(file) ?? "{}");
        if (posix2.basename(file) === ".luaurc") {
          for (const [name, value] of Object.entries(json.aliases ?? {})) {
            if (typeof value === "string") ctx.luaAliases.set(posix2.join(dir, name), posix2.join(dir, value));
          }
        } else {
          const visit = (node, prefix, depth) => {
            if (!node || typeof node !== "object" || depth > 64) return;
            for (const [key, value] of Object.entries(node)) {
              if (key === "$path" && typeof value === "string") {
                ctx.luaTree.set(prefix, posix2.join(dir, value));
              } else if (!key.startsWith("$")) visit(value, posix2.join(prefix, key), depth + 1);
            }
          };
          visit(json.tree, "", 0);
        }
      } catch {
      }
    }
  }
}

// src/resolvers/php.ts
import path5 from "node:path";
function stripPhpComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "").replace(/#[^\n]*/g, "");
}
function extractPhpNamespace(content) {
  const clean2 = stripPhpComments(content);
  const m = /\bnamespace\s+([A-Za-z_][A-Za-z0-9_\\]*)\s*[;{]/.exec(clean2);
  return m ? m[1] : null;
}
var phpResolver = {
  id: "php",
  extensions: [".php"],
  parse(content) {
    const clean2 = stripPhpComments(content);
    const imports = [];
    const seen = /* @__PURE__ */ new Set();
    const exports = [];
    const seenExports = /* @__PURE__ */ new Set();
    const groupUseRe = /^\s*use\s+([A-Za-z_][A-Za-z0-9_\\]*)\\\{([^}]+)\}\s*;/gm;
    let m;
    while ((m = groupUseRe.exec(clean2)) !== null) {
      const prefix = m[1];
      for (const part of m[2].split(",")) {
        const sym = part.trim().split(/\s+as\s+/i)[0]?.trim();
        if (sym) {
          const full = `${prefix}\\${sym}`;
          if (!seen.has(full)) {
            seen.add(full);
            imports.push({ specifier: full });
          }
        }
      }
    }
    const useRe = /^\s*use\s+(?:function\s+|const\s+)?\\?([A-Za-z_][A-Za-z0-9_\\]*)(?:\s+as\s+[A-Za-z_][A-Za-z0-9_]*)?\s*;/gm;
    while ((m = useRe.exec(clean2)) !== null) {
      const spec = m[1];
      if (!seen.has(spec)) {
        seen.add(spec);
        imports.push({ specifier: spec });
      }
    }
    const reqRe = /\b(?:require|require_once|include|include_once)\s*\(?\s*['"]([^'"]+)['"]\s*\)?/g;
    while ((m = reqRe.exec(clean2)) !== null) {
      const spec = `file:${m[1]}`;
      if (!seen.has(spec)) {
        seen.add(spec);
        imports.push({ specifier: spec });
      }
    }
    const symRe = /\b(?:final\s+|abstract\s+|readonly\s+)*(?:class|interface|trait|enum)\s+([A-Za-z_][A-Za-z0-9_]*)\b/g;
    while ((m = symRe.exec(clean2)) !== null) {
      const sym = m[1];
      if (!seenExports.has(sym)) {
        seenExports.add(sym);
        exports.push(sym);
      }
    }
    return {
      language: "php",
      imports,
      exports
    };
  },
  resolve(specifier, fromFile, ctx) {
    const normalizedFrom = normalizePosixPath(fromFile);
    const fromDir = path5.posix.dirname(normalizedFrom);
    if (specifier.startsWith("file:")) {
      const rel = specifier.slice(5);
      const joined = normalizePosixPath(path5.posix.join(fromDir, rel));
      if (ctx.allFiles.has(joined) && joined !== normalizedFrom) return [joined];
      return [];
    }
    if (ctx.phpPsr4Map) {
      for (const [prefix, dir] of ctx.phpPsr4Map.entries()) {
        if (specifier.startsWith(prefix)) {
          const rest = specifier.slice(prefix.length).replace(/\\/g, "/");
          const candidate = normalizePosixPath(path5.posix.join(dir, `${rest}.php`));
          if (ctx.allFiles.has(candidate) && candidate !== normalizedFrom) {
            return [candidate];
          }
        }
      }
    }
    if (ctx.phpNamespaceMap) {
      const lastSlash = specifier.lastIndexOf("\\");
      if (lastSlash > 0) {
        const ns = specifier.slice(0, lastSlash);
        const className = specifier.slice(lastSlash + 1);
        const files = ctx.phpNamespaceMap.get(ns) ?? [];
        const exact = files.filter((f) => (f.split("/").pop() ?? "") === `${className}.php`);
        const chosen = exact.length > 0 ? exact : files;
        return chosen.filter((f) => f !== normalizedFrom);
      }
    }
    return [];
  }
};

// src/resolvers/python.ts
import path6 from "node:path";
function stripPythonCommentsAndDocstrings(source) {
  const withoutTriple = source.replace(/("""[\s\S]*?"""|'''[\s\S]*?''')/g, "");
  return withoutTriple.split("\n").map((line) => {
    let inSingle = false;
    let inDouble = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === "\\") {
        i++;
        continue;
      }
      if (ch === "'" && !inDouble) inSingle = !inSingle;
      else if (ch === '"' && !inSingle) inDouble = !inDouble;
      else if (ch === "#" && !inSingle && !inDouble) {
        return line.slice(0, i);
      }
    }
    return line;
  }).join("\n");
}
var pythonResolver = {
  id: "python",
  extensions: [".py"],
  parse(content) {
    const clean2 = stripPythonCommentsAndDocstrings(content);
    const imports = [];
    const seenImports = /* @__PURE__ */ new Set();
    const exports = [];
    const seenExports = /* @__PURE__ */ new Set();
    const addImp = (spec) => {
      const trimmed = spec.trim();
      if (trimmed && !seenImports.has(trimmed)) {
        seenImports.add(trimmed);
        imports.push({ specifier: trimmed });
      }
    };
    const lines = clean2.split("\n");
    for (const rawLine of lines) {
      const line = rawLine.trim();
      const fromMatch = /^from\s+(\.+[A-Za-z0-9_.]*|[A-Za-z_][A-Za-z0-9_.]*)\s+import\s+(.+)$/.exec(
        line
      );
      if (fromMatch) {
        const mod = fromMatch[1];
        const importedList = fromMatch[2].replace(/[()]/g, "");
        addImp(mod);
        if (/^\.+$/.test(mod)) {
          for (const part of importedList.split(",")) {
            const name = part.trim().split(/\s+as\s+/)[0]?.trim();
            if (name && name !== "*") {
              addImp(`${mod}${name}`);
            }
          }
        }
        continue;
      }
      const importMatch = /^import\s+(.+)$/.exec(line);
      if (importMatch) {
        for (const part of importMatch[1].split(",")) {
          const mod = part.trim().split(/\s+as\s+/)[0]?.trim();
          if (mod) addImp(mod);
        }
        continue;
      }
      const exportMatch = /^(?:async\s+def|def|class)\s+([A-Za-z][A-Za-z0-9_]*)\b/.exec(rawLine);
      if (exportMatch && !exportMatch[1].startsWith("_")) {
        const name = exportMatch[1];
        if (!seenExports.has(name)) {
          seenExports.add(name);
          exports.push(name);
        }
      }
    }
    return {
      language: "python",
      imports,
      exports
    };
  },
  resolve(specifier, fromFile, ctx) {
    const normalizedFrom = normalizePosixPath(fromFile);
    const fromDir = path6.posix.dirname(normalizedFrom);
    const tryPythonPath = (basePath) => {
      const clean2 = normalizePosixPath(basePath);
      if (ctx.allFiles.has(`${clean2}.py`)) return `${clean2}.py`;
      if (ctx.allFiles.has(`${clean2}/__init__.py`)) return `${clean2}/__init__.py`;
      return null;
    };
    const relMatch = /^(\.+)(.*)$/.exec(specifier);
    if (relMatch) {
      const dots = relMatch[1].length;
      const rest = relMatch[2];
      let targetDir = fromDir;
      for (let i = 1; i < dots; i++) {
        targetDir = path6.posix.dirname(targetDir);
      }
      if (!rest) {
        const initPath = normalizePosixPath(path6.posix.join(targetDir, "__init__.py"));
        return ctx.allFiles.has(initPath) ? [initPath] : [];
      }
      const relSub = rest.replace(/\./g, "/");
      const hit = tryPythonPath(path6.posix.join(targetDir, relSub));
      return hit ? [hit] : [];
    }
    const modPath = specifier.replace(/\./g, "/");
    const direct = tryPythonPath(modPath) ?? tryPythonPath(path6.posix.join("src", modPath));
    return direct ? [direct] : [];
  }
};

// src/resolvers/ruby.ts
import path7 from "node:path";
function stripRubyComments(source) {
  return source.replace(/^=begin[\s\S]*?^=end\s*$/gm, "").replace(/#[^\n]*/g, "");
}
var rubyResolver = {
  id: "ruby",
  extensions: [".rb"],
  parse(content) {
    const clean2 = stripRubyComments(content);
    const imports = [];
    const seen = /* @__PURE__ */ new Set();
    const exports = [];
    const seenExports = /* @__PURE__ */ new Set();
    const reqRelRe = /\brequire_relative\s*\(?\s*['"]([^'"]+)['"]\s*\)?/g;
    let m;
    while ((m = reqRelRe.exec(clean2)) !== null) {
      const spec = `rel:${m[1]}`;
      if (!seen.has(spec)) {
        seen.add(spec);
        imports.push({ specifier: spec });
      }
    }
    const reqRe = /\brequire\s*\(?\s*['"]([^'"]+)['"]\s*\)?/g;
    while ((m = reqRe.exec(clean2)) !== null) {
      const spec = m[1];
      if (!seen.has(spec)) {
        seen.add(spec);
        imports.push({ specifier: spec });
      }
    }
    const symRe = /^\s*(?:class|module)\s+([A-Z][A-Za-z0-9_:]*)/gm;
    while ((m = symRe.exec(clean2)) !== null) {
      const sym = m[1];
      if (!seenExports.has(sym)) {
        seenExports.add(sym);
        exports.push(sym);
      }
    }
    return {
      language: "ruby",
      imports,
      exports
    };
  },
  resolve(specifier, fromFile, ctx) {
    const normalizedFrom = normalizePosixPath(fromFile);
    const fromDir = path7.posix.dirname(normalizedFrom);
    const tryRb = (candidate) => {
      const clean2 = normalizePosixPath(candidate);
      if (ctx.allFiles.has(clean2)) return clean2;
      if (ctx.allFiles.has(`${clean2}.rb`)) return `${clean2}.rb`;
      return null;
    };
    if (specifier.startsWith("rel:")) {
      const relTarget = specifier.slice(4);
      const hit = tryRb(path7.posix.join(fromDir, relTarget));
      return hit && hit !== normalizedFrom ? [hit] : [];
    }
    const candidates = [
      specifier,
      path7.posix.join("lib", specifier),
      path7.posix.join("app", specifier),
      path7.posix.join("app/models", specifier),
      path7.posix.join("app/services", specifier)
    ];
    for (const c of candidates) {
      const hit = tryRb(c);
      if (hit && hit !== normalizedFrom) return [hit];
    }
    return [];
  }
};

// src/resolvers/rust.ts
import path8 from "node:path";
function stripRustComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
}
var rustResolver = {
  id: "rust",
  extensions: [".rs"],
  parse(content) {
    const clean2 = stripRustComments(content);
    const imports = [];
    const seen = /* @__PURE__ */ new Set();
    const exports = [];
    const seenExports = /* @__PURE__ */ new Set();
    const addImp = (spec) => {
      if (spec && !seen.has(spec)) {
        seen.add(spec);
        imports.push({ specifier: spec });
      }
    };
    const modRe = /\b(?:pub(?:\([^)]*\))?\s+)?mod\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*;/g;
    let m;
    while ((m = modRe.exec(clean2)) !== null) {
      addImp(`mod:${m[1]}`);
    }
    const useRe = /\b(?:pub(?:\([^)]*\))?\s+)?use\s+((?:crate|super|self)(?:::[a-zA-Z0-9_]+)+)/g;
    while ((m = useRe.exec(clean2)) !== null) {
      addImp(m[1]);
    }
    const pubRe = /^\s*pub(?:\([^)]*\))?\s+(?:async\s+)?(?:fn|struct|enum|trait|type|const)\s+([A-Za-z_][A-Za-z0-9_]*)\b/gm;
    while ((m = pubRe.exec(clean2)) !== null) {
      const sym = m[1];
      if (!seenExports.has(sym)) {
        seenExports.add(sym);
        exports.push(sym);
      }
    }
    return {
      language: "rust",
      imports,
      exports
    };
  },
  resolve(specifier, fromFile, ctx) {
    const normalizedFrom = normalizePosixPath(fromFile);
    const fromDir = path8.posix.dirname(normalizedFrom);
    const tryRustMod = (dir, modName) => {
      const fileCandidate = normalizePosixPath(path8.posix.join(dir, `${modName}.rs`));
      if (ctx.allFiles.has(fileCandidate)) return fileCandidate;
      const modCandidate = normalizePosixPath(path8.posix.join(dir, modName, "mod.rs"));
      if (ctx.allFiles.has(modCandidate)) return modCandidate;
      return null;
    };
    if (specifier.startsWith("mod:")) {
      const modName = specifier.slice(4);
      const hit = tryRustMod(fromDir, modName);
      return hit ? [hit] : [];
    }
    const parts = specifier.split("::");
    if (parts[0] === "crate" && parts.length >= 2) {
      const srcIdx = normalizedFrom.indexOf("src/");
      const crateSrc = srcIdx >= 0 ? normalizedFrom.slice(0, srcIdx + 3) : "src";
      for (let len = parts.length - 1; len >= 1; len--) {
        const segs = parts.slice(1, len + 1);
        const modName = segs[segs.length - 1];
        const parent = path8.posix.join(crateSrc, ...segs.slice(0, -1));
        const hit = tryRustMod(parent, modName);
        if (hit && hit !== normalizedFrom) return [hit];
      }
    }
    if (parts[0] === "super" && parts.length >= 2) {
      const parentDir = path8.posix.dirname(fromDir);
      const hit = tryRustMod(parentDir, parts[1]);
      if (hit && hit !== normalizedFrom) return [hit];
    }
    return [];
  }
};

// src/resolvers/sfc.ts
function extractScriptBlocks(sfcSource) {
  const blocks = [];
  const scriptRe = /<script\b[^>]*>([\s\S]*?)<\/script>/gi;
  let match;
  while ((match = scriptRe.exec(sfcSource)) !== null) {
    blocks.push(match[1] ?? "");
  }
  return blocks.join("\n");
}
var sfcResolver = {
  id: "vue-svelte",
  extensions: [".vue", ".svelte"],
  parse(content, relPath) {
    const scriptBody = extractScriptBlocks(content);
    const parsed2 = parseJsTsSource(scriptBody);
    const isVue = relPath.toLowerCase().endsWith(".vue");
    return {
      language: isVue ? "vue" : "svelte",
      imports: parsed2.imports,
      exports: parsed2.exports
    };
  },
  resolve(specifier, fromFile, ctx) {
    return jsTsResolver.resolve(specifier, fromFile, ctx);
  }
};

// src/resolvers/index.ts
var BUILTIN_RESOLVERS = [
  luaResolver,
  cFamilyResolver,
  dartResolver,
  swiftResolver,
  elixirResolver,
  jsTsResolver,
  sfcResolver,
  pythonResolver,
  goResolver,
  rustResolver,
  csharpResolver,
  jvmResolver,
  rubyResolver,
  phpResolver
];
var EXTENSION_MAP = /* @__PURE__ */ new Map();
for (const resolver of BUILTIN_RESOLVERS) {
  for (const ext of resolver.extensions) {
    EXTENSION_MAP.set(ext.toLowerCase(), resolver);
  }
}
function getResolverForFile(filePath) {
  const ext = path9.posix.extname(filePath.replace(/\\/g, "/")).toLowerCase();
  return EXTENSION_MAP.get(ext) ?? null;
}

// src/git.ts
function runGit(repoRoot, args) {
  return execFileSync("git", args, {
    cwd: repoRoot,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true
  });
}
function getRepoRoot(cwd = process.cwd()) {
  const out = execFileSync("git", ["rev-parse", "--show-toplevel"], {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true
  }).trim();
  return out;
}
function hasCommits(repoRoot) {
  try {
    runGit(repoRoot, ["rev-parse", "--verify", "HEAD"]);
    return true;
  } catch {
    return false;
  }
}
function getTrackedFiles(repoRoot) {
  const out = runGit(repoRoot, ["ls-files", "-z"]);
  const files = /* @__PURE__ */ new Set();
  for (const entry of out.split("\0")) {
    if (entry.length > 0) {
      files.add(normalizePosixPath(entry));
    }
  }
  return files;
}
function getUntrackedFiles(repoRoot) {
  const out = runGit(repoRoot, ["ls-files", "--others", "--exclude-standard", "-z"]);
  return out.split("\0").filter((entry) => entry.length > 0).map(normalizePosixPath);
}
function validateGitRef(ref) {
  const trimmed = ref.trim();
  if (!trimmed) {
    throw new Error("Git ref must not be empty.");
  }
  if (trimmed.startsWith("-")) {
    throw new Error(`Unsafe git ref "${trimmed}": refs cannot start with "-".`);
  }
  if (/[\x00-\x1f\x7f]/.test(ref)) {
    throw new Error("Unsafe git ref: control characters are not allowed.");
  }
  return trimmed;
}
function buildDiffBaseArgs(repoRoot, options) {
  if (options.staged) {
    return { args: ["--cached"], refSpec: "staged" };
  }
  if (options.ref) {
    const safeRef = validateGitRef(options.ref);
    return { args: [safeRef], refSpec: safeRef };
  }
  if (hasCommits(repoRoot)) {
    return { args: ["HEAD"], refSpec: "working-tree vs HEAD" };
  }
  return { args: ["--cached"], refSpec: "working-tree" };
}
function parseNameStatusZ(raw) {
  const result = /* @__PURE__ */ new Map();
  const parts = raw.split("\0");
  let i = 0;
  while (i < parts.length) {
    const token = parts[i];
    if (!token) {
      i++;
      continue;
    }
    const code2 = token[0];
    if (code2 === "R" || code2 === "C") {
      const oldPath = parts[i + 1];
      const newPath = parts[i + 2];
      if (newPath) {
        result.set(normalizePosixPath(newPath), {
          status: code2,
          oldPath: oldPath ? normalizePosixPath(oldPath) : void 0
        });
      }
      i += 3;
    } else {
      const filePath = parts[i + 1];
      if (filePath) {
        result.set(normalizePosixPath(filePath), { status: code2 });
      }
      i += 2;
    }
  }
  return result;
}
function parseNumstatZ(raw) {
  const result = /* @__PURE__ */ new Map();
  const parts = raw.split("\0");
  let i = 0;
  while (i < parts.length) {
    const entry = parts[i];
    if (!entry) {
      i++;
      continue;
    }
    const tabParts = entry.split("	");
    if (tabParts.length < 3) {
      i++;
      continue;
    }
    const addStr = tabParts[0];
    const delStr = tabParts[1];
    const binary = addStr === "-" || delStr === "-";
    const additions = binary ? 0 : Number.parseInt(addStr, 10) || 0;
    const deletions = binary ? 0 : Number.parseInt(delStr, 10) || 0;
    if (tabParts[2] === "") {
      const newPath = parts[i + 2];
      if (newPath) {
        result.set(normalizePosixPath(newPath), { additions, deletions, binary });
      }
      i += 3;
    } else {
      const filePath = tabParts.slice(2).join("	");
      result.set(normalizePosixPath(filePath), { additions, deletions, binary });
      i += 1;
    }
  }
  return result;
}
function getChangedFilesFromGit(repoRoot, options = {}) {
  const { args, refSpec } = buildDiffBaseArgs(repoRoot, options);
  const common = ["--no-ext-diff", "--no-textconv", "--find-renames", ...args, "--"];
  const nameStatusRaw = runGit(repoRoot, ["diff", "--name-status", "-z", ...common]);
  const numstatRaw = runGit(repoRoot, ["diff", "--numstat", "-z", ...common]);
  const statusMap = parseNameStatusZ(nameStatusRaw);
  const numstatMap = parseNumstatZ(numstatRaw);
  const files = [];
  const seen = /* @__PURE__ */ new Set();
  const patches = options.includeDiffText && statusMap.size ? runGit(repoRoot, ["diff", "--patch", "--no-color", ...common]).split(/(?=^diff --git )/m) : [];
  for (const [filePath, info] of statusMap.entries()) {
    seen.add(filePath);
    const stat = numstatMap.get(filePath) ?? { additions: 0, deletions: 0, binary: false };
    let diffText;
    if (options.includeDiffText) {
      diffText = patches.length === statusMap.size ? patches[files.length] : getFileDiffText(repoRoot, filePath, args, info.oldPath);
    }
    files.push({
      path: filePath,
      oldPath: info.oldPath,
      status: info.status,
      additions: stat.additions,
      deletions: stat.deletions,
      binary: stat.binary,
      diffText
    });
  }
  if (options.includeUntracked && !options.ref && !options.staged) {
    for (const relPath of getUntrackedFiles(repoRoot)) {
      if (seen.has(relPath)) continue;
      seen.add(relPath);
      let additions = 0;
      let binary = false;
      let diffText;
      try {
        const buf = readLocalFile(repoRoot, relPath);
        if (!buf) continue;
        binary = buf.includes(0);
        if (!binary) {
          const text = buf.toString("utf8");
          const lines = text.length === 0 ? [] : text.replace(/\r?\n$/, "").split(/\r?\n/);
          additions = lines.length;
          if (options.includeDiffText) {
            diffText = [
              `diff --git a/${relPath} b/${relPath}`,
              "new file mode 100644",
              "--- /dev/null",
              `+++ b/${relPath}`,
              `@@ -0,0 +1,${lines.length} @@`,
              ...lines.map((l) => `+${l}`)
            ].join("\n");
          }
        }
      } catch {
      }
      files.push({
        path: relPath,
        status: "A",
        additions,
        deletions: 0,
        binary,
        diffText
      });
    }
  }
  return { files, refSpec };
}
function getFileDiffText(repoRoot, filePath, baseArgs, oldPath) {
  try {
    return runGit(repoRoot, [
      "--literal-pathspecs",
      "diff",
      "--no-color",
      "--no-textconv",
      "--no-ext-diff",
      "--find-renames",
      ...baseArgs,
      "--",
      ...oldPath ? [oldPath] : [],
      filePath
    ]);
  } catch {
    return "";
  }
}
function extractTargetGitRef(ref) {
  if (!ref) return null;
  if (ref.includes("...")) {
    const right = ref.split("...")[1]?.trim();
    return validateGitRef(right || "HEAD");
  }
  if (ref.includes("..")) {
    const right = ref.split("..")[1]?.trim();
    return validateGitRef(right || "HEAD");
  }
  return null;
}
function extractBaseGitRef(repoRoot, options = {}) {
  if (options.staged || !options.ref) {
    return hasCommits(repoRoot) ? "HEAD" : null;
  }
  const ref = validateGitRef(options.ref);
  if (ref.includes("...")) {
    const [leftRaw, rightRaw] = ref.split("...");
    const left = validateGitRef(leftRaw?.trim() || "HEAD");
    const right = validateGitRef(rightRaw?.trim() || "HEAD");
    try {
      return runGit(repoRoot, ["merge-base", left, right]).trim();
    } catch {
      return left;
    }
  }
  if (ref.includes("..")) {
    const left = validateGitRef(ref.split("..")[0]?.trim() || "HEAD");
    return left;
  }
  return ref;
}
function readLocalFile(root, file) {
  try {
    const absolute = realpathSync(path10.resolve(root, file));
    const relative = path10.relative(root, absolute);
    if (relative === ".." || relative.startsWith(".." + path10.sep) || path10.isAbsolute(relative)) return null;
    if (!statSync(absolute).isFile()) return null;
    return readFileSync(absolute);
  } catch {
    return null;
  }
}
function cachedReader(read) {
  const files = /* @__PURE__ */ new Map();
  return (path15) => {
    const file = normalizePosixPath(path15);
    if (!files.has(file)) files.set(file, read(file));
    return files.get(file);
  };
}
function objectReader(root, ref) {
  return cachedReader((file) => {
    try {
      return runGit(root, ["cat-file", "blob", ref + ":" + file]);
    } catch {
      return null;
    }
  });
}
function createRepoFileReader(root, options = {}) {
  const target = options.staged ? "" : extractTargetGitRef(options.ref);
  if (target !== null) return objectReader(root, target);
  return cachedReader((file) => {
    const bytes = readLocalFile(root, file);
    return bytes && !bytes.includes(0) ? bytes.toString("utf8") : null;
  });
}
function listBlobs(root, ref) {
  const entries = runGit(root, ref ? ["ls-tree", "-rz", "--full-tree", validateGitRef(ref), "--"] : ["ls-files", "-sz"]);
  const blobs = /* @__PURE__ */ new Map();
  for (const entry of entries.split("\0")) {
    const tab = entry.indexOf("	");
    if (tab < 0) continue;
    const [mode, second, third] = entry.slice(0, tab).split(" ");
    if (!mode?.startsWith("100") || !ref && third !== "0") continue;
    const oid = ref ? third : second;
    if (oid) blobs.set(normalizePosixPath(entry.slice(tab + 1)), oid);
  }
  return blobs;
}
var blobCache = /* @__PURE__ */ new Map();
var cachedUnits = 0;
function rememberBlob(id, source) {
  const size = source?.length ?? 0;
  if (size > 512 * 1024) return;
  while (blobCache.size >= 16e3 || cachedUnits + size > 16 * 1024 * 1024) {
    const first = blobCache.keys().next().value;
    cachedUnits -= blobCache.get(first)?.length ?? 0;
    blobCache.delete(first);
  }
  blobCache.set(id, source);
  cachedUnits += size;
}
function readBatch(root, ids, output) {
  let bytes;
  try {
    bytes = execFileSync("git", ["cat-file", "--batch"], {
      cwd: root,
      input: ids.join("\n") + "\n",
      maxBuffer: 64 * 1024 * 1024,
      windowsHide: true,
      stdio: ["pipe", "pipe", "pipe"]
    });
  } catch (error) {
    if (error.code !== "ENOBUFS" || ids.length <= 1) throw error;
    const mid = Math.floor(ids.length / 2);
    readBatch(root, ids.slice(0, mid), output);
    readBatch(root, ids.slice(mid), output);
    return;
  }
  let start = 0;
  for (const id of ids) {
    const end = bytes.indexOf(10, start);
    const [oid, type, size] = bytes.toString("ascii", start, end).split(" ");
    const stop = end + 1 + Number(size);
    if (oid !== id || type !== "blob" || bytes[stop] !== 10) {
      throw new Error("Invalid Git batch output for " + id);
    }
    const content = bytes.subarray(end + 1, stop);
    const source = content.includes(0) ? null : content.toString("utf8");
    output.set(id, source);
    rememberBlob(id, source);
    start = stop + 1;
  }
}
function batchReader(root, blobs, include) {
  const byId = /* @__PURE__ */ new Map();
  const wanted = /* @__PURE__ */ new Set();
  for (const [file, id] of blobs) {
    if (!include(file)) continue;
    if (blobCache.has(id)) byId.set(id, blobCache.get(id));
    else wanted.add(id);
  }
  const ids = [...wanted];
  for (let i = 0; i < ids.length; i += 512) readBatch(root, ids.slice(i, i + 512), byId);
  return (file) => byId.get(blobs.get(normalizePosixPath(file)) ?? "") ?? null;
}
function isAnalysisInput(file) {
  return !!getResolverForFile(file) || /(?:^|\/)(?:package\.json|tsconfig(?:\.base)?\.json|jsconfig\.json|composer\.json|go\.mod|\.difforder\.json|pubspec\.yaml|\.luaurc|[^/]+\.project\.json)$/.test(file);
}
function getAnalysisSnapshot(root, options, changes) {
  const target = options.staged ? "" : extractTargetGitRef(options.ref);
  const tree = target === null ? null : listBlobs(root, target);
  const allFiles = tree ? new Set(tree.keys()) : getTrackedFiles(root);
  const readFile = tree ? batchReader(root, tree, isAnalysisInput) : createRepoFileReader(root, options);
  const wanted = new Set(changes.filter((f) => ["D", "M", "R"].includes(f.status)).map((f) => f.oldPath ?? f.path).filter(isAnalysisInput));
  const base = wanted.size ? extractBaseGitRef(root, options) : null;
  const readBaseFile = base ? batchReader(root, listBlobs(root, base), (file) => wanted.has(file)) : () => null;
  return { allFiles, readFile, readBaseFile };
}

// src/graph.ts
import path11 from "node:path";
function stripJsonCommentsAndTrailingCommas(raw) {
  let out = "";
  let inString = false;
  let i = 0;
  while (i < raw.length) {
    const ch = raw[i];
    if (inString) {
      out += ch;
      if (ch === "\\" && i + 1 < raw.length) {
        out += raw[i + 1];
        i += 2;
        continue;
      }
      if (ch === '"') inString = false;
      i++;
      continue;
    }
    if (ch === '"') {
      inString = true;
      out += ch;
      i++;
      continue;
    }
    if (ch === "/" && raw[i + 1] === "/") {
      i += 2;
      while (i < raw.length && raw[i] !== "\n") i++;
      continue;
    }
    if (ch === "/" && raw[i + 1] === "*") {
      i += 2;
      while (i < raw.length && !(raw[i] === "*" && raw[i + 1] === "/")) i++;
      i += 2;
      continue;
    }
    out += ch;
    i++;
  }
  return out.replace(/,\s*([}\]])/g, "$1");
}
function loadTsConfigPaths(allFiles, readFile) {
  const candidates = ["tsconfig.json", "tsconfig.base.json", "jsconfig.json"];
  for (const cfgFile of candidates) {
    if (!allFiles.has(cfgFile)) continue;
    const raw = readFile(cfgFile);
    if (!raw) continue;
    try {
      const parsed2 = JSON.parse(stripJsonCommentsAndTrailingCommas(raw));
      const baseUrl = normalizePosixPath(parsed2.compilerOptions?.baseUrl ?? ".");
      const rawPaths = parsed2.compilerOptions?.paths ?? {};
      const paths = Object.entries(rawPaths).map(([pattern, targets]) => ({
        pattern,
        targets: Array.isArray(targets) ? targets : []
      }));
      if (paths.length > 0 || baseUrl !== ".") {
        return { baseUrl, paths };
      }
    } catch {
    }
  }
  return void 0;
}
function loadGoModulePath(allFiles, readFile) {
  if (!allFiles.has("go.mod")) return null;
  const raw = readFile("go.mod");
  if (!raw) return null;
  const match = /^\s*module\s+([^\s]+)/m.exec(raw);
  return match ? match[1] : null;
}
function loadWorkspacePackages(allFiles, readFile) {
  const map = /* @__PURE__ */ new Map();
  for (const file of allFiles) {
    if (file === "package.json" || !file.endsWith("/package.json")) continue;
    if (file.includes("node_modules/")) continue;
    const raw = readFile(file);
    if (!raw) continue;
    try {
      const pkg = JSON.parse(raw);
      if (!pkg.name) continue;
      const pkgDir = path11.posix.dirname(file);
      const preferredEntries = [
        path11.posix.join(pkgDir, "src/index.ts"),
        path11.posix.join(pkgDir, "src/index.tsx"),
        path11.posix.join(pkgDir, "src/index.js"),
        path11.posix.join(pkgDir, "index.ts"),
        path11.posix.join(pkgDir, "index.js")
      ];
      let chosen = preferredEntries.find((candidate) => allFiles.has(candidate));
      if (!chosen && typeof pkg.main === "string") {
        chosen = normalizePosixPath(path11.posix.join(pkgDir, pkg.main));
      }
      if (chosen) {
        map.set(pkg.name, chosen);
      }
    } catch {
    }
  }
  return map;
}
function buildCSharpNamespaceMap(allFiles, readFile) {
  const csFiles = Array.from(allFiles).filter((f) => f.endsWith(".cs"));
  if (csFiles.length === 0) return void 0;
  const map = /* @__PURE__ */ new Map();
  for (const file of csFiles) {
    const content = readFile(file);
    if (!content) continue;
    const ns = extractCSharpNamespace(content);
    if (!ns) continue;
    const list = map.get(ns) ?? [];
    list.push(file);
    map.set(ns, list);
  }
  return map;
}
function buildJvmPackageMap(allFiles, readFile) {
  const jvmFiles = Array.from(allFiles).filter(
    (f) => f.endsWith(".java") || f.endsWith(".kt") || f.endsWith(".kts")
  );
  if (jvmFiles.length === 0) return void 0;
  const map = /* @__PURE__ */ new Map();
  for (const file of jvmFiles) {
    const content = readFile(file);
    if (!content) continue;
    const pkg = extractJvmPackage(content);
    if (!pkg) continue;
    const list = map.get(pkg) ?? [];
    list.push(file);
    map.set(pkg, list);
  }
  return map;
}
function loadPhpPsr4Map(allFiles, readFile) {
  if (!allFiles.has("composer.json")) return void 0;
  const raw = readFile("composer.json");
  if (!raw) return void 0;
  try {
    const parsed2 = JSON.parse(raw);
    const map = /* @__PURE__ */ new Map();
    const sections = [parsed2.autoload?.["psr-4"], parsed2["autoload-dev"]?.["psr-4"]];
    for (const section of sections) {
      if (!section) continue;
      for (const [prefix, dirVal] of Object.entries(section)) {
        const dir = Array.isArray(dirVal) ? dirVal[0] : dirVal;
        if (typeof dir === "string") {
          map.set(prefix, normalizePosixPath(dir));
        }
      }
    }
    return map.size > 0 ? map : void 0;
  } catch {
    return void 0;
  }
}
function buildPhpNamespaceMap(allFiles, readFile) {
  const phpFiles = Array.from(allFiles).filter((f) => f.endsWith(".php"));
  if (phpFiles.length === 0) return void 0;
  const map = /* @__PURE__ */ new Map();
  for (const file of phpFiles) {
    const content = readFile(file);
    if (!content) continue;
    const ns = extractPhpNamespace(content);
    if (!ns) continue;
    const list = map.get(ns) ?? [];
    list.push(file);
    map.set(ns, list);
  }
  return map;
}
function buildDependencyGraph(repoRoot, allFiles, readFile) {
  const importsMap = /* @__PURE__ */ new Map();
  const dependentsMap = /* @__PURE__ */ new Map();
  const exportsMap = /* @__PURE__ */ new Map();
  const languageMap = /* @__PURE__ */ new Map();
  const ctx = {
    repoRoot,
    allFiles,
    readFile,
    tsconfigPaths: loadTsConfigPaths(allFiles, readFile),
    goModulePath: loadGoModulePath(allFiles, readFile),
    workspacePackages: loadWorkspacePackages(allFiles, readFile),
    csharpNamespaceMap: buildCSharpNamespaceMap(allFiles, readFile),
    jvmPackageMap: buildJvmPackageMap(allFiles, readFile),
    phpPsr4Map: loadPhpPsr4Map(allFiles, readFile),
    phpNamespaceMap: buildPhpNamespaceMap(allFiles, readFile)
  };
  indexModules(ctx);
  for (const file of allFiles) {
    const resolver = getResolverForFile(file);
    if (!resolver) continue;
    const content = readFile(file);
    if (content === null) continue;
    const parsed2 = resolver.parse(content, file);
    languageMap.set(file, parsed2.language);
    exportsMap.set(file, parsed2.exports);
    const edges = [];
    const seenTargets = /* @__PURE__ */ new Set();
    for (const imp of parsed2.imports) {
      const resolvedTargets = resolver.resolve(imp.specifier, file, ctx);
      for (const target of resolvedTargets) {
        if (target === file || seenTargets.has(target)) continue;
        seenTargets.add(target);
        edges.push({
          from: file,
          to: target,
          specifier: imp.specifier,
          isTypeOnly: imp.isTypeOnly
        });
        let depSet = dependentsMap.get(target);
        if (!depSet) {
          depSet = /* @__PURE__ */ new Set();
          dependentsMap.set(target, depSet);
        }
        depSet.add(file);
      }
    }
    importsMap.set(file, edges);
  }
  return {
    importsMap,
    dependentsMap,
    exportsMap,
    languageMap
  };
}
function findStronglyConnectedComponents(nodes, adjacency) {
  let indexCounter = 0;
  const indices = /* @__PURE__ */ new Map();
  const lowlink = /* @__PURE__ */ new Map();
  const onStack = /* @__PURE__ */ new Set();
  const stack = [];
  const components = [];
  const sortedNodes = [...nodes].sort();
  const frames = [];
  function enter(node) {
    indices.set(node, indexCounter);
    lowlink.set(node, indexCounter++);
    stack.push(node);
    onStack.add(node);
    frames.push({ node, neighbors: [...adjacency.get(node) ?? []].sort(), next: 0 });
  }
  for (const root of sortedNodes) {
    if (indices.has(root)) continue;
    enter(root);
    while (frames.length) {
      const frame = frames[frames.length - 1];
      const node = frame.node;
      if (frame.next < frame.neighbors.length) {
        const target = frame.neighbors[frame.next++];
        if (!indices.has(target)) enter(target);
        else if (onStack.has(target)) {
          lowlink.set(node, Math.min(lowlink.get(node), indices.get(target)));
        }
        continue;
      }
      frames.pop();
      const parent = frames[frames.length - 1]?.node;
      if (parent !== void 0) {
        lowlink.set(parent, Math.min(lowlink.get(parent), lowlink.get(node)));
      }
      if (lowlink.get(node) === indices.get(node)) {
        const component = [];
        let member;
        do {
          member = stack.pop();
          onStack.delete(member);
          component.push(member);
        } while (member !== node);
        components.push(component.sort());
      }
    }
  }
  return components;
}
function computeTopologicalOrder(changedFiles, graph, prioritizePatterns) {
  const fileMap = /* @__PURE__ */ new Map();
  for (const f of changedFiles) {
    fileMap.set(normalizePosixPath(f.path), f);
  }
  const allChangedPaths = Array.from(fileMap.keys());
  const changedSet = new Set(allChangedPaths);
  const reviewablePaths = [];
  const generatedPaths = [];
  for (const p of allChangedPaths) {
    if (classifyLayer(p) === "generated") {
      generatedPaths.push(p);
    } else {
      reviewablePaths.push(p);
    }
  }
  generatedPaths.sort();
  const reviewableSet = new Set(reviewablePaths);
  const internalEdges = [];
  const importAdj = /* @__PURE__ */ new Map();
  for (const p of reviewablePaths) {
    const edges = graph.importsMap.get(p) ?? [];
    const targets = [];
    for (const edge of edges) {
      if (reviewableSet.has(edge.to)) {
        internalEdges.push(edge);
        targets.push(edge.to);
      }
    }
    importAdj.set(p, targets);
  }
  const sccs = findStronglyConnectedComponents(reviewablePaths, importAdj);
  const nodeToScc = /* @__PURE__ */ new Map();
  const cycles = [];
  const fileToCycleId = /* @__PURE__ */ new Map();
  sccs.forEach((members, sccIdx) => {
    for (const m of members) {
      nodeToScc.set(m, sccIdx);
    }
    if (members.length > 1) {
      const cycleId = cycles.length + 1;
      cycles.push({ id: cycleId, files: members });
      for (const m of members) {
        fileToCycleId.set(m, cycleId);
      }
    }
  });
  const sccNext = /* @__PURE__ */ new Map();
  const inDegree = /* @__PURE__ */ new Map();
  for (let i = 0; i < sccs.length; i++) {
    sccNext.set(i, /* @__PURE__ */ new Set());
    inDegree.set(i, 0);
  }
  for (const edge of internalEdges) {
    const fromScc = nodeToScc.get(edge.from);
    const toScc = nodeToScc.get(edge.to);
    if (fromScc === toScc) continue;
    const nextSet = sccNext.get(toScc);
    if (!nextSet.has(fromScc)) {
      nextSet.add(fromScc);
      inDegree.set(fromScc, (inDegree.get(fromScc) ?? 0) + 1);
    }
  }
  const filePriorityKey = (p) => {
    const info = fileMap.get(p);
    const pinned = matchesAnyGlob(p, prioritizePatterns) ? 0 : 1;
    const layerRank = getLayerRank(classifyLayer(p));
    const totalDependents = graph.dependentsMap.get(p)?.size ?? 0;
    const inDiffDependents = Array.from(graph.dependentsMap.get(p) ?? []).filter(
      (d) => changedSet.has(d)
    ).length;
    const fanIn = inDiffDependents * 3 + totalDependents;
    const churn = info.additions + info.deletions;
    return { pinned, layerRank, fanIn, churn, path: p };
  };
  const compareFile = (a, b) => {
    const ka = filePriorityKey(a);
    const kb = filePriorityKey(b);
    if (ka.pinned !== kb.pinned) return ka.pinned - kb.pinned;
    if (ka.layerRank !== kb.layerRank) return ka.layerRank - kb.layerRank;
    if (ka.fanIn !== kb.fanIn) return kb.fanIn - ka.fanIn;
    if (ka.churn !== kb.churn) return ka.churn - kb.churn;
    return ka.path.localeCompare(kb.path);
  };
  const sccPriorityKey = (sccIdx) => {
    const members = sccs[sccIdx];
    let minPinned = 1;
    let minLayerRank = Number.POSITIVE_INFINITY;
    let maxFanIn = 0;
    let totalChurn = 0;
    for (const m of members) {
      const k = filePriorityKey(m);
      if (k.pinned < minPinned) minPinned = k.pinned;
      if (k.layerRank < minLayerRank) minLayerRank = k.layerRank;
      if (k.fanIn > maxFanIn) maxFanIn = k.fanIn;
      totalChurn += k.churn;
    }
    return {
      minPinned,
      minLayerRank,
      maxFanIn,
      totalChurn,
      firstPath: members[0]
    };
  };
  const priorities = sccs.map((_, index) => sccPriorityKey(index));
  const compareScc = (a, b) => {
    const ka = priorities[a];
    const kb = priorities[b];
    return ka.minPinned - kb.minPinned || ka.minLayerRank - kb.minLayerRank || kb.maxFanIn - ka.maxFanIn || kb.totalChurn - ka.totalChurn || ka.firstPath.localeCompare(kb.firstPath);
  };
  const ready = [];
  function enqueue(id) {
    let i = ready.length;
    while (i > 0) {
      const parent = i - 1 >> 1;
      if (compareScc(ready[parent], id) <= 0) break;
      ready[i] = ready[parent];
      i = parent;
    }
    ready[i] = id;
  }
  function dequeue() {
    const first = ready[0];
    const last = ready.pop();
    if (!ready.length) return first;
    let i = 0;
    while (2 * i + 1 < ready.length) {
      let child = 2 * i + 1;
      if (child + 1 < ready.length && compareScc(ready[child + 1], ready[child]) < 0) child++;
      if (compareScc(last, ready[child]) <= 0) break;
      ready[i] = ready[child];
      i = child;
    }
    ready[i] = last;
    return first;
  }
  const sccDepth = /* @__PURE__ */ new Map();
  for (let i = 0; i < sccs.length; i++) {
    sccDepth.set(i, 0);
    if ((inDegree.get(i) ?? 0) === 0) {
      enqueue(i);
    }
  }
  const orderedPaths = [];
  const depthByFile = /* @__PURE__ */ new Map();
  while (ready.length > 0) {
    const current = dequeue();
    const currentDepth = sccDepth.get(current) ?? 0;
    const members = [...sccs[current]].sort(compareFile);
    for (const m of members) {
      orderedPaths.push(m);
      depthByFile.set(m, currentDepth);
    }
    for (const nextScc of sccNext.get(current) ?? []) {
      const prevDepth = sccDepth.get(nextScc) ?? 0;
      if (currentDepth + 1 > prevDepth) {
        sccDepth.set(nextScc, currentDepth + 1);
      }
      const deg = (inDegree.get(nextScc) ?? 1) - 1;
      inDegree.set(nextScc, deg);
      if (deg === 0) {
        enqueue(nextScc);
      }
    }
  }
  let maxDepth = 0;
  for (const depth of depthByFile.values()) maxDepth = Math.max(maxDepth, depth);
  for (const gp of generatedPaths) {
    orderedPaths.push(gp);
    depthByFile.set(gp, maxDepth + 1);
  }
  return {
    orderedPaths,
    cycles,
    fileToCycleId,
    depthByFile,
    internalEdges
  };
}
function countDependencyInversions(order, internalEdges) {
  const pos = /* @__PURE__ */ new Map();
  order.forEach((p, idx) => pos.set(p, idx));
  let inversions = 0;
  for (const edge of internalEdges) {
    const consumerPos = pos.get(edge.from);
    const depPos = pos.get(edge.to);
    if (consumerPos !== void 0 && depPos !== void 0 && consumerPos < depPos) {
      inversions++;
    }
  }
  return inversions;
}
function computeBlastRadius(changedPaths, graph, maxDepth = 2) {
  if (maxDepth <= 0) return [];
  const visitedDistance = /* @__PURE__ */ new Map();
  const directTriggers = /* @__PURE__ */ new Map();
  let frontier = [...changedPaths];
  for (let distance = 1; distance <= maxDepth && frontier.length; distance++) {
    const next = [];
    for (const file of frontier) {
      const roots = directTriggers.get(file) ?? [file];
      for (const dep of graph.dependentsMap.get(file) ?? []) {
        if (changedPaths.has(dep) || (visitedDistance.get(dep) ?? distance) < distance) continue;
        if (!visitedDistance.has(dep)) {
          visitedDistance.set(dep, distance);
          directTriggers.set(dep, /* @__PURE__ */ new Set());
          next.push(dep);
        }
        const triggers = directTriggers.get(dep);
        for (const root of roots) triggers.add(root);
      }
    }
    frontier = next;
  }
  const entries = [];
  for (const [file, distance] of visitedDistance.entries()) {
    entries.push({
      path: file,
      directDepsChanged: Array.from(directTriggers.get(file) ?? []).sort(),
      distance,
      layer: classifyLayer(file)
    });
  }
  entries.sort((a, b) => {
    if (a.distance !== b.distance) return a.distance - b.distance;
    if (a.directDepsChanged.length !== b.directDepsChanged.length) {
      return b.directDepsChanged.length - a.directDepsChanged.length;
    }
    const rankDiff = getLayerRank(a.layer) - getLayerRank(b.layer);
    if (rankDiff !== 0) return rankDiff;
    return a.path.localeCompare(b.path);
  });
  return entries;
}

// src/risks.ts
import path12 from "node:path";
function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function findReferencedSymbols(source, symbols) {
  const hits = [];
  for (const sym of symbols) {
    if (sym === "default") continue;
    const re = new RegExp(`\\b${escapeRegExp(sym)}\\b`);
    if (re.test(source)) {
      hits.push(sym);
    }
  }
  return hits;
}
function detectBreakingExports(params) {
  const { changedFiles, changedSet, graph, readHeadFile, readBaseFile } = params;
  const alerts = [];
  const removedByFile = /* @__PURE__ */ new Map();
  if (!readBaseFile) {
    return { alerts, removedByFile };
  }
  for (const cf of changedFiles) {
    if (cf.status !== "M" && cf.status !== "D" && cf.status !== "R") continue;
    const baseLookupPath = cf.oldPath ?? cf.path;
    const resolver = getResolverForFile(baseLookupPath);
    if (!resolver) continue;
    const baseContent = readBaseFile(baseLookupPath);
    if (!baseContent) continue;
    const baseExports = resolver.parse(baseContent, baseLookupPath).exports;
    if (baseExports.length === 0) continue;
    const headExports = cf.status === "D" ? [] : graph.exportsMap.get(cf.path) ?? [];
    const headSet = new Set(headExports);
    const dependents = Array.from(graph.dependentsMap.get(cf.path) ?? []).sort();
    const stalePath = cf.status === "R" && dependents.some((dep) => graph.importsMap.get(dep)?.some((edge) => edge.to === cf.path && edge.formerPath));
    const removedExports = baseExports.filter((sym) => stalePath || !headSet.has(sym));
    if (removedExports.length === 0) continue;
    removedByFile.set(cf.path, removedExports);
    const referencedByUntouched = [];
    const referencedByChanged = [];
    for (const depFile of dependents) {
      const depContent = readHeadFile(depFile);
      if (!depContent) continue;
      const edge = graph.importsMap.get(depFile)?.find((e) => e.to === cf.path);
      const candidates = edge?.formerPath ? removedExports : removedExports.filter((s) => !headSet.has(s));
      const resolverId = getResolverForFile(depFile)?.id;
      let refs;
      if (edge && (resolverId === "js-ts" || resolverId === "vue-svelte")) {
        const source = resolverId === "vue-svelte" ? extractScriptBlocks(depContent) : depContent;
        const imported = jsImportedNames(source, edge.specifier);
        refs = candidates.filter((sym) => imported.has(sym));
      } else {
        refs = findReferencedSymbols(depContent, candidates);
      }
      if (refs.length === 0) continue;
      if (changedSet.has(depFile)) {
        referencedByChanged.push({ file: depFile, symbols: refs });
      } else {
        referencedByUntouched.push({ file: depFile, symbols: refs });
      }
    }
    if (referencedByUntouched.length > 0) {
      alerts.push({
        file: cf.path,
        removedExports,
        referencedByUntouched,
        referencedByChanged
      });
    }
  }
  return { alerts, removedByFile };
}
function stemWithoutExt(filePath) {
  const base = path12.posix.basename(filePath).toLowerCase();
  return base.replace(/\.(test|spec)\.[a-z0-9]+$/i, "").replace(/\.[^.]+$/, "");
}
function collectRiskSignals(params) {
  const { steps, breakingExports } = params;
  const risks = [];
  const risksByFile = /* @__PURE__ */ new Map();
  const untestedChangedFiles = [];
  const addRisk = (signal) => {
    risks.push(signal);
    const list = risksByFile.get(signal.file) ?? [];
    list.push(signal);
    risksByFile.set(signal.file, list);
  };
  for (const alert of breakingExports) {
    const untouchedNames = alert.referencedByUntouched.map((u) => u.file);
    const symbols = Array.from(
      new Set(alert.referencedByUntouched.flatMap((u) => u.symbols))
    );
    addRisk({
      kind: "breaking-export",
      severity: "high",
      file: alert.file,
      message: `${untouchedNames.length} unchanged ${untouchedNames.length === 1 ? "file still references" : "files still reference"} ${symbols.join(", ")}`,
      details: untouchedNames
    });
  }
  const changedTestSteps = steps.filter((s) => s.layer === "test");
  const testStems = new Set(changedTestSteps.map((s) => stemWithoutExt(s.path)));
  const testImportedFiles = new Set(changedTestSteps.flatMap((s) => s.dependsOnInDiff));
  for (const step of steps) {
    if (step.generated) continue;
    const lower = step.path.toLowerCase();
    if (lower.startsWith(".github/workflows/")) {
      addRisk({
        kind: "workflow-change",
        severity: "high",
        file: step.path,
        message: "CI/CD workflow modified \u2014 verify permissions and secrets handling"
      });
    }
    if (/\.(sql|prisma)$/i.test(lower) || /(^|\/)migrations?\//i.test(lower)) {
      addRisk({
        kind: "migration-change",
        severity: "high",
        file: step.path,
        message: "Database schema or migration modified \u2014 verify backwards compatibility and locks"
      });
    }
    if (/^(package\.json|cargo\.toml|go\.mod|pyproject\.toml|composer\.json)$/i.test(
      path12.posix.basename(lower)
    )) {
      addRisk({
        kind: "dependency-change",
        severity: "medium",
        file: step.path,
        message: "Package manifest changed \u2014 audit added/updated dependencies"
      });
    }
    if (step.cycleId !== null) {
      addRisk({
        kind: "circular-dep",
        severity: "medium",
        file: step.path,
        message: `Participates in circular dependency group #${step.cycleId}`
      });
    }
    if (step.untouchedDependentsCount >= 3) {
      addRisk({
        kind: "high-blast-radius",
        severity: "medium",
        file: step.path,
        message: `${step.untouchedDependentsCount} untouched files depend directly on this module`
      });
    }
    if ((step.layer === "core" || step.layer === "service") && step.additions + step.deletions >= 15 && !testImportedFiles.has(step.path) && !testStems.has(stemWithoutExt(step.path))) {
      untestedChangedFiles.push(step.path);
      if (changedTestSteps.length === 0) {
        addRisk({
          kind: "no-test-changes",
          severity: "low",
          file: step.path,
          message: "Core/service logic changed without test updates in this diff"
        });
      }
    }
  }
  const sevRank = { high: 0, medium: 1, low: 2 };
  risks.sort((a, b) => sevRank[a.severity] - sevRank[b.severity] || a.file.localeCompare(b.file));
  return { risks, risksByFile, untestedChangedFiles };
}

// src/analyzer.ts
function buildStepReason(step, cycleFiles) {
  if (step.generated) {
    return "Generated artifact or lockfile \u2014 safe to skim last";
  }
  if (step.cycleId !== null && cycleFiles.length > 1) {
    const others = cycleFiles.filter((f) => f !== step.path).map((f) => path13.posix.basename(f)).slice(0, 3);
    return `Circular dependency group with ${others.join(", ")}`;
  }
  const parts = [];
  if (step.dependedByInDiff.length > 0 && step.dependsOnInDiff.length === 0) {
    parts.push(
      `Foundation \u2014 imported by ${step.dependedByInDiff.length} changed ${step.dependedByInDiff.length === 1 ? "file" : "files"}`
    );
  } else if (step.dependsOnInDiff.length > 0) {
    const depNames = step.dependsOnInDiff.slice(0, 2).map((p) => path13.posix.basename(p));
    const extra = step.dependsOnInDiff.length > 2 ? ` +${step.dependsOnInDiff.length - 2} more` : "";
    parts.push(`Builds on ${depNames.join(", ")}${extra}`);
  } else {
    parts.push(LAYER_METADATA[step.layer].label);
  }
  if (step.untouchedDependentsCount > 0) {
    parts.push(
      `impacts ${step.untouchedDependentsCount} untouched ${step.untouchedDependentsCount === 1 ? "file" : "files"}`
    );
  }
  if (step.removedExports.length > 0) {
    parts.push(`removed exports: ${step.removedExports.slice(0, 3).join(", ")}`);
  }
  return parts.join(" \u2022 ");
}
function getPhaseBucket(layer) {
  switch (layer) {
    case "config":
    case "types":
      return {
        id: "foundations",
        order: 0,
        title: "Foundations, Config & Contracts",
        description: "Schemas, manifests, and shared types imported by downstream modules."
      };
    case "core":
      return {
        id: "core",
        order: 1,
        title: "Core Logic & Domain",
        description: "Core modules and internal utilities in bottom-up dependency order."
      };
    case "service":
    case "ui":
      return {
        id: "integration",
        order: 2,
        title: "Services, Handlers & UI",
        description: "Application workflows, API handlers, UI components, and entrypoints."
      };
    case "test":
    case "docs":
      return {
        id: "verification",
        order: 3,
        title: "Tests & Documentation",
        description: "Automated tests verifying the changes above, plus docs."
      };
    case "generated":
      return {
        id: "generated",
        order: 4,
        title: "Generated & Lockfiles",
        description: "Auto-generated artifacts and lockfiles placed last."
      };
  }
}
function groupStepsIntoPhases(steps) {
  const phases = [];
  for (const step of steps) {
    const bucket = getPhaseBucket(step.layer);
    const current = phases[phases.length - 1];
    if (!current) {
      phases.push({
        id: bucket.id,
        title: bucket.title,
        description: bucket.description,
        steps: [step],
        _order: bucket.order
      });
      continue;
    }
    if (bucket.order <= current._order) {
      current.steps.push(step);
    } else {
      phases.push({
        id: bucket.id,
        title: bucket.title,
        description: bucket.description,
        steps: [step],
        _order: bucket.order
      });
    }
  }
  return phases.map((p, idx) => ({
    id: p.id,
    title: `${idx + 1}. ${p.title}`,
    description: p.description,
    steps: p.steps
  }));
}
function analyzeChangedFiles(params) {
  const {
    repoRoot,
    refSpec,
    changedFiles,
    allFiles,
    readFile,
    readBaseFile
  } = params;
  const loadedConfig = params.config ?? loadDifforderConfig(readFile);
  const maxBlastRadiusDepth = params.maxBlastRadiusDepth ?? loadedConfig.blastDepth ?? 2;
  const effectiveAllFiles = new Set(allFiles);
  const changedByPath = /* @__PURE__ */ new Map();
  let ignoredFilesCount = 0;
  for (const cf of changedFiles) {
    const norm = normalizePosixPath(cf.path);
    if (matchesAnyGlob(norm, loadedConfig.ignore)) {
      ignoredFilesCount++;
      continue;
    }
    const normalizedInput = { ...cf, path: norm };
    changedByPath.set(norm, normalizedInput);
    if (cf.status !== "D") {
      effectiveAllFiles.add(norm);
    } else effectiveAllFiles.delete(norm);
    if (cf.status === "R" && cf.oldPath) effectiveAllFiles.delete(cf.oldPath);
  }
  const graph = buildDependencyGraph(repoRoot, effectiveAllFiles, readFile);
  const normalizedChangedList = Array.from(changedByPath.values());
  if (readBaseFile && normalizedChangedList.some((file) => file.status === "D" || file.status === "R")) {
    const previousFiles = new Set(effectiveAllFiles);
    const oldNames = /* @__PURE__ */ new Map();
    const basePaths = /* @__PURE__ */ new Set();
    for (const change of changedFiles) {
      if (["A", "R", "C"].includes(change.status)) previousFiles.delete(change.path);
      if (change.status === "A" || change.status === "C") continue;
      const old = change.oldPath ?? change.path;
      basePaths.add(old);
      previousFiles.add(old);
      if (change.status === "D" || change.status === "R") oldNames.set(old, change.path);
    }
    const previous = buildDependencyGraph(
      repoRoot,
      previousFiles,
      (file) => basePaths.has(file) ? readBaseFile(file) : readFile(file)
    );
    for (const [old, current] of oldNames) {
      if (!changedByPath.has(current)) continue;
      for (const consumer of previous.dependentsMap.get(old) ?? []) {
        if (basePaths.has(consumer) || !effectiveAllFiles.has(consumer)) continue;
        const imports = graph.importsMap.get(consumer) ?? [];
        const lost = previous.importsMap.get(consumer)?.find((edge) => edge.to === old);
        if (!lost || imports.some((edge) => edge.specifier === lost.specifier)) continue;
        imports.push({ ...lost, to: current, formerPath: old });
        graph.importsMap.set(consumer, imports);
        const consumers = graph.dependentsMap.get(current) ?? /* @__PURE__ */ new Set();
        consumers.add(consumer);
        graph.dependentsMap.set(current, consumers);
      }
    }
  }
  const topo = computeTopologicalOrder(
    normalizedChangedList,
    graph,
    loadedConfig.prioritize
  );
  const changedSet = new Set(changedByPath.keys());
  const blastRadius = computeBlastRadius(changedSet, graph, maxBlastRadiusDepth);
  const breakingScan = detectBreakingExports({
    changedFiles: normalizedChangedList,
    changedSet,
    graph,
    readHeadFile: readFile,
    readBaseFile
  });
  const dependsOnInDiffMap = /* @__PURE__ */ new Map();
  const dependedByInDiffMap = /* @__PURE__ */ new Map();
  for (const edge of topo.internalEdges) {
    const deps = dependsOnInDiffMap.get(edge.from) ?? [];
    deps.push(edge.to);
    dependsOnInDiffMap.set(edge.from, deps);
    const rev = dependedByInDiffMap.get(edge.to) ?? [];
    rev.push(edge.from);
    dependedByInDiffMap.set(edge.to, rev);
  }
  const cycleById = /* @__PURE__ */ new Map();
  for (const c of topo.cycles) {
    cycleById.set(c.id, c.files);
  }
  const stepsWithoutRisks = topo.orderedPaths.map((filePath, idx) => {
    const input = changedByPath.get(filePath);
    const layer = classifyLayer(filePath);
    const generated = isGeneratedFile(filePath);
    const allDependents = graph.dependentsMap.get(filePath) ?? /* @__PURE__ */ new Set();
    const untouchedDependentsCount = Array.from(allDependents).filter(
      (d) => !changedSet.has(d)
    ).length;
    const cycleId = topo.fileToCycleId.get(filePath) ?? null;
    const dependsOnInDiff = (dependsOnInDiffMap.get(filePath) ?? []).sort();
    const dependedByInDiff = (dependedByInDiffMap.get(filePath) ?? []).sort();
    const removedExports = breakingScan.removedByFile.get(filePath) ?? [];
    const estimatedMinutes2 = estimateReadingMinutes(
      input.additions,
      input.deletions,
      generated,
      input.binary
    );
    const baseStep = {
      index: idx + 1,
      path: filePath,
      oldPath: input.oldPath,
      status: input.status,
      additions: input.additions,
      deletions: input.deletions,
      binary: input.binary,
      generated,
      layer,
      language: graph.languageMap.get(filePath) ?? null,
      cycleId,
      topologicalDepth: topo.depthByFile.get(filePath) ?? 0,
      dependsOnInDiff,
      dependedByInDiff,
      untouchedDependentsCount,
      exportedSymbols: (graph.exportsMap.get(filePath) ?? []).slice(0, 8),
      removedExports,
      risks: [],
      estimatedMinutes: estimatedMinutes2,
      diffText: input.diffText
    };
    return {
      ...baseStep,
      reason: buildStepReason(baseStep, cycleId ? cycleById.get(cycleId) ?? [] : [])
    };
  });
  const { risks, risksByFile, untestedChangedFiles } = collectRiskSignals({
    steps: stepsWithoutRisks,
    breakingExports: breakingScan.alerts
  });
  const steps = stepsWithoutRisks.map((step) => ({
    ...step,
    risks: risksByFile.get(step.path) ?? []
  }));
  const alphabeticalOrder = [...changedSet].sort((a, b) => a.localeCompare(b));
  const alphabeticalInversions = countDependencyInversions(
    alphabeticalOrder,
    topo.internalEdges
  );
  const remainingInversions = countDependencyInversions(
    topo.orderedPaths,
    topo.internalEdges
  );
  const totalAdditions = steps.reduce((acc, s) => acc + s.additions, 0);
  const totalDeletions = steps.reduce((acc, s) => acc + s.deletions, 0);
  const generatedFiles = steps.filter((s) => s.generated).length;
  const reviewableFiles = steps.length - generatedFiles;
  const estimatedMinutes = Math.max(
    steps.length > 0 ? 1 : 0,
    Math.round(steps.reduce((acc, s) => acc + s.estimatedMinutes, 0))
  );
  const highImpactFiles = steps.filter(
    (s) => !s.generated && (s.dependedByInDiff.length + s.untouchedDependentsCount >= 3 || s.untouchedDependentsCount >= 2 || breakingScan.alerts.some((a) => a.file === s.path))
  ).map((s) => s.path);
  return {
    repoRoot,
    refSpec,
    generatedAt: (/* @__PURE__ */ new Date()).toISOString(),
    totalFiles: steps.length,
    reviewableFiles,
    generatedFiles,
    ignoredFilesCount,
    totalAdditions,
    totalDeletions,
    estimatedMinutes,
    steps,
    phases: groupStepsIntoPhases(steps),
    edges: topo.internalEdges,
    cycles: topo.cycles,
    blastRadius,
    highImpactFiles,
    breakingExports: breakingScan.alerts,
    risks,
    untestedChangedFiles,
    alphabeticalInversions,
    remainingInversions
  };
}
function analyzeDiff(options = {}) {
  return analyzeWithConfig(options).result;
}
function analyzeWithConfig(options = {}) {
  const cwd = options.cwd ?? process.cwd();
  const repoRoot = getRepoRoot(cwd);
  const { files, refSpec } = getChangedFilesFromGit(repoRoot, options);
  const snapshot = getAnalysisSnapshot(repoRoot, options, files);
  const config = options.config ?? loadDifforderConfig(snapshot.readFile);
  const result = analyzeChangedFiles({
    repoRoot,
    refSpec,
    changedFiles: files,
    ...snapshot,
    maxBlastRadiusDepth: options.maxBlastRadiusDepth,
    config
  });
  return { result, config };
}

// src/formatters/markdown.ts
import { createHash } from "node:crypto";
import path14 from "node:path";
var STICKY_COMMENT_MARKER = "<!-- difforder:sticky -->";
function getGitHubDiffAnchor(filePath) {
  const digest = createHash("sha256").update(filePath, "utf8").digest("hex");
  return `diff-${digest}`;
}
function singleLine(value) {
  return value.replace(/[\x00-\x1f\x7f]/g, (char) => "\\x" + char.charCodeAt(0).toString(16).padStart(2, "0"));
}
function code(value) {
  const clean2 = singleLine(value).replace(/\|/g, "\\|");
  if (!clean2.includes("`")) return "`" + clean2 + "`";
  const longest = clean2.match(/`+/g).reduce((max, run) => Math.max(max, run.length), 0);
  const fence = "`".repeat(longest + 1);
  return fence + " " + clean2 + " " + fence;
}
function prose(value) {
  return singleLine(value).replace(/([\\`*_<>\[\]|])/g, "\\$1");
}
function escapeMermaidLabel(text) {
  return singleLine(text).replace(/"/g, "'").replace(/[<>`]/g, "");
}
function buildMermaidDiagram(result, maxNodes) {
  const reviewableSteps = result.steps.filter((s) => !s.generated);
  if (reviewableSteps.length === 0) return null;
  const shownSteps = reviewableSteps.slice(0, maxNodes);
  const shownSet = new Set(shownSteps.map((s) => s.path));
  const idMap = /* @__PURE__ */ new Map();
  shownSteps.forEach((s, i) => idMap.set(s.path, `N${i + 1}`));
  const lines = [];
  lines.push("```mermaid");
  lines.push("flowchart LR");
  lines.push("  classDef config fill:#f3e8ff,stroke:#9333ea,color:#3b0764;");
  lines.push("  classDef types fill:#dbeafe,stroke:#2563eb,color:#1e3a8a;");
  lines.push("  classDef core fill:#cffafe,stroke:#0891b2,color:#164e63;");
  lines.push("  classDef service fill:#d1fae5,stroke:#059669,color:#064e3b;");
  lines.push("  classDef ui fill:#fef3c7,stroke:#d97706,color:#78350f;");
  lines.push("  classDef test fill:#fce7f3,stroke:#db2777,color:#831843;");
  lines.push("  classDef docs fill:#f1f5f9,stroke:#64748b,color:#334155;");
  lines.push("  classDef blast fill:#fff7ed,stroke:#ea580c,stroke-dasharray: 4 3,color:#7c2d12;");
  for (const step of shownSteps) {
    const id = idMap.get(step.path);
    const label = escapeMermaidLabel(`${step.index}. ${path14.posix.basename(step.path)}`);
    lines.push(`  ${id}["${label}"]:::${step.layer}`);
  }
  let edgeCount = 0;
  for (const edge of result.edges) {
    if (!shownSet.has(edge.from) || !shownSet.has(edge.to)) continue;
    const depId = idMap.get(edge.to);
    const consumerId = idMap.get(edge.from);
    const arrow = edge.isTypeOnly ? "-.->" : "-->";
    lines.push(`  ${depId} ${arrow} ${consumerId}`);
    edgeCount++;
  }
  const directBlast = result.blastRadius.filter((b) => b.distance === 1).slice(0, 5);
  directBlast.forEach((entry, idx) => {
    const bId = `B${idx + 1}`;
    const label = escapeMermaidLabel(`untouched: ${path14.posix.basename(entry.path)}`);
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
  lines.push("```");
  return lines.join("\n");
}
function formatFileLink(filePath, prUrl) {
  if (!prUrl || !/^https?:\/\/[^\s()<>]+$/i.test(prUrl)) return code(filePath);
  const cleanUrl = prUrl.replace(/\/+$/, "");
  const anchor = getGitHubDiffAnchor(filePath);
  return `[${code(filePath)}](${cleanUrl}/files#${anchor})`;
}
function formatMarkdown(result, options = {}) {
  const {
    prUrl,
    includeMermaid = true,
    maxMermaidNodes = 25,
    maxBlastRadius = 15,
    includeStickyMarker = true
  } = options;
  const lines = [];
  if (includeStickyMarker) {
    lines.push(STICKY_COMMENT_MARKER);
  }
  lines.push("## Guided Review Order (`difforder`)");
  lines.push("");
  if (result.totalFiles === 0) {
    lines.push("_No changed files detected in this diff._");
    return lines.join("\n");
  }
  const inversionText = result.alphabeticalInversions > 0 ? `**${result.alphabeticalInversions} \u2192 ${result.remainingInversions}** backwards reads eliminated` : "**0** dependency inversions";
  lines.push(
    `| Files | Diff Size | Est. Review | Alphabetical Inversions | Blast Radius |`
  );
  lines.push(`| :---: | :---: | :---: | :---: | :---: |`);
  lines.push(
    `| **${result.totalFiles}** (${result.reviewableFiles} core) | \`+${result.totalAdditions}\` / \`-${result.totalDeletions}\` | **~${result.estimatedMinutes} min** | ${inversionText} | **${result.blastRadius.length}** untouched |`
  );
  lines.push("");
  if (result.breakingExports.length > 0) {
    lines.push("> [!WARNING]");
    lines.push(
      `> **Potential Breaking Export Removal:** ${result.breakingExports.length} changed ${result.breakingExports.length === 1 ? "file removed an export" : "files removed exports"} still referenced by untouched files:`
    );
    for (const alert of result.breakingExports) {
      const syms = alert.removedExports.map(code).join(", ");
      const targets = alert.referencedByUntouched.map((u) => code(u.file)).join(", ");
      lines.push(`> - ${code(alert.file)} removed ${syms} \u2192 still referenced in ${targets}`);
    }
    lines.push("");
  }
  if (result.cycles.length > 0) {
    lines.push(
      `> **Note:** Detected **${result.cycles.length}** circular dependency ${result.cycles.length === 1 ? "group" : "groups"}. Files in a cycle are grouped consecutively so they can be reviewed together.`
    );
    lines.push("");
  }
  if (includeMermaid) {
    const diagram = buildMermaidDiagram(result, maxMermaidNodes);
    if (diagram) {
      lines.push("<details>");
      lines.push("<summary><strong>Dependency & Reading Flow Graph</strong> (read left \u2192 right)</summary>");
      lines.push("");
      lines.push(diagram);
      lines.push("");
      lines.push("</details>");
      lines.push("");
    }
  }
  const highImpactSet = new Set(result.highImpactFiles);
  for (const phase of result.phases) {
    lines.push(`### ${phase.title}`);
    lines.push(`_${phase.description}_`);
    lines.push("");
    for (const step of phase.steps) {
      const link = formatFileLink(step.path, prUrl);
      const stats = step.binary ? "`binary`" : `\`+${step.additions} -${step.deletions}\``;
      const layer = `\`${LAYER_METADATA[step.layer].id}\``;
      const badges = [];
      if (highImpactSet.has(step.path)) badges.push("`high-impact`");
      if (step.cycleId !== null) badges.push(`\`cycle #${step.cycleId}\``);
      const badgeStr = badges.length > 0 ? ` ${badges.join(" ")}` : "";
      lines.push(
        `- [ ] **${step.index}.** ${link} ${layer} ${stats}${badgeStr} \u2014 ${prose(step.reason)}`
      );
    }
    lines.push("");
  }
  if (result.blastRadius.length > 0) {
    lines.push("<details>");
    lines.push(
      `<summary><strong>Blast Radius: ${result.blastRadius.length} untouched ${result.blastRadius.length === 1 ? "file depends" : "files depend"} on these changes</strong></summary>`
    );
    lines.push("");
    lines.push("| Untouched File | Distance | Depends On Changed |");
    lines.push("| :--- | :---: | :--- |");
    for (const entry of result.blastRadius.slice(0, maxBlastRadius)) {
      const dist = entry.distance === 1 ? "Direct (1-hop)" : `${entry.distance}-hop`;
      const deps = entry.directDepsChanged.map(code).join(", ");
      lines.push(`| ${code(entry.path)} | ${dist} | ${deps} |`);
    }
    if (result.blastRadius.length > maxBlastRadius) {
      lines.push(
        `| _\u2026 and ${result.blastRadius.length - maxBlastRadius} more_ | | |`
      );
    }
    lines.push("");
    lines.push("</details>");
    lines.push("");
  }
  const notableRisks = result.risks.filter(
    (r) => r.kind !== "breaking-export" && r.kind !== "circular-dep"
  );
  if (notableRisks.length > 0) {
    lines.push("<details>");
    lines.push(
      `<summary><strong>Review Risk Signals (${notableRisks.length})</strong></summary>`
    );
    lines.push("");
    for (const risk of notableRisks.slice(0, 12)) {
      lines.push(`- **${risk.severity.toUpperCase()}** ${code(risk.file)} \u2014 ${prose(risk.message)}`);
    }
    lines.push("");
    lines.push("</details>");
    lines.push("");
  }
  lines.push("---");
  lines.push(
    '<sub>Generated by <a href="https://github.com/KaioFerreira1/difforder">difforder</a>.</sub>'
  );
  return lines.join("\n");
}

// src/action.ts
function getInput(name, fallback = "") {
  const envKey = `INPUT_${name.replace(/ /g, "_").toUpperCase()}`;
  const envKeyHyphen = `INPUT_${name.replace(/-/g, "_").toUpperCase()}`;
  const raw = process.env[envKey] ?? process.env[envKeyHyphen];
  return (raw ?? fallback).trim();
}
function getBoolInput(name, fallback) {
  const val = getInput(name);
  if (!val) return fallback;
  return val.toLowerCase() === "true" || val === "1";
}
function writeOutput(name, value) {
  const outPath = process.env.GITHUB_OUTPUT;
  if (!outPath) return;
  appendFileSync(outPath, `${name}=${String(value)}
`, "utf8");
}
function writeStepSummary(markdown) {
  const summaryPath = process.env.GITHUB_STEP_SUMMARY;
  if (!summaryPath) return;
  appendFileSync(summaryPath, `${markdown}

`, "utf8");
}
function loadEventPayload() {
  const eventPath = process.env.GITHUB_EVENT_PATH;
  if (!eventPath || !existsSync(eventPath)) {
    return {};
  }
  try {
    return JSON.parse(readFileSync2(eventPath, "utf8"));
  } catch {
    return {};
  }
}
async function upsertPrComment(params) {
  const { apiUrl, repo, prNumber, token, body, sticky } = params;
  const headers = {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${token}`,
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "difforder-github-action"
  };
  let existingCommentId = null;
  if (sticky) {
    const listUrl = `${apiUrl}/repos/${repo}/issues/${prNumber}/comments?per_page=100`;
    const listRes = await fetch(listUrl, { headers });
    if (listRes.ok) {
      const comments = await listRes.json();
      const match = comments.find((c) => c.body?.includes(STICKY_COMMENT_MARKER));
      if (match) {
        existingCommentId = match.id;
      }
    }
  }
  const targetUrl = existingCommentId ? `${apiUrl}/repos/${repo}/issues/comments/${existingCommentId}` : `${apiUrl}/repos/${repo}/issues/${prNumber}/comments`;
  const method = existingCommentId ? "PATCH" : "POST";
  const res = await fetch(targetUrl, {
    method,
    headers: {
      ...headers,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ body })
  });
  if (!res.ok) {
    const text = await res.text();
    if (res.status === 403) {
      throw new Error(
        `GitHub API returned 403 Forbidden while posting PR comment. Ensure your workflow grants:
  permissions:
    pull-requests: write
Details: ${text}`
      );
    }
    throw new Error(`GitHub API ${method} ${targetUrl} failed (${res.status}): ${text}`);
  }
  console.log(
    existingCommentId ? `difforder: updated sticky review-order comment #${existingCommentId} on PR #${prNumber}` : `difforder: posted guided review-order comment on PR #${prNumber}`
  );
}
async function main() {
  const token = getInput("github-token") || process.env.GITHUB_TOKEN || "";
  const baseRefOverride = getInput("base-ref");
  const includeMermaid = getBoolInput("include-mermaid", true);
  const maxBlastRadius = Number.parseInt(getInput("max-blast-radius", "15"), 10) || 15;
  const depth = Number.parseInt(getInput("blast-depth", "2"), 10);
  const blastDepth = Number.isFinite(depth) ? Math.max(0, Math.min(5, depth)) : 2;
  const failOnCycles = getBoolInput("fail-on-cycles", false);
  const failOnBreaking = getBoolInput("fail-on-breaking", false);
  const commentMode = (getInput("comment-mode", "sticky") || "sticky").toLowerCase();
  const event = loadEventPayload();
  const pr = event.pull_request;
  const repo = process.env.GITHUB_REPOSITORY || event.repository?.full_name || "";
  const apiUrl = (process.env.GITHUB_API_URL || "https://api.github.com").replace(/\/+$/, "");
  let refSpec = baseRefOverride;
  if (!refSpec && pr?.base?.sha && pr?.head?.sha) {
    refSpec = `${pr.base.sha}...${pr.head.sha}`;
  } else if (!refSpec && process.env.GITHUB_BASE_REF) {
    refSpec = `origin/${process.env.GITHUB_BASE_REF}...HEAD`;
  } else if (!refSpec) {
    refSpec = "HEAD~1...HEAD";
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
  writeOutput("files", result.totalFiles);
  writeOutput("inversions_fixed", Math.max(0, result.alphabeticalInversions - result.remainingInversions));
  writeOutput("cycles", result.cycles.length);
  writeOutput("blast_radius", result.blastRadius.length);
  writeOutput("breaking_exports", result.breakingExports.length);
  writeOutput("risk_signals", result.risks.length);
  writeOutput("estimated_minutes", result.estimatedMinutes);
  console.log(
    `difforder: ordered ${result.totalFiles} files (${result.alphabeticalInversions} -> ${result.remainingInversions} inversions, ${result.blastRadius.length} untouched blast-radius files, ${result.breakingExports.length} breaking exports)`
  );
  if (commentMode !== "summary-only" && pr?.number && repo) {
    if (!token) {
      console.warn("difforder: skipping PR comment (no github-token provided).");
    } else {
      await upsertPrComment({
        apiUrl,
        repo,
        prNumber: pr.number,
        token,
        body: markdown,
        sticky: commentMode !== "new"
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
  console.error(`difforder action error: ${err.message}`);
  process.exitCode = 1;
});
