/**
 * @fileoverview F2 / F3 / F81: PDF rendering must not share, leak or litter.
 *
 * - concurrent renders in one directory never swap content (F2)
 * - `--html --stdout` never touches a file next to the source (F3)
 * - while a render runs, no copy of the document is readable by other users (F81)
 */

import { execFile } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { promisify } from 'util';
import { generatePdf } from '../../src';
import { PdfGenerator } from '../../src/extensions/generators/pdf-generator';
import { getBestCliPath } from '../utils/cli-paths.js';

const execFileAsync = promisify(execFile);
// Specific enough not to pick up the temp dirs of unrelated programs or other test runs
const PREFIX = 'legal-md-render-';

/** The /Title of a PDF; Chrome stores the <title> of the page there. */
function pdfTitle(file: string): string | undefined {
  const raw = fs.readFileSync(file).toString('latin1');
  return /\/Title \(([^)]*)\)/.exec(raw)?.[1];
}

/**
 * Run each test with a TMPDIR of its own. The code under test (and the CLI
 * child processes, which inherit the environment) then creates its private
 * render directories there, so assertions about "what exists in the temp dir"
 * cannot see renders started by other programs, test files or workers that
 * share the machine's real temp directory.
 */
function useOwnTmpdir(): void {
  const KEYS = ['TMPDIR', 'TEMP', 'TMP'] as const;
  const saved: Partial<Record<(typeof KEYS)[number], string | undefined>> = {};
  let ownTmp: string;

  beforeEach(() => {
    ownTmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-t10-tmp-')));
    for (const key of KEYS) {
      saved[key] = process.env[key];
      process.env[key] = ownTmp;
    }
    // os.tmpdir() reads the environment on every call; fail loudly if that ever changes
    expect(os.tmpdir()).toBe(ownTmp);
  });

  afterEach(() => {
    for (const key of KEYS) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
    fs.rmSync(ownTmp, { recursive: true, force: true });
  });
}

function privateTempDirs(): Set<string> {
  return new Set(fs.readdirSync(os.tmpdir()).filter(name => name.startsWith(PREFIX)));
}

describe('E2E: PDF temp files', () => {
  let workDir: string;
  let previousCwd: string;

  useOwnTmpdir();

  beforeEach(() => {
    previousCwd = process.cwd();
    workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-t10-work-'));
    process.chdir(workDir);
  });

  afterEach(() => {
    process.chdir(previousCwd);
    fs.rmSync(workDir, { recursive: true, force: true });
  });

  it('keeps concurrent generatePdf calls apart and leaves nothing in the cwd (F2 C12, P1)', async () => {
    const ids = [1, 2, 3, 4];
    await Promise.all(
      ids.map(n =>
        generatePdf(`# Doc ${n}\n\nMarker api${n}\n`, `./api${n}.pdf`, {
          title: `api${n}`,
        } as never)
      )
    );

    for (const n of ids) {
      expect(pdfTitle(path.join(workDir, `api${n}.pdf`))).toBe(`api${n}`);
    }
    expect(fs.readdirSync(workDir).filter(f => !f.endsWith('.pdf'))).toEqual([]);
  }, 120000);

  it('keeps concurrent generatePdfFromHtml calls apart (F2 C12)', async () => {
    const generator = new PdfGenerator();
    const ids = [1, 2, 3, 4];
    await Promise.all(
      ids.map(n =>
        generator.generatePdfFromHtml(
          `<html><head><title>html${n}</title></head><body><p>Marker html${n}</p></body></html>`,
          path.join(workDir, `html${n}.pdf`)
        )
      )
    );

    for (const n of ids) {
      expect(pdfTitle(path.join(workDir, `html${n}.pdf`))).toBe(`html${n}`);
    }
    expect(fs.existsSync(path.join(workDir, '.temp'))).toBe(false);
  }, 120000);

  it('keeps six parallel CLI renders apart (F2 P1)', async () => {
    const cli = getBestCliPath();
    for (let i = 1; i <= 6; i++) {
      fs.writeFileSync(
        path.join(workDir, `doc${i}.md`),
        `---\ntitle: doc${i}\n---\n# Document ${i}\n\nUnique body marker doc${i}\n`
      );
    }
    await Promise.all(
      [1, 2, 3, 4, 5, 6].map(i =>
        execFileAsync('node', [cli, `doc${i}.md`, '--pdf'], { cwd: workDir })
      )
    );
    for (let i = 1; i <= 6; i++) {
      expect(pdfTitle(path.join(workDir, `doc${i}.pdf`))).toBe(`doc${i}`);
    }
    expect(fs.existsSync(path.join(workDir, '.temp'))).toBe(false);
  }, 180000);

  it('never has a document copy readable by others while rendering, and removes it after (F81)', async () => {
    const before = privateTempDirs();
    const seen: { file: string; mode: number }[] = [];
    const dirModes: number[] = [];

    const poll = setInterval(() => {
      for (const name of privateTempDirs()) {
        if (before.has(name)) continue;
        const dir = path.join(os.tmpdir(), name);
        try {
          dirModes.push(fs.statSync(dir).mode & 0o777);
          for (const entry of fs.readdirSync(dir)) {
            const file = path.join(dir, entry);
            const stat = fs.statSync(file);
            if (stat.isFile()) seen.push({ file, mode: stat.mode & 0o777 });
          }
        } catch {
          /* removed between listing and stat */
        }
      }
    }, 2);

    try {
      await generatePdf('# Secret contract\n\nconfidential-marker\n', './secret.pdf', {
        title: 'secret',
      } as never);
    } finally {
      clearInterval(poll);
    }

    expect(seen.length).toBeGreaterThan(0);
    expect(dirModes.length).toBeGreaterThan(0);
    for (const mode of dirModes) expect(mode).toBe(0o700);
    for (const { mode } of seen) expect(mode & 0o077).toBe(0);
    // nothing of this run is left behind
    const leftover = [...privateTempDirs()].filter(name => !before.has(name));
    expect(leftover).toEqual([]);
  }, 120000);
});

describe('E2E: --html --stdout does not touch files (F3)', () => {
  let dir: string;
  const cli = getBestCliPath();

  useOwnTmpdir();

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-t10-stdout-'));
  });
  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('keeps a hand-written index.html next to index.md (P3)', async () => {
    fs.writeFileSync(path.join(dir, 'index.md'), '---\ntitle: X\n---\n# Hi\n\nbody\n');
    fs.writeFileSync(path.join(dir, 'index.html'), '<html>HAND WRITTEN PAGE</html>\n');

    const { stdout } = await execFileAsync('node', [cli, 'index.md', '--html', '--stdout'], {
      cwd: dir,
    });

    expect(stdout).toContain('<h1');
    expect(stdout).not.toContain('HAND WRITTEN PAGE');
    expect(fs.readFileSync(path.join(dir, 'index.html'), 'utf8')).toBe(
      '<html>HAND WRITTEN PAGE</html>\n'
    );
  });

  it('keeps a.html when previewing a.md (C2)', async () => {
    fs.writeFileSync(path.join(dir, 'a.md'), '# A\n\ntext\n');
    fs.writeFileSync(path.join(dir, 'a.html'), 'KEEP\n');

    await execFileAsync('node', [cli, 'a.md', '--html', '--stdout'], { cwd: dir });

    expect(fs.readFileSync(path.join(dir, 'a.html'), 'utf8')).toBe('KEEP\n');
  });

  it('creates no file when there was none, with and without --highlight', async () => {
    fs.writeFileSync(path.join(dir, 'a.md'), '# A\n\ntext\n');

    await execFileAsync('node', [cli, 'a.md', '--html', '--stdout'], { cwd: dir });
    await execFileAsync('node', [cli, 'a.md', '--html', '--highlight', '--stdout'], { cwd: dir });

    expect(fs.readdirSync(dir)).toEqual(['a.md']);
  });

  it('serves piped input to stdout without leaving files anywhere (stdin path)', async () => {
    const before = privateTempDirs();
    const child = execFileAsync('node', [cli, '--stdin', '--html', '--stdout'], { cwd: dir });
    child.child.stdin!.end('# Piped\n\nbody\n');
    const { stdout } = await child;

    expect(stdout).toContain('Piped');
    expect(fs.readdirSync(dir)).toEqual([]);
    expect([...privateTempDirs()].filter(name => !before.has(name))).toEqual([]);
  });
});
