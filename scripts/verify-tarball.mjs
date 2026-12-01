#!/usr/bin/env node
/**
 * Packs the package, installs the tarball into a throw-away project outside the
 * repository and checks every public export (runtime and types) from there.
 *
 * Usage: node scripts/verify-tarball.mjs
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(join(repoRoot, 'package.json'), 'utf8'));
const workDir = mkdtempSync(join(tmpdir(), 'lmd-tarball-'));
const env = { ...process.env, PUPPETEER_SKIP_DOWNLOAD: '1' };

function run(cmd, args, cwd) {
  return execFileSync(cmd, args, {
    cwd,
    env,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  });
}

const failures = [];
function check(ok, message) {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${message}`);
  if (!ok) failures.push(message);
}

try {
  // 1. Pack from the repository, then work only inside workDir.
  const packOut = run(
    'npm',
    ['pack', '--json', '--pack-destination', workDir, '--ignore-scripts'],
    repoRoot
  );
  const tarball = join(workDir, JSON.parse(packOut)[0].filename);

  const consumer = join(workDir, 'consumer');
  mkdirSync(consumer);
  writeFileSync(
    join(consumer, 'package.json'),
    JSON.stringify({ name: 'consumer', private: true, type: 'module' })
  );
  run(
    'npm',
    [
      'install',
      '--ignore-scripts',
      '--no-audit',
      '--no-fund',
      tarball,
      'typescript',
      '@types/node',
    ],
    consumer
  );

  const installed = join(consumer, 'node_modules', pkg.name);
  const installedPkg = JSON.parse(readFileSync(join(installed, 'package.json'), 'utf8'));

  // 2. Package shape: ESM only, Node floor, no CommonJS entry, no stray files.
  check(installedPkg.type === 'module', 'package is "type": "module"');
  check(
    installedPkg.engines?.node === '>=24',
    `engines.node is ">=24" (got ${installedPkg.engines?.node})`
  );
  check(
    !JSON.stringify(installedPkg.exports).includes('"require"') &&
      !JSON.stringify(installedPkg.exports).includes('.cjs'),
    'exports map has no require/cjs condition'
  );
  const distFiles = readdirSync(join(installed, 'dist'));
  check(
    !distFiles.some(f => f.endsWith('.cjs') || f.endsWith('.d.cts')),
    'dist has no .cjs/.d.cts files'
  );

  // 2b. Production dependencies: nothing that only the pre-bundled playground or the
  // development tooling uses may be installed for library consumers.
  const devOnly = [
    'react',
    'react-dom',
    'radix-ui',
    'lucide-react',
    'class-variance-authority',
    'clsx',
    'tailwind-merge',
    'next-themes',
    'react-resizable-panels',
    'sonner',
    'jszip',
    'tsx',
    '@types/js-beautify',
  ];
  const leaked = Object.keys(installedPkg.dependencies ?? {}).filter(name =>
    devOnly.includes(name)
  );
  check(
    leaked.length === 0,
    `dependencies has no playground UI or dev-only packages${leaked.length ? ` (found: ${leaked.join(', ')})` : ''}`
  );

  // 3. Every public export resolves at runtime (ESM import) from outside the repo.
  const exportKeys = Object.keys(installedPkg.exports);
  const runtimeProbe = `
    const failures = [];
    const keys = ${JSON.stringify(exportKeys)};
    for (const key of keys) {
      const spec = key === '.' ? ${JSON.stringify(pkg.name)} : ${JSON.stringify(pkg.name)} + key.slice(1);
      try {
        const m = key.endsWith('.json')
          ? (await import(spec, { with: { type: 'json' } })).default
          : await import(spec);
        if (key === '.') {
          for (const [name, value] of Object.entries(m)) {
            if (value === undefined) failures.push(spec + ': export ' + name + ' is undefined');
          }
          for (const name of ['processLegalMarkdown', 'generateHtml', 'generatePdf', 'generatePdfVersions',
            'generateDocx', 'generateDocxVersions', 'asMarkdown', 'fieldTracker', 'htmlGenerator',
            'pdfGenerator', 'docxGenerator']) {
            if (typeof m[name] !== 'function' && typeof m[name] !== 'object') {
              failures.push(spec + ': missing export ' + name);
            }
          }
          if (typeof m.asMarkdown !== 'function') failures.push(spec + ': asMarkdown is not a function');
        }
      } catch (e) {
        failures.push(spec + ': ' + (e && e.message));
      }
    }
    // require() of the ESM entry (Node >= 24 supports require(esm)).
    try {
      const { createRequire } = await import('node:module');
      const r = createRequire(import.meta.url)(${JSON.stringify(pkg.name)});
      if (typeof r.processLegalMarkdown !== 'function') failures.push('require(): processLegalMarkdown missing');
    } catch (e) {
      failures.push('require(): ' + (e && e.message));
    }
    // End-to-end smoke test through the installed package.
    try {
      const m = await import(${JSON.stringify(pkg.name)});
      const r = await m.processLegalMarkdown('---\\nname: World\\n---\\nHello {{name}}', {});
      if (!String(r.content).includes('Hello World')) failures.push('processLegalMarkdown output: ' + r.content);
    } catch (e) {
      failures.push('processLegalMarkdown: ' + (e && e.message));
    }
    console.log(JSON.stringify(failures));
  `;
  writeFileSync(join(consumer, 'probe.mjs'), runtimeProbe);
  const probeOut = run('node', ['probe.mjs'], consumer).trim().split('\n').pop();
  const probeFailures = JSON.parse(probeOut);
  check(
    probeFailures.length === 0,
    `runtime exports resolve from the installed tarball${probeFailures.length ? ': ' + probeFailures.join('; ') : ''}`
  );

  // 4. Types: a consumer importing public names typechecks under NodeNext.
  writeFileSync(
    join(consumer, 'consumer.ts'),
    `import { processLegalMarkdown, asMarkdown, generateHtml } from ${JSON.stringify(pkg.name)};
import type { LegalMarkdownOptions, YamlValue } from ${JSON.stringify(pkg.name)};
const options: LegalMarkdownOptions = { noHeaders: true };
const value: YamlValue = { a: [1, 'x', null] };
const md = asMarkdown('# t');
export const run = async () => {
  const r = await processLegalMarkdown(md, options);
  const html: string = await generateHtml(md, {});
  return [r.content, html, value];
};
`
  );
  writeFileSync(
    join(consumer, 'tsconfig.json'),
    JSON.stringify({
      compilerOptions: {
        module: 'NodeNext',
        moduleResolution: 'NodeNext',
        target: 'ES2022',
        strict: true,
        skipLibCheck: false,
        noEmit: true,
        types: ['node'],
      },
      files: ['consumer.ts'],
    })
  );
  try {
    run(
      process.execPath,
      [join(consumer, 'node_modules', 'typescript', 'bin', 'tsc'), '-p', 'tsconfig.json'],
      consumer
    );
    check(true, 'consumer.ts typechecks against the installed declarations');
  } catch (error) {
    check(false, `consumer.ts typecheck failed: ${error.stdout || error.message}`);
  }
} finally {
  rmSync(workDir, { recursive: true, force: true });
}

if (failures.length > 0) {
  console.error(`\n${failures.length} tarball check(s) failed`);
  process.exit(1);
}
console.log('\nAll tarball checks passed');
