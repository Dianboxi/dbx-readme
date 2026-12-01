import { lstat, readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { missing } from './files.js';

/**
 * Repository audit is deliberately read-only. It looks for the kinds of
 * material that make a public repository harder to read: working notes that
 * leaked out of a chat, one-off reference images, local paths, broken links,
 * forgotten build artefacts, and root-level files with no public purpose.
 *
 * A finding is evidence, not an instruction to delete anything. The companion
 * skill turns findings into a reviewed plan before any file is moved.
 */

export type AuditSeverity = 'error' | 'warning' | 'info';
export type AuditCategory = 'root' | 'docs' | 'assets' | 'hygiene' | 'readme';

export interface AuditFinding {
  readonly id: string;
  readonly severity: AuditSeverity;
  readonly category: AuditCategory;
  readonly path: string;
  readonly line?: number;
  readonly message: string;
  readonly suggestion: string;
}

export interface AuditSummary {
  readonly errors: number;
  readonly warnings: number;
  readonly info: number;
  readonly total: number;
}

export interface AuditReport {
  readonly root: string;
  readonly strict: boolean;
  readonly ok: boolean;
  readonly summary: AuditSummary;
  readonly findings: readonly AuditFinding[];
}

export interface AuditOptions {
  readonly strict?: boolean;
}

const SEVERITY_ORDER: Record<AuditSeverity, number> = { error: 0, warning: 1, info: 2 };

const SKIP_DIRECTORIES = new Set([
  '.git', 'node_modules', 'dist', 'build', 'out', 'coverage', '.next', '.nuxt', '.cache', '.turbo', '.vercel', 'vendor',
  '.verification', '_extract', 'dsh-image-gen',
]);

const ROOT_DIRECTORIES = new Set([
  '.changeset', '.devcontainer', '.github', '.husky', '.vscode', 'app', 'apps', 'assets', 'benchmarks', 'bin', 'config',
  'configs', 'deploy', 'docs', 'doc', 'evals', 'example', 'examples', 'infra', 'lib', 'media', 'migrations', 'packages',
  'plugins', 'prisma', 'public', 'resources', 'scripts', 'site', 'skills', 'spec', 'specs', 'src', 'static', 'templates',
  'test', 'tests', 'tools', 'website', '__tests__',
  // Common generated or tool-managed directories are not public content decisions.
  '.git', '.next', '.nuxt', '.cache', '.turbo', '.vercel', 'build', 'coverage', 'dist', 'node_modules', 'out', 'vendor',
]);

const ROOT_FILE_PATTERNS: readonly RegExp[] = [
  /^readme(?:\.[^/]+)?\.md$/iu,
  /^(?:license|licence|copying)(?:\.[^/]*)?$/iu,
  /^(?:changelog|changes|contributing|code[_-]of[_-]conduct|security|support|authors|contributors|notice|third[_-]party[_-]notices)(?:\.[^/]*)?$/iu,
  /^(?:package|composer)\.json$/iu,
  /^(?:package-lock\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb?)$/iu,
  /^(?:tsconfig(?:\.[^/]+)?\.json|jsconfig\.json)$/iu,
  /^(?:vite|vitest|jest|rollup|webpack|babel|eslint|prettier|next|nuxt|astro|tailwind|postcss|docusaurus)\.config\.[cm]?[jt]s$/iu,
  /^(?:eslint|prettier)\.config\.[cm]?[jt]s$/iu,
  /^(?:Makefile|Dockerfile(?:\.[^/]+)?|docker-compose(?:\.[^/]+)?\.ya?ml|compose\.ya?ml)$/iu,
  /^(?:pyproject\.toml|setup\.py|setup\.cfg|tox\.ini|pytest\.ini|ruff\.toml|requirements(?:[-_.][^/]+)?\.txt|Pipfile|poetry\.lock)$/iu,
  /^(?:Cargo\.toml|Cargo\.lock|go\.mod|go\.sum|pom\.xml|build\.gradle(?:\.kts)?|settings\.gradle(?:\.kts)?|gradlew(?:\.bat)?|mvnw(?:\.cmd)?)$/iu,
  /^(?:Gemfile|Gemfile\.lock|Rakefile|composer\.json|composer\.lock)$/iu,
  /^(?:mkdocs\.ya?ml|_config\.ya?ml|hugo\.toml|hugo\.yaml)$/iu,
  /^(?:justfile|taskfile\.ya?ml)$/iu,
  /^(?:vercel\.json|netlify\.toml|renovate\.json5?|banner\.config\.json|presentation\.config\.json)$/iu,
  /^(?:\.editorconfig|\.gitattributes|\.gitignore|\.npmignore|\.npmrc|\.nvmrc|\.node-version|\.python-version|\.tool-versions|\.prettierignore|\.eslintignore|\.env\.example)$/iu,
];

const DOC_PROCESS_FILE = /^(?:notes?|draft|tmp|temp|untitled|chat|conversation|transcript|scratch|worklog|agent[-_ ]?notes?|session|log)(?:[-_. ].*)?\.md$/iu;

const CONVERSATION_RULES: readonly { readonly id: string; readonly pattern: RegExp; readonly message: string }[] = [
  {
    id: 'docs-session-language',
    pattern: /(?:本轮|这一轮|上一轮|本次(?:讨论|交流)|刚才|上次(?:讨论|交流))/u,
    message: 'contains conversation-session language that only makes sense to the people in the original chat',
  },
  {
    id: 'docs-second-person',
    pattern: /(?:你(?:说|提到|设想|发|给的)|我们(?:讨论|刚才))/u,
    message: 'addresses the agent or quotes a past conversation instead of speaking to the public reader',
  },
  {
    id: 'docs-chat-figure',
    pattern: /(?:(?:如|见)图\s*[0-9一二三四五六七八九十]+|图\s*[0-9]+)/u,
    message: 'references a figure number that may only exist in the original chat context',
  },
  {
    id: 'docs-reference-case',
    pattern: /(?:参考案例|备选方案[一二三]?|候选方案)/u,
    message: 'contains discussion-only reference cases or candidate options',
  },
  {
    id: 'docs-draft-history',
    pattern: /(?:初稿|第[一二三四五六七八九十]+版(?:稿)?)/u,
    message: 'records draft or version history rather than stable documentation',
  },
  {
    id: 'docs-placeholder',
    pattern: /\b(?:TODO|TBD|FIXME)\b/u,
    message: 'contains an unfinished placeholder',
  },
];

const LOCAL_PATH = /(?:[A-Za-z]:[\\/]|\/Users\/|\/home\/|\/var\/folders\/|file:\/\/)/u;
const MARKDOWN_LINK = /!?\[[^\]]*\]\(([^)\s]+)(?:\s+(?:"[^"]*"|'[^']*'))?\)/gu;
const HTML_IMAGE = /<img\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/giu;

interface WalkedFile {
  readonly relative: string;
  readonly absolute: string;
}

async function exists(filename: string): Promise<boolean> {
  try {
    await lstat(filename);
    return true;
  } catch (error) {
    if (missing(error)) return false;
    throw error;
  }
}

async function isDirectory(filename: string): Promise<boolean> {
  try {
    return (await lstat(filename)).isDirectory();
  } catch (error) {
    if (missing(error)) return false;
    throw error;
  }
}

async function walkFiles(root: string, start = ''): Promise<WalkedFile[]> {
  const out: WalkedFile[] = [];
  const visit = async (directory: string, prefix: string): Promise<void> => {
    let entries;
    try {
      entries = await readdir(directory, { withFileTypes: true });
    } catch (error) {
      if (missing(error)) return;
      throw error;
    }
    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      const relative = prefix === '' ? entry.name : `${prefix}/${entry.name}`;
      if (entry.isDirectory()) {
        if (SKIP_DIRECTORIES.has(entry.name)) continue;
        await visit(path.join(directory, entry.name), relative);
      } else if (entry.isFile()) {
        out.push({ relative, absolute: path.join(directory, entry.name) });
      }
    }
  };
  const startPath = start === '' ? root : path.join(root, start);
  if (await isDirectory(startPath)) await visit(startPath, start);
  return out;
}

function firstMatchLine(text: string, pattern: RegExp, accept: (line: string) => boolean = () => true): number | undefined {
  const lines = text.split(/\r?\n/u);
  for (const [index, line] of lines.entries()) {
    if (pattern.test(line) && accept(line)) return index + 1;
  }
  return undefined;
}

function pushFinding(
  findings: AuditFinding[],
  id: string,
  severity: AuditSeverity,
  category: AuditCategory,
  filePath: string,
  message: string,
  suggestion: string,
  line?: number,
): void {
  findings.push({
    id,
    severity,
    category,
    path: filePath,
    ...(line === undefined ? {} : { line }),
    message,
    suggestion,
  });
}

async function gitignoredNames(root: string): Promise<Set<string>> {
  try {
    const text = await readFile(path.join(root, '.gitignore'), 'utf8');
    const names = new Set<string>();
    for (const line of text.split(/\r?\n/u)) {
      const value = line.trim();
      if (value === '' || value.startsWith('#') || value.startsWith('!')) continue;
      if (value.includes('/') && !value.endsWith('/')) continue;
      names.add(value.replace(/\/$/u, ''));
    }
    return names;
  } catch {
    return new Set();
  }
}

async function checkRoot(root: string, findings: AuditFinding[]): Promise<void> {
  const entries = await readdir(root, { withFileTypes: true });
  const ignored = await gitignoredNames(root);
  for (const entry of entries) {
    if (entry.isSymbolicLink()) continue;
    if (ignored.has(entry.name)) continue;
    if (entry.isDirectory()) {
      if (!ROOT_DIRECTORIES.has(entry.name)) {
        pushFinding(
          findings,
          'root-unexpected-directory',
          'warning',
          'root',
          entry.name,
          'top-level directory is not a standard public repository area',
          'Move working material outside the repository or into docs/ only when it has a durable public purpose.',
        );
      }
      continue;
    }
    if (!entry.isFile()) continue;
    if (!ROOT_FILE_PATTERNS.some((pattern) => pattern.test(entry.name))) {
      pushFinding(
        findings,
        'root-unexpected-file',
        'warning',
        'root',
        entry.name,
        'top-level file is not a standard repository entry or project manifest',
        'Move it to docs/ only if it is public and durable; otherwise delete it or add it to .gitignore.',
      );
    }
  }
}

function localLinkTarget(raw: string): string | undefined {
  let value = raw.trim();
  if (value.startsWith('<') && value.endsWith('>')) value = value.slice(1, -1);
  if (value === '' || value.startsWith('#') || value.startsWith('//')) return undefined;
  if (/^[A-Za-z][A-Za-z0-9+.-]*:/u.test(value)) return undefined;
  const hash = value.indexOf('#');
  if (hash >= 0) value = value.slice(0, hash);
  const query = value.indexOf('?');
  if (query >= 0) value = value.slice(0, query);
  if (value === '' || value.startsWith('/') || value.includes('{{')) return undefined;
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function stripFencedCode(text: string): string {
  const withoutFences = text.replace(/^[ \t]*```[^\n]*\n[\s\S]*?^[ \t]*```[^\n]*$/gmu, (block) => block.replace(/[^\n]/gu, ' '));
  return withoutFences.replace(/`[^`\n]*`/gu, (span) => ' '.repeat(span.length));
}

function extractLinks(text: string): string[] {
  const links: string[] = [];
  for (const match of text.matchAll(MARKDOWN_LINK)) {
    const target = match[1];
    if (target !== undefined) links.push(target);
  }
  for (const match of text.matchAll(HTML_IMAGE)) {
    const target = match[1];
    if (target !== undefined) links.push(target);
  }
  return links;
}

async function checkDocLinks(root: string, file: WalkedFile, text: string, findings: AuditFinding[]): Promise<void> {
  const searchable = stripFencedCode(text);
  for (const raw of extractLinks(searchable)) {
    const target = localLinkTarget(raw);
    if (target === undefined) continue;
    const absolute = path.resolve(path.dirname(file.absolute), target);
    const relativeToRoot = path.relative(root, absolute);
    const line = firstMatchLine(searchable, new RegExp(raw.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&'), 'u'));
    if (relativeToRoot.startsWith('..') || path.isAbsolute(relativeToRoot)) {
      pushFinding(
        findings,
        'docs-link-outside-repository',
        'error',
        'docs',
        file.relative,
        `local link points outside the repository: ${raw}`,
        'Use a repository-relative link to a file that will be published with the repository.',
        line,
      );
      continue;
    }
    if (!(await exists(absolute))) {
      pushFinding(
        findings,
        'docs-broken-link',
        'error',
        'docs',
        file.relative,
        `local link target does not exist: ${raw}`,
        'Fix the link or remove it before publishing the document.',
        line,
      );
    }
  }
}

async function checkDocs(root: string, findings: AuditFinding[]): Promise<void> {
  const docsRoot = path.join(root, 'docs');
  if (!(await isDirectory(docsRoot))) return;
  const files = await walkFiles(root, 'docs');
  const markdown = files.filter((file) => /\.md$/iu.test(file.relative));
  const texts = new Map<string, string>();
  for (const file of markdown) {
    try {
      texts.set(file.relative, await readFile(file.absolute, 'utf8'));
    } catch {
      // A file that disappears during the audit is simply skipped; the next run reports it.
    }
  }

  const referencedAssets = new Set<string>();
  for (const file of markdown) {
    const text = texts.get(file.relative);
    if (text === undefined) continue;
    if (DOC_PROCESS_FILE.test(path.posix.basename(file.relative))) {
      pushFinding(
        findings,
        'docs-process-file',
        'warning',
        'docs',
        file.relative,
        'file name looks like a working note, draft, or conversation transcript rather than public documentation',
        'Move it outside the public repository, or rewrite the durable conclusions as a named reference document.',
      );
    }
    for (const rule of CONVERSATION_RULES) {
      const line = firstMatchLine(text, rule.pattern);
      if (line !== undefined) {
        pushFinding(findings, rule.id, 'warning', 'docs', file.relative, rule.message, 'Rewrite it as neutral, timeless public documentation, or move the file out of docs/.', line);
      }
    }
    const localPathLine = firstMatchLine(text, LOCAL_PATH, (line) => !line.includes('://'));
    if (localPathLine !== undefined) {
      pushFinding(
        findings,
        'docs-local-path',
        'warning',
        'docs',
        file.relative,
        'contains a machine-specific absolute path',
        'Replace it with a repository-relative path or a portable description.',
        localPathLine,
      );
    }
    for (const raw of extractLinks(text)) {
      const target = localLinkTarget(raw);
      if (target !== undefined) {
        const absolute = path.resolve(path.dirname(file.absolute), target);
        if (!referencedAssets.has(absolute)) referencedAssets.add(absolute);
      }
    }
    await checkDocLinks(root, file, text, findings);
  }

  if (!markdown.some((file) => /^docs\/(?:README|index)\.md$/iu.test(file.relative))) {
    pushFinding(
      findings,
      'docs-index-missing',
      'info',
      'docs',
      'docs/',
      'docs/ has no README.md or index.md entry point',
      'Add a short index that says what each document is for and who should read it.',
    );
  }

  const assets = files.filter((file) => /\.(?:avif|gif|jpe?g|png|svg|webp)$/iu.test(file.relative));
  for (const asset of assets) {
    if (!referencedAssets.has(asset.absolute)) {
      pushFinding(
        findings,
        'docs-orphan-asset',
        'warning',
        'assets',
        asset.relative,
        'asset is not referenced by any Markdown document under docs/',
        'Delete it if it was a one-off reference image; otherwise link it from the document it belongs to.',
      );
    }
  }
}

async function checkReadmeLanguages(root: string, findings: AuditFinding[]): Promise<void> {
  const entries = await readdir(root, { withFileTypes: true });
  const languageFiles = entries
    .filter((entry) => entry.isFile())
    .map((entry) => entry.name)
    .filter((name) => /^README\.[^/]+\.md$/iu.test(name));
  const defaultReadme = path.join(root, 'README.md');
  if (!(await exists(defaultReadme))) return;
  const text = await readFile(defaultReadme, 'utf8');
  const head = text.split(/\r?\n/u).slice(0, 80).join('\n');
  const links = extractLinks(head);
  const linkedNames = new Set(links.map((link) => path.posix.basename(link)));
  const knownLanguageFiles = new Set(languageFiles);
  if (languageFiles.length > 0 && !/\[(?:简体中文|中文|Chinese)\]/u.test(head)) {
    pushFinding(
      findings,
      'readme-language-bar-missing',
      'warning',
      'readme',
      'README.md',
      'localized README files exist but README.md has no Chinese-first language bar near the top',
      'Add a line such as `[简体中文](README.md) | [English](README.en.md)` after the banner and before the body.',
    );
  }
  for (const languageFile of languageFiles) {
    if (!linkedNames.has(languageFile)) {
      pushFinding(
        findings,
        'readme-language-link-missing',
        'warning',
        'readme',
        'README.md',
        `localized README exists but is not linked from the language bar: ${languageFile}`,
        'Add it to the language bar so readers can find the translation.',
      );
    }
  }
  for (const link of links) {
    const name = path.posix.basename(link);
    if (/^README\.[^/]+\.md$/iu.test(name) && !knownLanguageFiles.has(name)) {
      pushFinding(
        findings,
        'readme-language-link-broken',
        'error',
        'readme',
        'README.md',
        `language bar points to a missing file: ${name}`,
        'Create the localized README or remove the dead link.',
      );
    }
  }
}

function temporaryArtifact(relative: string): boolean {
  const segments = relative.split('/');
  const base = (segments.at(-1) ?? '').toLowerCase();
  if (segments.some((segment) => /^(?:__pycache__|\.pytest_cache|\.mypy_cache|\.ruff_cache|\.nyc_output)$/u.test(segment))) return true;
  if (/^(?:\.ds_store|thumbs\.db|desktop\.ini)$/u.test(base)) return true;
  if (/\.(?:tmp|temp|bak|orig|rej|log|pyc|pyo|swp|swo)$/u.test(base)) return true;
  if (/^~\$|~$/u.test(base)) return true;
  return /^(?:npm-debug|yarn-error|pnpm-debug)\.log/u.test(base);
}

async function checkTemporaryArtifacts(root: string, findings: AuditFinding[]): Promise<void> {
  const files = await walkFiles(root);
  for (const file of files) {
    if (!temporaryArtifact(file.relative)) continue;
    pushFinding(
      findings,
      'hygiene-temporary-artifact',
      'warning',
      'hygiene',
      file.relative,
      'temporary or generated artefact should not be part of a public repository',
      'Delete it and add its pattern to .gitignore if it can be regenerated.',
    );
  }
}

export async function auditRepository(root: string, options: AuditOptions = {}): Promise<AuditReport> {
  const findings: AuditFinding[] = [];
  await checkRoot(root, findings);
  await checkDocs(root, findings);
  await checkReadmeLanguages(root, findings);
  await checkTemporaryArtifacts(root, findings);
  findings.sort((left, right) => {
    const severity = SEVERITY_ORDER[left.severity] - SEVERITY_ORDER[right.severity];
    if (severity !== 0) return severity;
    const byPath = left.path.localeCompare(right.path);
    return byPath !== 0 ? byPath : left.id.localeCompare(right.id);
  });
  const summary: AuditSummary = {
    errors: findings.filter((finding) => finding.severity === 'error').length,
    warnings: findings.filter((finding) => finding.severity === 'warning').length,
    info: findings.filter((finding) => finding.severity === 'info').length,
    total: findings.length,
  };
  const strict = options.strict === true;
  return {
    root,
    strict,
    ok: summary.errors === 0 && (!strict || summary.warnings === 0),
    summary,
    findings,
  };
}

const SEVERITY_LABEL: Record<AuditSeverity, string> = { error: 'ERROR', warning: 'WARNING', info: 'INFO' };

export function formatAudit(report: AuditReport): string {
  const lines = [
    `dbx audit — ${report.root}`,
    `${report.summary.errors} errors, ${report.summary.warnings} warnings, ${report.summary.info} info`,
  ];
  if (report.findings.length === 0) {
    lines.push('No issues found.');
    return lines.join('\n');
  }
  for (const severity of ['error', 'warning', 'info'] as const) {
    const group = report.findings.filter((finding) => finding.severity === severity);
    if (group.length === 0) continue;
    lines.push('', `${SEVERITY_LABEL[severity]} (${group.length})`);
    for (const finding of group) {
      const location = finding.line === undefined ? finding.path : `${finding.path}:${finding.line}`;
      lines.push(`[${finding.id}] ${location}`, `  ${finding.message}`, `  → ${finding.suggestion}`);
    }
  }
  if (report.strict && report.summary.warnings > 0 && report.summary.errors === 0) {
    lines.push('', 'Strict mode fails on warnings; fix the warnings above or rerun without --strict.');
  }
  return lines.join('\n');
}
