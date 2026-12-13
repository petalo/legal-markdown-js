/**
 * `CliService.plan`, `inspect` and `run`: a run decided before it is done, so
 * that `legal-md ui` shows what will be written and writes exactly that.
 */
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CliService } from '../../../src/cli/service.js';

let dir: string;
const file = (name: string) => path.join(dir, name);
const write = (name: string, content: string) => {
  fs.writeFileSync(file(name), content);
  return file(name);
};
const listing = () => fs.readdirSync(dir).sort();

const ASKING = `---
client: Acme
force_commands: --html --title "Asked" --export-yaml
---

Hello {{client}} and {{missing}}
`;

beforeEach(() => {
  dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-plan-')));
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('CliService.plan', () => {
  it('says what would be written, and where each value comes from, writing nothing', () => {
    const input = write('doc.md', ASKING);
    write('out.docx', 'old');
    const before = listing();

    const plan = new CliService({ docx: true, highlight: false, silent: true }).plan(
      input,
      file('out.md')
    );

    expect(listing()).toEqual(before);
    expect(plan.outputs).toEqual([
      { path: file('out.html'), exists: false },
      { path: file('out.docx'), exists: true },
    ]);
    expect(plan.origins).toMatchObject({
      html: 'document',
      docx: 'given',
      title: 'document',
      highlight: 'given',
      format: 'default',
    });
    expect(plan.origins.pdf).toBeUndefined();
    expect(plan.applied).toEqual(['--html', '--title']);
    expect(plan.ignored).toEqual(['--export-yaml']);
    expect(plan.request?.commands).toMatchObject({ html: true, title: 'Asked' });
  });

  it('still gives the request of the document when it is not honoured', () => {
    const input = write('doc.md', ASKING);
    const plan = new CliService({ docx: true, honorForceCommands: false, silent: true }).plan(
      input,
      file('out.md')
    );
    expect(plan.applied).toEqual([]);
    expect(plan.ignored).toEqual([]);
    expect(plan.files).toEqual([file('out.docx')]);
    expect(plan.request?.commands.html).toBe(true);
  });

  it('refuses a Markdown output that is the source, as the run would', () => {
    const input = write('doc.md', 'Hello\n');
    expect(() => new CliService({ silent: true }).plan(input, input)).toThrow(/overwrite/i);
  });
});

describe('CliService.inspect', () => {
  it('finds the unresolved fields and the files read, writing and printing nothing', async () => {
    write('part.md', 'From the part {{other}}\n');
    const input = write('doc.md', ASKING.replace('Hello', '@import part.md\n\nHello'));
    const service = new CliService({ docx: true, silent: true });
    const plan = service.plan(input, file('out.md'));
    const stderr = vi.spyOn(process.stderr, 'write');
    const before = listing();

    const inspection = await service.inspect(plan);

    expect(listing()).toEqual(before);
    expect(stderr).not.toHaveBeenCalled();
    expect(inspection.unresolvedFields.sort()).toEqual(['missing', 'other']);
    expect(inspection.sources.map(source => source.path)).toEqual([input, file('part.md')]);
  });
});

describe('CliService.run', () => {
  it('runs the plan with the text it read, even if the file changed since', async () => {
    const input = write('doc.md', 'Version one\n');
    const service = new CliService({ html: true, silent: true });
    const plan = service.plan(input, file('out.md'));
    write('doc.md', 'Version two\n');

    const result = await service.run(plan);

    expect(result.files).toEqual(plan.files);
    expect(fs.readFileSync(file('out.html'), 'utf8')).toContain('Version one');
  });

  it('refuses what is not a plan of CliService', async () => {
    const service = new CliService({ silent: true });
    await expect(service.run({} as never)).rejects.toThrow(TypeError);
  });
});
