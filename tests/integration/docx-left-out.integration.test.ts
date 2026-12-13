/**
 * @fileoverview T72: a logo or a local image that cannot be used is left out of a DOCX
 * with a warning, once for the document and its review variant.
 */
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import JSZip from 'jszip';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { generateDocx, generateDocxVersions } from '../../src/index.js';
import { runCli } from '../unit/cli/helpers/run-cli-in-process.js';
import { makePng } from '../utils/png.js';

let dir: string;
const at = (name: string) => path.join(dir, name);

beforeEach(() => {
  dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-t72-')));
});
afterEach(() => {
  vi.restoreAllMocks();
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('what cannot be used is left out with a warning', () => {
  const drawings = async (name: string, part = 'document') => {
    const zip = await JSZip.loadAsync(fs.readFileSync(at(name)));
    const xml = await zip.file(`word/${part}.xml`)!.async('string');
    return (xml.match(/<w:drawing>/g) ?? []).length;
  };

  it('an image, once, in the CLI', async () => {
    fs.writeFileSync(at('ok.png'), makePng(2, 2));
    fs.mkdirSync(at('folder'));
    fs.writeFileSync(
      at('a.md'),
      'x ![a](gone.png) ![b](gone.png) ![c](folder) ![d](ok.png)\n\n![e](gone.png)\n'
    );
    const run = await runCli(['a.md', '--docx', '--highlight'], { dir });
    expect(run.exitCode).toBe(0);
    expect(run.stderr.match(/\[WARN\] Image "gone\.png" left out: ENOENT/g)).toHaveLength(1);
    expect(run.stderr.match(/\[WARN\] Image "folder" left out: EISDIR/g)).toHaveLength(1);
    expect(run.stderr.match(/left out/g)).toHaveLength(2);
    expect(await drawings('a.docx')).toBe(1);
    expect(await drawings('a.HIGHLIGHT.docx')).toBe(1);
  });

  it.each([
    ['missing', undefined, /Logo "logo\.png" left out: ENOENT/g],
    ['not a PNG', Buffer.alloc(100), /Logo "logo\.png" left out: it is not a PNG/g],
    ['too large', Buffer.concat([makePng(2, 2), Buffer.alloc(500 * 1024)]), /larger than/g],
  ])('a logo: %s', async (_name, bytes, warning) => {
    if (bytes) fs.writeFileSync(at('logo.png'), bytes);
    fs.writeFileSync(at('x.css'), ':root { --logo-filename: logo.png }');
    fs.writeFileSync(at('a.md'), 'Text.\n');
    const run = await runCli(['a.md', '--docx', '--highlight', '--css', 'x.css'], { dir });
    expect(run.exitCode).toBe(0);
    expect(run.stderr.match(warning)).toHaveLength(1);
    expect(await drawings('a.docx', 'header1')).toBe(0);
  });

  it('in the library, and in a template', async () => {
    const lines: string[] = [];
    vi.spyOn(process.stderr, 'write').mockImplementation(chunk => {
      lines.push(String(chunk));
      return true;
    });
    await generateDocxVersions('![a](gone.png)\n', at('a.docx'), {
      basePath: dir,
      footerTemplate: '<p><img src="foot.png"></p>',
    });
    expect(lines.join('').match(/Image "gone\.png" left out/g)).toHaveLength(1);
    expect(lines.join('').match(/Image "foot\.png" left out/g)).toHaveLength(1);
    lines.length = 0;
    await generateDocx('![a](gone.png)\n', at('b.docx'), { basePath: dir });
    expect(lines.join('').match(/Image "gone\.png" left out/g)).toHaveLength(1);
  });

  it('nothing to say of a document with no logo and no images', async () => {
    fs.writeFileSync(at('a.md'), 'Text.\n');
    expect((await runCli(['a.md', '--docx'], { dir })).stderr).not.toContain('[WARN]');
  });
});
