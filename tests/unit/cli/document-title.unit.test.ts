/**
 * @fileoverview T57: the title of HTML, PDF and DOCX is `--title`, then the
 * `title` of the front matter, then the name of the file, always escaped. The
 * CLI, the interactive UI and the library agree.
 */
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import JSZip from 'jszip';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { generateAllFormats } from '../../../src/core/pipeline/index.js';
import { htmlGenerator } from '../../../src/extensions/generators/html-generator.js';
import { InteractiveService } from '../../../src/cli/interactive/service.js';
import type { PdfConnector } from '../../../src/extensions/generators/pdf-connectors/index.js';
import { generateDocx, generateHtml, processLegalMarkdown } from '../../../src/index.js';
import { runCli } from './helpers/run-cli-in-process.js';

const HOSTILE = '</title><script>x</script> & "q"';
const doc = (title?: string) =>
  `---\n${title === undefined ? 'a: 1' : `title: ${title}`}\n---\n\nText.\n`;
const ESCAPED = '<title>&lt;/title&gt;&lt;script&gt;x&lt;/script&gt; &amp; &quot;q&quot;</title>';

let dir: string;
const at = (name: string) => path.join(dir, name);
const write = (name: string, text: string) => fs.writeFileSync(at(name), text);
const titleOf = (html: string) => /<title>[^]*?<\/title>/.exec(html)?.[0];
const docxTitle = async (file: string | Buffer) => {
  const zip = await JSZip.loadAsync(typeof file === 'string' ? fs.readFileSync(file) : file);
  const core = await zip.file('docProps/core.xml')!.async('string');
  return /<dc:title>([^]*?)<\/dc:title>/.exec(core)?.[1];
};

beforeEach(() => {
  dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-t57-title-')));
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

describe('CLI', () => {
  it.each([
    ['--title over the front matter', doc('Services'), ['--title', 'Mine'], 'Mine'],
    ['the front matter', doc('Services'), [], 'Services'],
    ['a number', doc('2025'), [], '2025'],
    ['a date', doc('2025-01-15'), [], '2025-01-15'],
    ['the file name with no title', doc(), [], 'contract'],
    ['the file name with an empty title', doc('""'), [], 'contract'],
    ['the file name with a blank title', doc('"  "'), [], 'contract'],
    ['the file name with a null title', doc('null'), [], 'contract'],
    ['the file name with a mapping', doc('{ a: 1 }'), [], 'contract'],
  ])('HTML and DOCX: %s', async (_name, text, flags, expected) => {
    write('contract.md', text);
    expect((await runCli(['contract.md', '--html', '--docx', ...flags], { dir })).exitCode).toBe(0);
    expect(titleOf(fs.readFileSync(at('contract.html'), 'utf8'))).toBe(
      `<title>${expected}</title>`
    );
    expect(await docxTitle(at('contract.docx'))).toBe(expected);
  });

  it('escapes the title', async () => {
    write('contract.md', doc(`'${HOSTILE}'`));
    await runCli(['contract.md', '--html', '--docx'], { dir });
    expect(fs.readFileSync(at('contract.html'), 'utf8')).toContain(ESCAPED);
    expect(await docxTitle(at('contract.docx'))).toContain('&lt;/title&gt;&lt;script&gt;');
  });

  it('stdin and --stdout, and the name of the output when there is no title', async () => {
    const piped = await runCli(['--stdin', '--html', '--stdout'], { dir, stdin: doc('Piped') });
    expect(titleOf(piped.stdout)).toBe('<title>Piped</title>');
    await runCli(['--stdin', './named.html', '--html'], { dir, stdin: doc() });
    expect(titleOf(fs.readFileSync(at('named.html'), 'utf8'))).toBe('<title>named</title>');
  });

  it('force_commands wins over the title of the same document', async () => {
    write('contract.md', '---\ntitle: T\nforce_commands: --html --title Forced\n---\n\nx\n');
    await runCli(['contract.md'], { dir });
    expect(titleOf(fs.readFileSync(at('contract.html'), 'utf8'))).toBe('<title>Forced</title>');
  });
});

it('the PDF is printed from a page with the same title, in both variants', async () => {
  const pages: (string | undefined)[] = [];
  const pdfConnector: PdfConnector = {
    name: 'recorder',
    isAvailable: async () => true,
    getInfo: async () => ({ name: 'recorder', version: '1' }),
    generatePdf: async html => void pages.push(titleOf(html)),
  };
  const options = { outputDir: dir, baseFilename: 'c', pdf: true, highlight: true, pdfConnector };
  const result = await processLegalMarkdown(doc('Services'));
  await generateAllFormats(result, options);
  await generateAllFormats(result, { ...options, title: 'Mine' });
  expect(pages).toEqual([
    ...Array(2).fill('<title>Services</title>'),
    ...Array(2).fill('<title>Mine</title>'),
  ]);
});

describe('interactive UI', () => {
  const run = async (text: string) => {
    write('contract.md', text);
    const { outputFiles } = await new InteractiveService({
      inputFile: at('contract.md'),
      outputFormats: { html: true, pdf: false, docx: false, markdown: false, metadata: false },
      processingOptions: { debug: false, fieldTracking: false, highlight: false },
      archiveOptions: { enabled: false },
      outputFilename: at('Deal'),
    } as never).processFile(at('contract.md'));
    return titleOf(fs.readFileSync(outputFiles[0], 'utf8'));
  };
  it('the front matter, then the file name', async () => {
    expect(await run(doc('Services'))).toBe('<title>Services</title>');
    expect(await run(doc())).toBe('<title>Deal</title>');
  });
});

describe('library', () => {
  it('generateHtml and generateDocx', async () => {
    expect(titleOf(await generateHtml(doc('2025')))).toBe('<title>2025</title>');
    expect(titleOf(await generateHtml(doc('A'), { title: 'B' }))).toBe('<title>B</title>');
    expect(await generateHtml(doc(`'${HOSTILE}'`))).toContain(ESCAPED);
    expect(titleOf(await generateHtml(doc('""')))).toBe('<title>Legal Document</title>');
    expect(await docxTitle(await generateDocx(doc('2025'), at('o.docx')))).toBe('2025');
  });

  it('the generator object, with the metadata of the result', async () => {
    const { ast, metadata } = await processLegalMarkdown(doc('Services'));
    expect(titleOf(await htmlGenerator.generateHtml(ast, { metadata }))).toBe(
      '<title>Services</title>'
    );
  });
});
