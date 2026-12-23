import { describe, expect, it } from 'vitest';
import { csharpResolver, extractCSharpNamespace } from '../src/resolvers/csharp.js';
import { goResolver } from '../src/resolvers/go.js';
import { jsTsResolver, parseJsTsSource } from '../src/resolvers/js-ts.js';
import { pythonResolver } from '../src/resolvers/python.js';
import { rustResolver } from '../src/resolvers/rust.js';
import type { ResolverContext } from '../src/types.js';

function makeContext(
  files: Record<string, string>,
  extra: Partial<ResolverContext> = {}
): ResolverContext {
  return {
    repoRoot: '/repo',
    allFiles: new Set(Object.keys(files)),
    readFile: (p) => files[p] ?? null,
    ...extra
  };
}

describe('js-ts resolver', () => {
  it('parses static, type-only, side-effect, re-export, dynamic, and require imports while ignoring comments and strings', () => {
    const src = `
      // import fake from './from-line-comment'
      /*
        import fake2 from './from-block-comment'
        const x = require('./also-comment')
      */
      const doc = "import fake3 from './inside-string'";
      const tpl = \`import fake4 from './inside-template'\`;
      const escQuotes = (s: string) => s.replace(/"/g, "'").replace(/'/g, '"');

      import './polyfills.js';
      import type { User, Session } from './types.js';
      import { verifyToken } from './auth';
      export * from './models';
      export { formatPrice as fmt } from './pricing';
      const legacy = require('./legacy-util');
      async function load() {
        return import('./lazy-module');
      }

      export interface CheckoutPayload { total: number }
      export type Currency = 'USD' | 'BRL';
      export async function processCheckout() {}
      export class PaymentGateway {}
      export const MAX_RETRIES = 3;
    `;

    const parsed = parseJsTsSource(src);
    const specifiers = parsed.imports.map((i) => i.specifier);

    expect(specifiers).toEqual([
      './polyfills.js',
      './types.js',
      './auth',
      './models',
      './pricing',
      './legacy-util',
      './lazy-module'
    ]);

    expect(parsed.imports.find((i) => i.specifier === './types.js')?.isTypeOnly).toBe(true);
    expect(parsed.imports.find((i) => i.specifier === './auth')?.isTypeOnly).toBe(false);

    expect(parsed.exports).toEqual([
      'fmt',
      'CheckoutPayload',
      'Currency',
      'processCheckout',
      'PaymentGateway',
      'MAX_RETRIES'
    ]);
  });

  it('resolves NodeNext .js->.ts imports, directory index files, tsconfig path aliases, and workspace packages', () => {
    const files = {
      'src/app.ts': '',
      'src/types.ts': '',
      'src/utils/index.ts': '',
      'src/components/Button.tsx': '',
      'packages/shared/src/index.ts': ''
    };
    const ctx = makeContext(files, {
      tsconfigPaths: {
        baseUrl: '.',
        paths: [{ pattern: '@/*', targets: ['src/*'] }]
      },
      workspacePackages: new Map([['@acme/shared', 'packages/shared/src/index.ts']])
    });

    expect(jsTsResolver.resolve('./types.js', 'src/app.ts', ctx)).toEqual(['src/types.ts']);
    expect(jsTsResolver.resolve('./utils', 'src/app.ts', ctx)).toEqual(['src/utils/index.ts']);
    expect(jsTsResolver.resolve('@/components/Button', 'src/app.ts', ctx)).toEqual([
      'src/components/Button.tsx'
    ]);
    expect(jsTsResolver.resolve('@acme/shared', 'src/app.ts', ctx)).toEqual([
      'packages/shared/src/index.ts'
    ]);
  });
});

describe('python resolver', () => {
  it('parses relative and absolute imports, ignores docstrings/comments, and extracts public symbols', () => {
    const src = `
"""
import fake_from_docstring
from fake import nope
"""
# import fake_comment
import app.config as cfg
from . import helpers
from ..models.user import User

def _private_helper():
    pass

async def create_order():
    pass

class OrderService:
    pass
`;
    const parsed = pythonResolver.parse(src, 'app/services/orders.py');
    expect(parsed.imports.map((i) => i.specifier)).toContain('app.config');
    expect(parsed.imports.map((i) => i.specifier)).toContain('.helpers');
    expect(parsed.imports.map((i) => i.specifier)).toContain('..models.user');
    expect(parsed.exports).toEqual(['create_order', 'OrderService']);

    const ctx = makeContext({
      'app/config.py': '',
      'app/services/helpers.py': '',
      'app/models/user.py': '',
      'app/services/orders.py': src
    });

    expect(pythonResolver.resolve('app.config', 'app/services/orders.py', ctx)).toEqual([
      'app/config.py'
    ]);
    expect(pythonResolver.resolve('.helpers', 'app/services/orders.py', ctx)).toEqual([
      'app/services/helpers.py'
    ]);
    expect(pythonResolver.resolve('..models.user', 'app/services/orders.py', ctx)).toEqual([
      'app/models/user.py'
    ]);
  });
});

describe('go resolver', () => {
  it('resolves internal packages using go.mod module path and extracts exported symbols', () => {
    const src = `
package api

import (
  "fmt"
  "github.com/acme/billing/internal/ledger"
)

func HandleCharge() {}
func internalOnly() {}
type Invoice struct{}
`;
    const parsed = goResolver.parse(src, 'cmd/api/handler.go');
    expect(parsed.imports.map((i) => i.specifier)).toEqual([
      'fmt',
      'github.com/acme/billing/internal/ledger'
    ]);
    expect(parsed.exports).toEqual(['HandleCharge', 'Invoice']);

    const ctx = makeContext(
      {
        'internal/ledger/ledger.go': '',
        'internal/ledger/ledger_test.go': '',
        'cmd/api/handler.go': src
      },
      { goModulePath: 'github.com/acme/billing' }
    );

    expect(
      goResolver.resolve('github.com/acme/billing/internal/ledger', 'cmd/api/handler.go', ctx)
    ).toEqual(['internal/ledger/ledger.go']);
  });
});

describe('rust resolver', () => {
  it('resolves mod declarations and crate/super imports', () => {
    const src = `
mod parser;
use crate::graph::TopoGraph;
use super::config;

pub struct Engine;
pub fn run_engine() {}
fn private_fn() {}
`;
    const parsed = rustResolver.parse(src, 'src/core/engine.rs');
    expect(parsed.exports).toEqual(['Engine', 'run_engine']);

    const ctx = makeContext({
      'src/core/parser.rs': '',
      'src/graph/mod.rs': '',
      'src/config.rs': '',
      'src/core/engine.rs': src
    });

    expect(rustResolver.resolve('mod:parser', 'src/core/engine.rs', ctx)).toEqual([
      'src/core/parser.rs'
    ]);
    expect(rustResolver.resolve('crate::graph::TopoGraph', 'src/core/engine.rs', ctx)).toEqual([
      'src/graph/mod.rs'
    ]);
    expect(rustResolver.resolve('super::config', 'src/core/engine.rs', ctx)).toEqual([
      'src/config.rs'
    ]);
  });
});

describe('csharp resolver', () => {
  it('resolves using statements against repo namespace map', () => {
    const modelSrc = `
namespace Acme.Domain;
public record Order(int Id);
`;
    const serviceSrc = `
using System;
using Acme.Domain;
namespace Acme.Services;
public class OrderProcessor {}
`;
    expect(extractCSharpNamespace(modelSrc)).toBe('Acme.Domain');
    const parsed = csharpResolver.parse(serviceSrc, 'Services/OrderProcessor.cs');
    expect(parsed.exports).toEqual(['OrderProcessor']);

    const ctx = makeContext(
      {
        'Domain/Order.cs': modelSrc,
        'Services/OrderProcessor.cs': serviceSrc
      },
      {
        csharpNamespaceMap: new Map([['Acme.Domain', ['Domain/Order.cs']]])
      }
    );

    expect(csharpResolver.resolve('Acme.Domain', 'Services/OrderProcessor.cs', ctx)).toEqual([
      'Domain/Order.cs'
    ]);
  });
});
