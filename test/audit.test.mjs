import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const bin = fileURLToPath(new URL('../bin/dbx.mjs', import.meta.url));
const run = (...args) => spawnSync(process.execPath, [bin, ...args], { encoding: 'utf8', timeout: 30_000 });
const repo = async () => mkdtemp(path.join(tmpdir(), 'dbx-audit-test-'));

async function write(root, relative, content) {
  const file = path.join(root, relative);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, content);
}

test('audit reports no issues for a small, public-ready repository', async () => {
  const root = await repo();
  await write(root, 'package.json', '{ "name": "clean" }\n');
  await write(root, 'src/index.ts', 'export {};\n');
  await write(root, 'docs/README.md', '# Documentation\n\nSee [the guide](guide.md).\n');
  await write(root, 'docs/guide.md', '# Guide\n');
  const result = run('audit', '--cwd', root, '--json');
  assert.equal(result.status, 0, result.stderr || result.stdout);
  const report = JSON.parse(result.stdout);
  assert.equal(report.ok, true);
  assert.equal(report.summary.total, 0, JSON.stringify(report.findings, null, 2));
});

test('audit surfaces leaked chat context, broken links, stray assets, and temporary files', async () => {
  const root = await repo();
  await write(root, 'package.json', '{ "name": "dirty" }\n');
  await write(root, 'README.md', '[简体中文](README.md) | [English](README.en.md)\n');
  await write(root, 'README.ja.md', '# 日本語\n');
  await write(root, 'notes.md', '# Local notes\n');
  await write(root, 'debug.log', 'noise\n');
  await write(root, 'docs/README.md', '# Documents\n');
  await write(root, 'docs/agent-notes.md', '上一轮你说先看参考案例 A，如图 3。TODO\n');
  await write(root, 'docs/broken.md', '[missing](missing.md)\n');
  await write(root, 'docs/assets/unused.png', Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  const result = run('audit', '--cwd', root, '--json');
  assert.equal(result.status, 1);
  const report = JSON.parse(result.stdout);
  const ids = new Set(report.findings.map((finding) => finding.id));
  for (const id of [
    'root-unexpected-file',
    'hygiene-temporary-artifact',
    'docs-session-language',
    'docs-second-person',
    'docs-chat-figure',
    'docs-broken-link',
    'docs-orphan-asset',
    'readme-language-link-missing',
    'readme-language-link-broken',
  ]) {
    assert.ok(ids.has(id), `missing ${id}; got ${[...ids].join(', ')}`);
  }
  assert.ok(report.summary.errors >= 2);
  assert.ok(report.summary.warnings >= 4);
});

test('strict mode fails on warnings while the default audit is advisory', async () => {
  const root = await repo();
  await write(root, 'README.md', '# Public project\n');
  await write(root, 'notes.md', '# Local notes\n');
  const normal = run('audit', '--cwd', root, '--json');
  assert.equal(normal.status, 0, normal.stderr || normal.stdout);
  assert.equal(JSON.parse(normal.stdout).ok, true);
  const strict = run('audit', '--cwd', root, '--strict', '--json');
  assert.equal(strict.status, 1);
  const report = JSON.parse(strict.stdout);
  assert.equal(report.ok, false);
  assert.equal(report.strict, true);
  assert.ok(report.summary.warnings > 0);
});

test('audit --help documents the read-only command', () => {
  const help = run('--help');
  assert.equal(help.status, 0);
  assert.match(help.stdout, /dbx audit/);
  assert.match(help.stdout, /--strict/);
});
