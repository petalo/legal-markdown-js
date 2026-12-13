#!/usr/bin/env node
/**
 * Packs the package, installs the tarball into a throw-away project outside the
 * repository and checks every public export (runtime and types) from there.
 *
 * Usage: node scripts/verify-tarball.mjs
 */
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import http from 'node:http';
import net from 'node:net';
import {
  existsSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractPdfPages } from '../tests/utils/pdf-text.ts';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(join(repoRoot, 'package.json'), 'utf8'));
const workDir = mkdtempSync(join(tmpdir(), 'lmd-tarball-'));
const home = join(workDir, 'home');
mkdirSync(home);
// Install scripts run, as they do for a user, with a home and a cache of their own: a
// browser they download stays in workDir and is found there (H1). Nothing of the caller
// may stop that download.
const env = {
  ...Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^PUPPETEER_/i.test(name))),
  HOME: home,
  USERPROFILE: home,
  XDG_CACHE_HOME: join(home, '.cache'),
  npm_config_cache: join(workDir, 'npm-cache'),
  npm_config_ignore_scripts: 'false',
};

function run(cmd, args, cwd) {
  return execFileSync(cmd, args, {
    cwd,
    env,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  });
}

/** Browsers, or the caches of the tools that download them, under a directory. */
function findBrowsers(dir) {
  return readdirSync(dir, { recursive: true }).filter(name =>
    /(^|[\\/])(\.?puppeteer(-global|-cache)?|ms-playwright|chrome(-headless-shell)?|chrom(e|ium)\.exe|\.local-chromium|Google Chrome for Testing)$/.test(
      name
    )
  );
}

/** Packages of a node_modules directory that npm runs a script of when it installs them. */
function findInstallScripts(nodeModules) {
  const lock = JSON.parse(readFileSync(join(nodeModules, '.package-lock.json'), 'utf8'));
  return Object.entries(lock.packages)
    .filter(([path, info]) => info.hasInstallScript && path !== `node_modules/${pkg.name}`)
    .map(([path]) => path);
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
    // `version` is set because the CLI still reads the version from the cwd's package.json (F53, T16).
    JSON.stringify({ name: 'consumer', version: '0.0.0', private: true, type: 'module' })
  );
  run(
    'npm',
    ['install', '--no-audit', '--no-fund', tarball, 'typescript', '@types/node'],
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
  check(
    !installedPkg.scripts?.postinstall &&
      !installedPkg.scripts?.preinstall &&
      !installedPkg.scripts?.install,
    'package runs nothing at install time (no install lifecycle script)'
  );
  // 2a. Installing downloads no browser, in a project or globally (H1). The consumer also
  // has typescript and @types/node, which run nothing either.
  const reportBrowsers = label => {
    const browsers = [...findBrowsers(home), ...findBrowsers(join(workDir, 'npm-cache'))];
    check(
      browsers.length === 0,
      `${label} downloads no browser${browsers.length ? ` (found: ${browsers.slice(0, 4).join(', ')})` : ''}`
    );
  };
  reportBrowsers('npm install');
  const scripted = findInstallScripts(join(consumer, 'node_modules'));
  check(
    scripted.length === 0,
    `no dependency runs a script when it is installed${scripted.length ? ` (found: ${scripted.join(', ')})` : ''}`
  );

  const prefix = join(workDir, 'global');
  run('npm', ['install', '-g', '--prefix', prefix, '--no-audit', '--no-fund', tarball], workDir);
  reportBrowsers('npm install -g');
  const globalBin = join(prefix, process.platform === 'win32' ? 'legal-md.cmd' : 'bin/legal-md');
  check(
    run(globalBin, ['--version'], workDir).trim() === pkg.version,
    'legal-md runs from a global install'
  );
  check(
    readdirSync(join(consumer, 'node_modules')).includes('puppeteer-core'),
    'puppeteer-core is installed'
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
            'generateDocx', 'generateDocxVersions', 'asMarkdown', 'FieldTracker', 'htmlGenerator',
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

  // 3b. Package resources: the version and the stylesheets come from the installed
  // package, not from the working directory (an empty directory, outside the repo).
  const emptyCwd = join(workDir, 'empty-cwd');
  mkdirSync(emptyCwd);
  const bin = join(installed, installedPkg.bin['legal-md']);
  const cliVersion = run(process.execPath, [bin, '--version'], emptyCwd).trim();
  check(
    cliVersion === pkg.version,
    `legal-md --version prints ${pkg.version} from an empty directory (got ${cliVersion})`
  );
  writeFileSync(join(emptyCwd, 'x.md'), 'Hello {{missing}}\n');
  run(process.execPath, [bin, 'x.md', '--html', '--highlight'], emptyCwd);
  const plainHtml = readFileSync(join(emptyCwd, 'x.html'), 'utf8');
  const markedHtml = readFileSync(join(emptyCwd, 'x.HIGHLIGHT.html'), 'utf8');
  check(plainHtml.includes('font-family'), 'x.html embeds the default stylesheet');
  check(
    markedHtml.includes('.imported-value') && !plainHtml.includes('.imported-value'),
    'x.HIGHLIGHT.html embeds the highlight stylesheet and x.html does not'
  );
  check(!plainHtml.includes('placehold.co'), 'x.html has no remote logo URL');

  // 3c. The Markdown that is written with the mdast-util-to-markdown that npm installs, which
  // the lockfile does not decide: another 2.x may choose other marks for nested emphasis (T71).
  const nested = [
    '*Contact **legal@acme.com***',
    '**Mail *a_b@e.com***',
    '**Sign *here ____***',
    '**bold *x_***',
    '*Try: **en**, **it***',
  ];
  writeFileSync(join(emptyCwd, 'nested.md'), nested.join('\n\n') + '\n');
  const written = run(process.execPath, [bin, 'nested.md', '--stdout'], emptyCwd).trim();
  const writer = JSON.parse(
    readFileSync(join(consumer, 'node_modules/mdast-util-to-markdown/package.json'), 'utf8')
  );
  check(
    written === nested.join('\n\n'),
    `nested emphasis is written with asterisks by mdast-util-to-markdown ${writer.version}${written === nested.join('\n\n') ? '' : `: ${written}`}`
  );

  // 3d. The headings of the DOCX that the installed docx writes: the built-in styles, one
  // for each paragraph (T72). The file is unpacked with the fflate that comes with docx.
  const headings = [1, 2, 3, 4, 5, 6].map(n => `${'l'.repeat(n)}. Heading ${n}`);
  writeFileSync(join(emptyCwd, 'headings.md'), headings.join('\n\n') + '\n\n- item\n\n> quote\n');
  run(process.execPath, [bin, 'headings.md', '--docx', '--highlight'], emptyCwd);
  writeFileSync(
    join(consumer, 'docx.mjs'),
    `import { readFileSync } from 'node:fs';
import { unzipSync, strFromU8 } from 'fflate';
const zip = unzipSync(readFileSync(process.argv[2]));
const [document, styles] = ['document', 'styles'].map(n => strFromU8(zip['word/' + n + '.xml']));
const problems = [];
for (const [p] of document.matchAll(/<w:p>.*?<\\/w:p>/gs)) {
  const used = [...p.matchAll(/<w:pStyle w:val="([^"]*)"/g)].map(m => m[1]);
  const text = [...p.matchAll(/<w:t(?: [^>]*)?>([^<]*)</g)].map(m => m[1]).join('');
  if (used.length > 1) problems.push(text + ' has the styles ' + used);
  const level = /Heading (\\d)/.exec(text)?.[1];
  if (level && used[0] !== 'Heading' + level) problems.push(text + ' has the style ' + used);
}
for (let n = 1; n <= 6; n++) {
  if (!document.includes('Heading ' + n)) problems.push('no heading of level ' + n);
  const style = styles.split('<w:style ').find(s => s.includes('"Heading' + n + '"'));
  if (!style?.includes('<w:outlineLvl w:val="' + (n - 1) + '"/>')) {
    problems.push('Heading' + n + ' has no outline level');
  }
}
console.log(JSON.stringify(problems));
`
  );
  const docxVersion = JSON.parse(
    readFileSync(join(consumer, 'node_modules/docx/package.json'), 'utf8')
  ).version;
  for (const name of ['headings.docx', 'headings.HIGHLIGHT.docx']) {
    const problems = JSON.parse(
      run(process.execPath, ['docx.mjs', join(emptyCwd, name)], consumer).trim()
    );
    check(
      problems.length === 0,
      `${name} of docx ${docxVersion} has the built-in headings, one style for each paragraph${problems.length ? `: ${problems.join('; ')}` : ''}`
    );
  }

  // 3e. A PDF with the Chrome of the system, which is the one the installed package uses,
  // with its sandbox (the default) and without (T76).
  const chrome = [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
  ].find(path => existsSync(path));
  if (!chrome && !process.env.CI) {
    console.log('skip PDF with the Chrome of the system: there is none on this machine');
  } else {
    check(Boolean(chrome), 'there is a Chrome on the system');
    const pdfDir = join(workDir, 'pdf');
    const tmp = join(workDir, 't');
    mkdirSync(pdfDir);
    mkdirSync(tmp);
    writeFileSync(join(pdfDir, 'c.md'), '---\nparty: Acme\n---\nl. Sale\n\nSold to {{party}}.\n');
    const pdfProblem = async file => {
      if (!existsSync(file)) return 'it was not written';
      const [page] = await extractPdfPages(file);
      return /Sold to Acme ?\./.test(page ?? '') ? '' : `its text is ${JSON.stringify(page)}`;
    };
    // The profile of every Chrome is under TMPDIR, so its command line names it
    const running = () =>
      execFileSync('ps', ['-axww', '-o', 'args='], { encoding: 'utf8' })
        .split('\n')
        .filter(line => line.includes(`--user-data-dir=${tmp}`));
    const left = async () => {
      for (let i = 0; i < 20 && running().length > 0; i++) {
        await new Promise(resolvePromise => setTimeout(resolvePromise, 100));
      }
      return running().length;
    };
    for (const sandbox of ['with its sandbox', 'without its sandbox']) {
      const pdfEnv = { ...env, TMPDIR: tmp };
      delete pdfEnv.LEGAL_MD_NO_SANDBOX;
      if (sandbox.startsWith('without')) pdfEnv.LEGAL_MD_NO_SANDBOX = '1';
      for (const connector of ['puppeteer', 'auto', 'system-chrome']) {
        const out = join(pdfDir, `${connector}.pdf`);
        rmSync(out, { force: true });
        const { status, stderr } = spawnSync(
          process.execPath,
          [bin, 'c.md', out, '--pdf', '--pdf-connector', connector],
          { cwd: pdfDir, env: pdfEnv, encoding: 'utf8', timeout: 120000 }
        );
        const problem = status === 0 ? await pdfProblem(out) : `exit ${status}: ${stderr}`;
        check(
          problem === '',
          `--pdf --pdf-connector ${connector} with the Chrome of the system ${sandbox}${problem && `: ${problem}`}`
        );
      }
      const api = join(consumer, 'pdf.mjs');
      writeFileSync(
        api,
        `import { generatePdfVersions } from ${JSON.stringify(pkg.name)};
await Promise.all([1, 2, 3].map(n => generatePdfVersions('---\\nparty: Acme\\n---\\nSold to {{party}}.', process.argv[2] + '/v' + n + '.pdf')));`
      );
      const versions = spawnSync(process.execPath, [api, pdfDir], {
        cwd: consumer,
        env: pdfEnv,
        encoding: 'utf8',
        timeout: 120000,
      });
      const problems = [];
      if (versions.status !== 0) problems.push(`exit ${versions.status}: ${versions.stderr}`);
      for (const n of [1, 2, 3]) {
        for (const name of [`v${n}.pdf`, `v${n}.HIGHLIGHT.pdf`]) {
          const problem = await pdfProblem(join(pdfDir, name));
          if (problem) problems.push(`${name}: ${problem}`);
          rmSync(join(pdfDir, name), { force: true });
        }
      }
      check(
        problems.length === 0,
        `three generatePdfVersions at once with the Chrome of the system ${sandbox}${problems.length ? `: ${problems.join('; ')}` : ''}`
      );
      const processes = await left();
      check(processes === 0, `no Chrome is left running ${sandbox} (${processes} found)`);
    }
  }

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

  // 5. Subcommands from the installed bins (F34, F68, F69): the router answers `ui` and
  // `playground`, the npx name resolves, and the playground is a local Node server.
  const binDir = join(consumer, 'node_modules', '.bin');
  const bins = readdirSync(binDir);
  check(
    bins.includes('legal-markdown-js') && bins.includes('legal-md'),
    'bins include legal-md and legal-markdown-js'
  );

  const fixture = join(workDir, 'fixture');
  mkdirSync(fixture);
  writeFileSync(join(fixture, 'contract.md'), 'l. Hello\n\nBody\n');
  // npx resolves the bin from the project's node_modules, as `npx legal-markdown-js` does.
  execFileSync(
    'npx',
    ['--no-install', 'legal-markdown-js', join(fixture, 'contract.md'), join(fixture, 'output.md')],
    { cwd: consumer, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }
  );
  check(
    readFileSync(join(fixture, 'output.md'), 'utf8').includes('Hello'),
    'legal-markdown-js contract.md output.md writes output.md'
  );

  /** Starts a bin, waits for `ready` in its output and returns what it printed. */
  const startBin = (bin, args, input, ready) =>
    new Promise(resolvePromise => {
      const child = spawn(join(binDir, bin), args, {
        cwd: fixture,
        env: { ...env, PATH: dirname(process.execPath) },
        stdio: ['pipe', 'pipe', 'pipe'],
      });
      let out = '';
      let settled = false;
      const done = ok => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolvePromise({ child, out, ok });
      };
      const onData = d => {
        out += d;
        if (ready.test(out)) done(true);
      };
      child.stdout.on('data', onData);
      child.stderr.on('data', onData);
      child.on('exit', () => done(ready.test(out)));
      const timer = setTimeout(() => done(false), 20000);
      child.stdin.end(input);
    });
  const stop = child =>
    new Promise(resolvePromise => {
      if (child.exitCode !== null) return resolvePromise();
      child.once('exit', () => resolvePromise());
      child.kill('SIGTERM');
    });

  check(!bins.includes('legal-md-ui'), 'no legal-md-ui bin');
  const ui = (...args) =>
    spawnSync(join(binDir, 'legal-md'), ['ui', ...args], {
      cwd: fixture,
      env: { ...env, PATH: dirname(process.execPath) },
      encoding: 'utf8',
      input: '',
      timeout: 20000,
    });
  const fixtureFiles = readdirSync(fixture).join();
  const noTerminal = ui();
  check(
    noTerminal.status === 2 &&
      /needs a terminal/.test(noTerminal.stderr) &&
      noTerminal.stdout === '' &&
      readdirSync(fixture).join() === fixtureFiles,
    '`legal-md ui` without a terminal exits with 2, prints nothing on stdout and writes nothing'
  );
  const uiHelp = ui('--help');
  check(
    uiHelp.status === 0 && /Usage: legal-md ui/.test(uiHelp.stdout),
    '`legal-md ui --help` reaches the terminal UI'
  );

  const freePort = () =>
    new Promise(resolvePromise => {
      const probe = net.createServer();
      probe.listen(0, '127.0.0.1', () => {
        const { port } = probe.address();
        probe.close(() => resolvePromise(port));
      });
    });
  const getStatus = (port, path) =>
    new Promise(resolvePromise => {
      http
        .get({ host: '127.0.0.1', port, path }, res => {
          res.resume();
          resolvePromise(res.statusCode);
        })
        .on('error', () => resolvePromise(0));
    });

  for (const [label, bin, args] of [
    ['`legal-md playground`', 'legal-md', ['playground']],
    ['`legal-md-playground`', 'legal-md-playground', []],
  ]) {
    const port = await freePort();
    // PATH holds only node: no python, so a python-based launcher could not start.
    const pg = await startBin(bin, [...args, `--port=${port}`, '--no-open'], '', /running at/);
    try {
      check(
        pg.ok && pg.out.includes(`http://127.0.0.1:${port}`),
        `${label} listens on 127.0.0.1 without python`
      );
      check((await getStatus(port, '/')) === 200, `${label} serves the playground page`);
      const bad = await getStatus(port, '/%00');
      check(bad === 400 || bad === 404, `${label} answers GET /%00 with 400 or 404 (got ${bad})`);
      check((await getStatus(port, '/')) === 200, `${label} is still serving after GET /%00`);
    } finally {
      await stop(pg.child);
    }
  }
} finally {
  rmSync(workDir, { recursive: true, force: true });
}

if (failures.length > 0) {
  console.error(`\n${failures.length} tarball check(s) failed`);
  process.exit(1);
}
console.log('\nAll tarball checks passed');
