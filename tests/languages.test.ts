import { describe, expect, it } from 'vitest';
import { analyzeChangedFiles } from '../src/analyzer.js';
import { luaResolver } from '../src/resolvers/lua.js';

function analyze(files: Record<string, string>) {
  return analyzeChangedFiles({
    repoRoot: '/repo', refSpec: 'test', readFile: (file) => files[file] ?? null,
    allFiles: new Set(Object.keys(files)),
    changedFiles: Object.keys(files).map((path) => ({ path, status: 'M', additions: 1, deletions: 1, binary: false }))
  });
}

describe('local module resolution', () => {
  it.each([
    ['c', 'src/a.c', '#include "lib.h"', 'include/lib.h', 'struct Node {};'],
    ['cpp', 'src/a.cpp', '#include "../include/n.hpp"', 'include/n.hpp', 'class Node {};'],
    ['cpp', 'app.cc', 'import app.nodes;', 'tree.cppm', 'export module app.nodes;'],
    ['swift', 'Tests/AppTests/Test.swift', '@testable import Calc', 'Sources/Calc/Data.swift', 'public struct Data {}'],
    ['elixir', 'app.exs', 'alias My.App.{Money, Sales}', 'lib/orders.ex', 'defmodule My.App.Money do\nend'],
    ['dart', 'app.dart', 'export "lib/money.dart";', 'lib/money.dart', 'class Money {}'],
    ['lua', 'app.lua', 'local m = require "lib.money"', 'lib/money/init.lua', 'return {}'],
    ['luau', 'app.luau', 'local m = require("./lib/money")', 'lib/money.luau', 'return {}']
  ])('%s orders %s after its dependency', (language, file, source, dep, body) => {
    const result = analyze({ [file]: source, [dep]: body });
    expect(result.steps.map((s) => s.path)).toEqual([dep, file]);
    expect(result.steps[1]?.language).toBe(language);
    expect(result.edges).toHaveLength(1);
  });

  it('maps declared Dart packages without mistaking part of for a dependency', () => {
    const result = analyze({
      'packages/data/pubspec.yaml': 'name: models',
      'packages/data/lib/order.dart': 'part of "parent.dart";',
      'packages/data/lib/parent.dart': 'part "order.dart";',
      'app.dart': 'import "package:models/parent.dart";\nimport "dart:math";'
    });
    expect(result.edges.map((e) => e.to).sort()).toEqual(['packages/data/lib/order.dart', 'packages/data/lib/parent.dart']);
  });

  it('ignores commented directives and documentation', () => {
    expect(analyze({
      'a.cpp': '/*\n#include "unused.h"\n*/', 'unused.h': '',
      'a.ex': '@doc """\nrequire Dummy\n"""', 'dummy.ex': 'defmodule Dummy do\nend',
      'main.dart': '// import "other.dart";', 'other.dart': ''
    }).edges).toEqual([]);
  });

  it('resolves parent chains, init modules, child lookups and aliases', () => {
    const result = analyze({
      'src/start.client.luau': 'local folder = script.Parent:WaitForChild("Core")\nlocal mod = require(folder["Math"])\nrequire(script.Parent.Core)',
      'src/Core/Math.lua': 'return {}',
      'src/Core/init.luau': 'return require(script:FindFirstChild("Math"))',
      'src/Other.lua': 'require(script.Parent.Core.Math)'
    });
    expect(result.edges).toHaveLength(4);
    expect(result.steps[0]?.path).toBe('src/Core/Math.lua');
    expect(result.steps.find((s) => s.path === 'src/start.client.luau')?.dependsOnInDiff)
      .toEqual(['src/Core/Math.lua', 'src/Core/init.luau']);
  });

  it('resolves declared tree paths, nested .luaurc aliases and service lookups', () => {
    const result = analyze({
      'default.project.json': JSON.stringify({ tree: { ReplicatedStorage: { Shared: { $path: 'lib' } } } }),
      'src/.luaurc': JSON.stringify({ aliases: { data: '../lib' } }),
      'lib/Types.luau': 'export type Item = { id: number }',
      'src/main.luau': 'local rs = game:GetService("ReplicatedStorage")\nlocal Types = require(rs.Shared.Types)',
      'src/user/code.luau': 'require("@data/Types")'
    });
    expect(result.edges.map((e) => e.to)).toEqual(['lib/Types.luau', 'lib/Types.luau']);
  });

  it('does not execute dynamic arguments or turn strings and comments into imports', () => {
    const result = luaResolver.parse([
      '-- require("bad")', '--[=[ require("bad") ]=]', 'local a = [==[require("bad")]==]',
      'local b = "require(123)"', 'require("prefix" .. variable)', 'require(123)',
      'require(script.Parent[dynamic])', 'require("./ok")',
      'local M = {}', 'function M.run() end', 'return M'
    ].join('\n'), 'source.lua');
    expect(result.imports).toEqual([{ specifier: './ok' }]);
    expect(result.exports).toEqual(['run']);
  });
});
