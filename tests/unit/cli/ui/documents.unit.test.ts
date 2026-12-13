/** The documents and stylesheets that `legal-md ui` offers. */
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  documentArgument,
  findDocuments,
  findStylesheets,
} from '../../../../src/cli/ui/documents.js';
import { clearConfigCache, loadConfig } from '../../../../src/config/index.js';

let dir: string;
const write = (name: string, time = 0) => {
  const file = path.join(dir, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, 'x');
  if (time) fs.utimesSync(file, time, time);
  return file;
};

beforeEach(() => {
  dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-docs-')));
  vi.spyOn(process, 'cwd').mockReturnValue(dir);
  clearConfigCache();
});
afterEach(() => {
  vi.restoreAllMocks();
  clearConfigCache();
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('findDocuments', () => {
  it('lists documents newest first, without hidden, archived, processed or output files', async () => {
    fs.writeFileSync(path.join(dir, '.legalmdrc.yaml'), 'paths:\n  output: out\n');
    await loadConfig();
    write('old.md', 1_000_000);
    write('sub/new.txt', 2_000_000);
    write('.hidden.md');
    write('.dir/x.md');
    write('processed/archived.md');
    write('out/result.md');
    write('copy.processed.md');
    write('node_modules/pkg/readme.md');
    write('image.png');

    expect(findDocuments()).toEqual([path.join(dir, 'sub/new.txt'), path.join(dir, 'old.md')]);
  });
});

describe('findStylesheets', () => {
  it('lists the .css files of paths.styles', async () => {
    fs.writeFileSync(path.join(dir, '.legalmdrc.yaml'), 'paths:\n  styles: css\n');
    await loadConfig();
    write('css/b.css');
    write('css/a.css');
    write('css/notes.txt');
    expect(findStylesheets()).toEqual([path.join(dir, 'css/a.css'), path.join(dir, 'css/b.css')]);
  });
});

describe('documentArgument', () => {
  it('is relative to paths.input inside it, absolute outside', async () => {
    fs.writeFileSync(path.join(dir, '.legalmdrc.yaml'), 'paths:\n  input: docs\n');
    await loadConfig();
    expect(documentArgument(path.join(dir, 'docs/a/b.md'))).toBe(path.join('a', 'b.md'));
    expect(documentArgument(path.join(dir, 'other.md'))).toBe(path.join(dir, 'other.md'));
  });
});
