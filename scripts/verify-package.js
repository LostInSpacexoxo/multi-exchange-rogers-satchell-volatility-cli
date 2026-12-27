import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const { name, version } = JSON.parse(readFileSync('package.json', 'utf8'));
const scratch = resolve('.scratch');
mkdirSync(scratch, { recursive: true });
const folder = mkdtempSync(join(scratch, 'package-'));
const consumer = join(folder, 'consumer');
const run = (command, args, cwd = consumer) =>
  execFileSync(command, args, {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, TMPDIR: folder },
  });

try {
  const packed = run('npm', ['pack', '--json', '--pack-destination', folder], process.cwd());
  const [{ filename, files }] = JSON.parse(packed);
  const archive = join(folder, filename);
  const suspicious = [
    /\/(?:home|Users|workspace|root|tmp|private|var\/folders)\//i,
    /[A-Z]:[\\/]Users[\\/]/i,
    /-----BEGIN [^-]*PRIVATE KEY-----/,
    /\b(?:gh[pousr]_|github_pat_|npm_|sk-|AKIA)[a-zA-Z0-9_-]{16,}/,
    /(?:api[_-]?key|secret|password|token|_authToken)["']?\s*[:=]\s*["']?[^\s"']{6,}/i,
    /https?:\/\/[^/\s]+:[^/\s]+@/i,
  ];
  for (const { path } of files) {
    assert.match(path, /^(?:README\.md|LICENSE|package\.json|dist\/[\w-]+\.(?:js|d\.ts))$/);
    const contents = run('tar', ['-xOzf', archive, 'package/' + path], folder);
    assert.ok(
      !suspicious.some((pattern) => pattern.test(contents)),
      'Check sensitive content in ' + path,
    );
  }
  console.log(`Scanned ${files.length} packed files`);

  mkdirSync(consumer);
  writeFileSync(join(consumer, 'package.json'), '{"private":true,"type":"module"}');
  run('npm', ['install', '--omit=dev', '--ignore-scripts', '--no-audit', '--no-fund', archive]);
  run('npm', ['ls', '--omit=dev', '--all']);
  const bin = join(consumer, 'node_modules', '.bin', 'rs-vol');
  assert.equal(run(bin, ['--version']).trim(), version);
  assert.match(run(bin, ['--help']), /Usage: rs-vol/);
  const example = `
    import { rogersSatchell, venues, compare } from '${name}';
    import assert from 'node:assert/strict';
    assert.equal(typeof compare, 'function');
    assert.equal(venues.length, 10);
    const bar = { start: 0, open: 1, high: 1, low: 1, close: 1 };
    assert.equal(rogersSatchell([bar], { now: 3600000, period: 1 }), 0);
  `;
  run(process.execPath, ['--input-type=module', '--eval', example]);
  console.log('Isolated install, dependency tree, CLI and ESM checks passed');
} finally {
  rmSync(folder, { recursive: true, force: true });
}
