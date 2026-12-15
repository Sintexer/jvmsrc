import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, test } from 'bun:test';

const cwd = fileURLToPath(new URL('..', import.meta.url));

beforeAll(() => {
  // Exercise the published bundles even on a clean checkout or after source edits.
  const build = Bun.spawnSync([process.execPath, 'run', 'build'], { cwd });
  expect(build.exitCode, build.stderr.toString()).toBe(0);
});

describe('MCP stdio entry points', () => {
  // Inlining mcp.js into cli.js makes its direct-execution check start a second transport.
  for (const args of [['dist/cli.js', 'mcp'], ['dist/mcp.js']]) {
    test(`node ${args.join(' ')} replies exactly once per request`, () => {
      const messages = [
        {
          id: 42,
          method: 'initialize',
          params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } },
        },
        { method: 'notifications/initialized' },
        { id: 43, method: 'tools/list' },
        { id: 46, method: 'ping' },
      ];
      // Read through EOF so a second transport cannot hide a late duplicate.
      const input = messages.map((msg) => JSON.stringify({ jsonrpc: '2.0', ...msg })).join('\n');
      const child = Bun.spawnSync(['node', ...args], {
        cwd,
        stdin: Buffer.from(input + '\n'),
        timeout: 10_000,
      });
      expect(child.exitCode, child.stderr.toString()).toBe(0);
      const replies = child.stdout.toString().trim().split('\n').map((line) => JSON.parse(line));
      replies.sort((a, b) => a.id - b.id);
      expect(replies.map((reply) => reply.id)).toEqual([42, 43, 46]);
      expect(replies[0].result.capabilities.tools).toBeDefined();
      expect(replies[1].result.tools.length).toBeGreaterThan(0);
      expect(replies[2].result).toEqual({});
    });
  }
});

/**
 * Regression: bundling zod into dist/mcp.js breaks MCP SDK schema conversion (duplicate zod copies).
 */
describe('dist/mcp.js bundle', () => {
  test('does not inline zod (packages external)', () => {
    const path = new URL('../dist/mcp.js', import.meta.url);
    const code = readFileSync(path, 'utf8');
    expect(code.length).toBeLessThan(550_000);
    expect(code).not.toContain('this["~standard"] =');
  });
});
