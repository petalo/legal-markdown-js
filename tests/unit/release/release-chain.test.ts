/**
 * Release chain: workflows, install script and release-asset verification.
 *
 * These tests read the real workflow files and run the real shell scripts
 * against stub `curl`, `uname` and `gh` binaries placed first on PATH, so the
 * behaviour is checked without touching the network or the system.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import * as yaml from 'js-yaml';

const root = path.resolve(__dirname, '../../..');
const workflowsDir = path.join(root, '.github/workflows');

type Step = {
  name?: string;
  uses?: string;
  run?: string;
  env?: Record<string, unknown>;
};
type Job = {
  permissions?: Record<string, string>;
  env?: Record<string, unknown>;
  steps?: Step[];
  needs?: string | string[];
};
type Workflow = {
  on: Record<string, unknown>;
  permissions?: Record<string, string>;
  env?: Record<string, unknown>;
  jobs: Record<string, Job>;
};

const workflowFiles = fs.readdirSync(workflowsDir).filter(f => f.endsWith('.yml'));
const load = (file: string): Workflow =>
  yaml.load(fs.readFileSync(path.join(workflowsDir, file), 'utf8')) as Workflow;

describe('workflows: supply chain (F78, F102)', () => {
  it('pins every action to a 40-character commit SHA', () => {
    const offenders: string[] = [];
    for (const file of workflowFiles) {
      const text = fs.readFileSync(path.join(workflowsDir, file), 'utf8');
      for (const m of text.matchAll(/^\s*-?\s*uses:\s*(\S+)/gm)) {
        if (!/@[0-9a-f]{40}$/.test(m[1])) offenders.push(`${file}: ${m[1]}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('declares permissions at workflow level and on every job of release.yml', () => {
    for (const file of workflowFiles) {
      expect(load(file).permissions, `${file} top-level permissions`).toBeDefined();
    }
    const wf = load('release.yml');
    for (const [name, job] of Object.entries(wf.jobs)) {
      expect(job.permissions, `release.yml job ${name}`).toBeDefined();
    }
  });

  it('never exposes NPM_TOKEN to a job that installs dependencies', () => {
    for (const file of workflowFiles) {
      const wf = load(file);
      const text = fs.readFileSync(path.join(workflowsDir, file), 'utf8');
      // Trusted publishing replaces the long-lived token everywhere.
      expect(text, file).not.toMatch(/NPM_TOKEN|NODE_AUTH_TOKEN/);
      expect(JSON.stringify(wf.env ?? {}), file).not.toMatch(/NPM_TOKEN/);
    }
  });

  it('installs dependencies with --ignore-scripts in the release workflow', () => {
    const wf = load('release.yml');
    const installs = Object.values(wf.jobs)
      .flatMap(j => j.steps ?? [])
      .map(s => s.run ?? '')
      .filter(r => /npm ci/.test(r));
    expect(installs.length).toBeGreaterThan(0);
    for (const r of installs) expect(r).toMatch(/npm ci --ignore-scripts/);
  });

  it('publishes to npm with trusted publishing and provenance', () => {
    const wf = load('release.yml');
    const job = Object.values(wf.jobs).find(j =>
      (j.steps ?? []).some(s => /semantic-release/.test(s.run ?? ''))
    );
    expect(job).toBeDefined();
    expect(job!.permissions?.['id-token']).toBe('write');
    const step = job!.steps!.find(s => /semantic-release/.test(s.run ?? ''))!;
    expect(String(step.env?.NPM_CONFIG_PROVENANCE)).toBe('true');
  });

  it('has no `|| echo` that swallows a security step in ci.yml', () => {
    const wf = load('ci.yml');
    const runs = (wf.jobs.security.steps ?? []).map(s => s.run ?? '').join('\n');
    expect(runs).not.toMatch(/\|\|/);
    const text = fs.readFileSync(path.join(workflowsDir, 'ci.yml'), 'utf8');
    expect(text).not.toMatch(/audit-ci/);
  });

  it('runs a single production audit step that can fail', () => {
    const wf = load('ci.yml');
    const audits = Object.values(wf.jobs)
      .flatMap(j => j.steps ?? [])
      .filter(s => /npm audit/.test(s.run ?? ''));
    expect(audits).toHaveLength(1);
    expect(audits[0].run!.trim()).toBe('npm audit --audit-level high --omit=dev');
  });
});

describe('workflows: binaries ship from the release run (F72)', () => {
  it('does not depend on a `release: created` event', () => {
    const wf = load('release.yml');
    expect(Object.keys(wf.on)).not.toContain('release');
  });

  it('builds the binaries and verifies the uploaded assets in the same workflow', () => {
    const text = fs.readFileSync(path.join(workflowsDir, 'release.yml'), 'utf8');
    expect(text).toMatch(/build:binaries/);
    expect(text).toMatch(/SHA256SUMS/);
    expect(text).toMatch(/scripts\/verify-release-assets\.sh/);
  });

  it('builds the binaries with the same script as the macOS CI job (F72 follow-up)', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    // build:binary needs dist/legal-markdown-browser.js, produced by build:vite.
    expect(pkg.scripts['build:binaries']).toMatch(
      /^npm run build:vite && npm run build:binary:all$/
    );
    const stepRun = (file: string, job: string) =>
      (load(file).jobs[job].steps ?? [])
        .map(s => s.run ?? '')
        .filter(r => /build:binar/.test(r))
        .map(r => r.split('\n')[0].trim());
    expect(stepRun('release.yml', 'binaries')).toEqual(['npm run build:binaries']);
    expect(stepRun('ci.yml', 'binary')).toEqual(['npm run build:binaries']);
  });

  it('no longer builds or uploads the zip packages', () => {
    const text = fs.readFileSync(path.join(workflowsDir, 'release.yml'), 'utf8');
    expect(text).not.toMatch(/build:packages|\.zip|release-info|upload-release-asset/);
    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    expect(pkg.scripts['build:packages']).toBeUndefined();
    for (const f of [
      'scripts/build-packages.cjs',
      'scripts/install-from-npm-osx.sh',
      'src/web/standalone.html',
    ]) {
      expect(fs.existsSync(path.join(root, f)), f).toBe(false);
    }
  });
});

/** Creates a directory of stub executables and returns an env that uses it. */
function makeStubs(dir: string, scripts: Record<string, string>): NodeJS.ProcessEnv {
  const bin = path.join(dir, 'stub-bin');
  fs.mkdirSync(bin, { recursive: true });
  for (const [name, body] of Object.entries(scripts)) {
    const p = path.join(bin, name);
    fs.writeFileSync(p, `#!/bin/sh\n${body}\n`);
    fs.chmodSync(p, 0o755);
  }
  return { ...process.env, PATH: `${bin}:${process.env.PATH}` };
}

describe('scripts/verify-release-assets.sh (F72)', () => {
  let dir: string;
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-verify-'));
  });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  const run = (assets: string[]) => {
    const env = makeStubs(dir, { gh: 'printf "%s\\n" $FAKE_ASSETS' });
    env.FAKE_ASSETS = assets.join(' ');
    return spawnSync('sh', [path.join(root, 'scripts/verify-release-assets.sh'), 'v9.9.9'], {
      env,
      encoding: 'utf8',
    });
  };

  const all = ['legal-md-macos-arm64', 'legal-md-macos-x64', 'install.sh', 'SHA256SUMS'];

  it('passes when the release has both binaries, install.sh and SHA256SUMS', () => {
    expect(run(all).status).toBe(0);
  });

  it('fails and names the missing asset', () => {
    const r = run(all.filter(a => a !== 'legal-md-macos-x64'));
    expect(r.status).not.toBe(0);
    expect(r.stderr).toContain('legal-md-macos-x64');
  });

  it('fails when SHA256SUMS is missing', () => {
    const r = run(all.filter(a => a !== 'SHA256SUMS'));
    expect(r.status).not.toBe(0);
    expect(r.stderr).toContain('SHA256SUMS');
  });
});

describe('scripts/install.sh (F79)', () => {
  let dir: string;
  let fixtures: string;
  let dest: string;
  const payload = '#!/bin/sh\necho legal-md fake binary\n';
  const sha = (s: string) => crypto.createHash('sha256').update(s).digest('hex');

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-install-'));
    fixtures = path.join(dir, 'release');
    dest = path.join(dir, 'dest');
    fs.mkdirSync(fixtures);
    fs.mkdirSync(dest);
    fs.writeFileSync(path.join(fixtures, 'legal-md-macos-arm64'), payload);
  });
  afterEach(() => {
    fs.chmodSync(dest, 0o755);
    fs.rmSync(dir, { recursive: true, force: true });
  });

  const writeSums = (hash: string) =>
    fs.writeFileSync(
      path.join(fixtures, 'SHA256SUMS'),
      `${hash}  legal-md-macos-arm64\n${'0'.repeat(64)}  legal-md-macos-x64\n`
    );

  const run = (extraEnv: Record<string, string> = {}) => {
    const env = makeStubs(dir, {
      uname: 'if [ "$1" = "-m" ]; then echo arm64; else echo Darwin; fi',
      // Minimal curl: `curl -fsSL URL -o FILE` copies <fixtures>/<basename URL>.
      curl: `url=; out=
while [ $# -gt 0 ]; do
  case "$1" in -o) out=$2; shift 2;; -*) shift;; *) url=$1; shift;; esac
done
src="$FIXTURES/$(basename "$url")"
[ -f "$src" ] || { echo "404 $url" >&2; exit 22; }
cp "$src" "$out"`,
    });
    Object.assign(env, { FIXTURES: fixtures, INSTALL_DIR: dest, ...extraEnv });
    return spawnSync('sh', [path.join(root, 'scripts/install.sh')], { env, encoding: 'utf8' });
  };

  it('installs the binary when its hash matches SHA256SUMS', () => {
    writeSums(sha(payload));
    const r = run();
    expect(r.status, r.stderr).toBe(0);
    expect(fs.readFileSync(path.join(dest, 'legal-md'), 'utf8')).toBe(payload);
    expect(fs.statSync(path.join(dest, 'legal-md')).mode & 0o111).not.toBe(0);
  });

  it('aborts and installs nothing when the hash does not match', () => {
    writeSums(sha('something else'));
    const r = run();
    expect(r.status).not.toBe(0);
    expect(r.stderr).toMatch(/checksum/i);
    expect(fs.existsSync(path.join(dest, 'legal-md'))).toBe(false);
  });

  it('aborts when SHA256SUMS cannot be downloaded', () => {
    const r = run();
    expect(r.status).not.toBe(0);
    expect(fs.existsSync(path.join(dest, 'legal-md'))).toBe(false);
  });

  it('does not use a fixed shared temp path and cleans its own temp dir', () => {
    const text = fs.readFileSync(path.join(root, 'scripts/install.sh'), 'utf8');
    expect(text).not.toMatch(/\/tmp\/\$\{?BINARY_NAME|"\/tmp\/legal-md"/);
    expect(text).toMatch(/mktemp -d/);
    writeSums(sha(payload));
    const tmp = path.join(dir, 'tmp');
    fs.mkdirSync(tmp);
    const r = run({ TMPDIR: tmp });
    expect(r.status, r.stderr).toBe(0);
    expect(fs.readdirSync(tmp)).toEqual([]);
  });

  it.skipIf(process.getuid?.() === 0)(
    'explains the alternative when the destination is not writable',
    () => {
      writeSums(sha(payload));
      fs.chmodSync(dest, 0o555);
      const r = run();
      expect(r.status).not.toBe(0);
      expect(r.stderr).toContain(dest);
      expect(r.stderr).toMatch(/sudo/);
      expect(r.stderr).toMatch(/INSTALL_DIR/);
      expect(r.stderr).not.toMatch(/mv:/);
    }
  );
});
