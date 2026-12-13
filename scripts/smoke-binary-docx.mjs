#!/usr/bin/env node
/**
 * Smoke test of the compiled binary's DOCX output (F33).
 *
 * Runs the binary from a throw-away directory outside the repository, so it
 * cannot pick up the checkout's stylesheets, and generates a DOCX:
 *
 * 1. `--runs` times in a row (default 20) with the default stylesheet. Each
 *    run must exit 0 within `--timeout` seconds (default 60) and write a
 *    non-empty file.
 * 2. Once more with `HTTPS_PROXY` pointing at a local server that accepts
 *    connections and never answers. This is the condition under which the
 *    binary used to hang forever: Bun sends the default logo download
 *    through the proxy. The run must still finish within the timeout.
 *
 * Usage: node scripts/smoke-binary-docx.mjs [binary] [--runs N] [--timeout S]
 *   binary defaults to dist/bin/legal-md
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);

function option(name, fallback) {
  const index = args.indexOf(name);
  if (index < 0) return fallback;
  const [value] = args.splice(index, 2).slice(1);
  const number = Number(value);
  if (!Number.isInteger(number) || number < 1) {
    console.error(`${name} needs a positive integer, got ${value}`);
    process.exit(2);
  }
  return number;
}

const runs = option('--runs', 20);
const timeoutSeconds = option('--timeout', 60);
const binary = resolve(args[0] ?? join(repoRoot, 'dist', 'bin', 'legal-md'));

if (!existsSync(binary)) {
  console.error(`Binary not found: ${binary}. Build it with npm run build:binary.`);
  process.exit(2);
}

const workDir = mkdtempSync(join(tmpdir(), 'legal-md-smoke-'));
writeFileSync(
  join(workDir, 'contract.md'),
  '---\ntitle: Smoke contract\nparty: Acme\n---\n\nl. Parties\n\nThis agreement binds {{party}}.\n'
);

/** Run the binary once; resolves with exit code, elapsed time and output. */
function generate(outName, env) {
  return new Promise(resolvePromise => {
    const started = Date.now();
    const child = spawn(binary, ['contract.md', outName, '--docx'], {
      cwd: workDir,
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let output = '';
    child.stdout.on('data', chunk => (output += chunk));
    child.stderr.on('data', chunk => (output += chunk));
    const timer = setTimeout(() => child.kill('SIGKILL'), timeoutSeconds * 1000);
    child.on('close', (code, signal) => {
      clearTimeout(timer);
      const out = join(workDir, outName);
      resolvePromise({
        ok: code === 0 && existsSync(out) && statSync(out).size > 0,
        code,
        signal,
        seconds: (Date.now() - started) / 1000,
        output,
      });
    });
  });
}

const failures = [];
function report(label, result) {
  const status = result.ok ? 'ok  ' : 'FAIL';
  const how = result.signal ? `killed (${result.signal})` : `exit ${result.code}`;
  console.log(`${status} ${label}: ${how} in ${result.seconds.toFixed(1)} s`);
  if (!result.ok) {
    failures.push(label);
    console.log(result.output.trim().replace(/^/gm, '     | '));
  }
}

// A server that accepts every connection and never writes back.
const sockets = new Set();
const blackhole = createServer(socket => {
  sockets.add(socket);
  socket.on('data', () => {});
  socket.on('error', () => {});
});
await new Promise(done => blackhole.listen(0, '127.0.0.1', done));
const proxy = `http://127.0.0.1:${blackhole.address().port}`;

try {
  console.log(`Binary: ${binary}`);
  console.log(`Runs: ${runs}, timeout per run: ${timeoutSeconds} s, cwd: ${workDir}`);
  for (let i = 1; i <= runs; i++) {
    report(`run ${i}/${runs}`, await generate(`out-${i}.docx`, process.env));
  }
  report(
    'unresponsive HTTPS_PROXY',
    await generate('out-proxy.docx', {
      ...process.env,
      HTTPS_PROXY: proxy,
      https_proxy: proxy,
      HTTP_PROXY: proxy,
      http_proxy: proxy,
      NO_PROXY: '',
      no_proxy: '',
    })
  );
} finally {
  for (const socket of sockets) socket.destroy();
  blackhole.close();
  rmSync(workDir, { recursive: true, force: true });
}

if (failures.length > 0) {
  console.error(`\n${failures.length} DOCX run(s) failed: ${failures.join(', ')}`);
  process.exit(1);
}
console.log('\nAll DOCX runs finished within the timeout.');
