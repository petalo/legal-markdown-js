/**
 * H2: tracking the fields never changes the document. The normal variant is the same,
 * byte for byte, with and without tracking, and the review variant shows the same text
 * with the same Markdown: it only adds the spans.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as cheerio from 'cheerio';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { generateDocxVersions, generateHtml, processLegalMarkdown } from '../../src/index';
import { renderHtmlBody } from '../../src/core/pipeline/html-body';
import { parseMarkdown } from '../../src/core/pipeline/markdown-syntax';
import { htmlGenerator } from '../../src/extensions/generators/html-generator';
import type { LegalMarkdownProcessorOptions } from '../../src/extensions/remark/legal-markdown-processor';
import { runCli } from '../unit/cli/helpers/run-cli-in-process.js';

// What the build of the browser bundle, which the playground loads, defines
vi.stubGlobal('__LEGAL_MARKDOWN_VERSION__', 'test');
const browser = await import('../../src/browser-modern');

const ROOT = path.resolve(import.meta.dirname, '../..');

/** The HTML without its tracking spans, as `cheerio` writes it. */
function withoutSpans(html: string): string {
  const $ = cheerio.load(html, null, false);
  for (let spans = $('.legal-field'); spans.length > 0; spans = $('.legal-field')) {
    spans.first().replaceWith(spans.first().contents());
  }
  // Serialised twice, so that the texts that were apart are written as one
  return cheerio.load($.html(), null, false).html();
}

const serialised = (html: string): string => cheerio.load(html, null, false).html();

type Processor = typeof processLegalMarkdown;

/** What a document gives, or the error it is. */
async function outcome(
  process: Processor,
  input: string,
  options: LegalMarkdownProcessorOptions
): Promise<{ error: string } | Awaited<ReturnType<Processor>>> {
  try {
    return await process(input, options);
  } catch (error) {
    return { error: (error as Error).message };
  }
}

async function expectInvariant(
  input: string,
  options: LegalMarkdownProcessorOptions = {},
  process: Processor = processLegalMarkdown
): Promise<void> {
  const plain = await outcome(process, input, options);
  const tracked = await outcome(process, input, { ...options, enableFieldTracking: true });
  if ('error' in plain || 'error' in tracked) {
    expect(tracked).toEqual(plain);
    return;
  }

  // The normal variant of every output comes from the tree
  const { highlighted: _highlighted, ...data } = tracked.ast.data ?? {};
  expect({ ...tracked.ast, data }).toEqual({ ...plain.ast, data: plain.ast.data ?? {} });
  const normal = renderHtmlBody(plain.ast);
  expect(renderHtmlBody(tracked.ast)).toBe(normal);
  expect(tracked.warnings).toEqual(plain.warnings);
  expect(tracked.unresolvedFields).toEqual(plain.unresolvedFields);

  // And the Markdown next to them
  const markdown = await process(input, {
    ...options,
    enableFieldTracking: true,
    enableFieldTrackingInMarkdown: false,
  });
  expect(markdown.content).toBe(plain.content);

  // The review variant: the same text and the same elements
  const review = renderHtmlBody(tracked.ast, { highlight: true });
  expect(withoutSpans(review)).toBe(withoutSpans(normal));
}

function markdownFiles(dir: string): string[] {
  return fs
    .readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile() && entry.name.endsWith('.md'))
    .map(entry => path.join(entry.parentPath, entry.name))
    .sort();
}

const CORPUS = ['tests/golden/spec', 'tests/golden/snapshots', 'tests/fixtures', 'examples', 'docs']
  .flatMap(dir => markdownFiles(path.join(ROOT, dir)))
  .filter(file => !/[\\/]docs[\\/](audits|archive|api)[\\/]/.test(file));

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => void vi.restoreAllMocks());

describe('every document of the repository', () => {
  it('has a corpus', () => expect(CORPUS.length).toBeGreaterThan(200));

  it.each(CORPUS.map(file => [path.relative(ROOT, file), file]))('%s', async (_name, file) => {
    const input = fs.readFileSync(file, 'utf8');
    const options = { basePath: path.dirname(file) };
    await expectInvariant(input, options);
    await expectInvariant(input, { ...options, noIndent: true, noMixins: true });
    await expectInvariant(input, { ...options, noHeaders: true, noReferences: true });
    if (file.includes(`${path.sep}playground${path.sep}`)) {
      await expectInvariant(input, {}, browser.processLegalMarkdownAsync as Processor);
    }
  });

  it('with nothing to process', async () => {
    const off = { noHeaders: true, noReferences: true, noMixins: true };
    await expectInvariant('---\np: true\n---\nl. A\n\n[x]{p} {{p}} * a', off);
    const { fieldReport } = await processLegalMarkdown('---\np: true\n---\n{{p}}', {
      ...off,
      enableFieldTracking: true,
    });
    expect(fieldReport).toMatchObject({ totalFields: 0, uniqueFields: 1 });
  });
});

/** Inline Markdown; `B` and `E` are where a branch starts and ends. */
const CONTENT = [
  '_a b_',
  '__a b__',
  '*a b*',
  '**a b**',
  '***a b***',
  '_**a** b_',
  '~~a b~~',
  '~a~',
  '`a b`',
  '``a ` b``',
  '[a](https://e.com/x_y_z "t")',
  '[_a_](u)',
  '![a](u.png)',
  '<https://e.com>',
  'https://e.com/a_b',
  'a_b@e.com',
  '<b>a</b>',
  '<!-- a -->',
  '&amp; &copy;&#35; a',
  '\\_a\\_ \\* \\\\ \\&amp;',
  '__________',
  '"a" (b)',
  '{{f}}',
  '_{{f}}_',
  '{{f}}_x_',
  '_x_{{f}}',
  '*{{f}}*x',
  'a{{f}}b',
  '**{{f}}:** {{{m}}}',
  '{{missing}}',
  '{{upper f}}',
  '|k|',
  '_|k|_',
  '[a]{p}',
  '[_a_]{p}',
  '[_a_]{q}b',
  '[^1]',
  'a  \nb',
  'a\n_b_',
];

const BRANCHES: [string, (text: string) => string][] = [
  ['#if', text => `{{#if p}}${text}{{/if}}`],
  ['#if over lines', text => `{{#if p}}\n${text}\n{{/if}}`],
  ['#unless', text => `{{#unless q}}${text}{{/unless}}`],
  ['else', text => `{{#if q}}no{{else}}${text}{{/if}}`],
  ['#each', text => `{{#each items}}{{#if @first}}${text}{{/if}}{{/each}}`],
  ['nested', text => `{{#if p}}{{#if p}}${text}{{/if}}{{/if}}`],
  ['clause', text => `{{#if p}}[${text} c]{p}{{/if}}`],
  ['trackField', text => `{{#trackField "t"}}${text}{{/trackField}}`],
];

const PLACES: [string, (branch: string) => string][] = [
  ['alone', branch => branch],
  ['start of a line', branch => `${branch} after`],
  ['end of a line', branch => `before ${branch}`],
  ['next to letters', branch => `x${branch}y`],
  ['next to emphasis', branch => `_x_${branch}**y**`],
  ['inside emphasis', branch => `*x ${branch} y*`],
  ['inside emphasis, whole', branch => `_${branch}_`],
  ['inside a link', branch => `[x ${branch}](u)`],
  ['two together', branch => `${branch}${branch}`],
  ['heading', branch => `# ${branch} t`],
  ['legal header', branch => `l. ${branch} t`],
  ['legal header, key', branch => `l. |k| ${branch} t`],
  ['item', branch => `- ${branch}\n- y ${branch}`],
  ['numbered item', branch => `1. x\n2. ${branch}`],
  ['quote', branch => `> x\n> ${branch}\n> y`],
  ['cell', branch => `| a | b |\n| --- | --- |\n| ${branch} | y ${branch} |`],
  ['second line', branch => `x\n${branch}\ny`],
];

const FRONTMATTER =
  '---\np: true\nq: false\nf: "v_a_l"\nm: "**mv** _x_"\nitems: [a, b]\n---\n\nl. |k| Key\n\n';

describe('tracked stretches next to Markdown', () => {
  describe.each(BRANCHES)('%s', (_branch, branch) => {
    it.each(PLACES)('%s', async (_place, place) => {
      for (const content of CONTENT) {
        const body = place(branch(content));
        // One definition of the key is enough
        const document = body.startsWith('l. |k|')
          ? FRONTMATTER.replace('l. |k| Key\n\n', '')
          : FRONTMATTER;
        await expectInvariant(`${document}${body}\n\n[^1]: note\n`).catch(error => {
          error.message = `${JSON.stringify(body)}: ${error.message}`;
          throw error;
        });
      }
    });
  });

  it.each([
    '{{#if p}}# Heading{{/if}}',
    '{{#if p}}l. Header{{/if}}',
    '{{#trackField "t"}}l. Header{{/trackField}}',
    '{{#if p}}- item\n- item{{/if}}',
    '{{#if p}}1. item{{/if}}',
    '{{#if p}}> quote{{/if}}',
    '{{#if p}}| a | b |\n| - | - |\n| c | d |{{/if}}',
    '{{#if p}}---{{/if}}',
    'x\n\n{{#if p}}__________{{/if}}',
    '{{#if p}}________{{/if}}____ sign',
    '{{#if p}}<div>\na\n</div>{{/if}}',
    '<div>\n{{#if p}}a{{/if}}\n</div>',
    'x <b title="{{#if p}}a{{/if}}">y</b>',
    '    code {{#if p}}a{{/if}}',
    '[x](https://e.com/{{#if p}}a{{/if}}b)',
    '[x]: https://e.com/{{#if p}}a{{/if}}\n\n[x]',
    '![{{#if p}}a{{/if}}](u.png)',
    '{{#if p}}_a{{/if}}_',
    '*{{#if p}}a* b *{{/if}}c*',
    '**{{#if p}}a** b{{/if}} c',
    '{{#if p}}a\n\n_b_ c\n\n- _d_\n\n# e{{/if}} f',
    'a{{#if p}}\n\n{{/if}}b',
    '|{{#if p}}k{{/if}}| |k{{#if p}}|{{/if}} {{#if p}}|k|{{/if}}|k|',
    'l. {{#if p}}[x]{q}{{/if}}',
    'l. {{#if p}}Title{{/if}}\nll. {{#if p}}_T_{{/if}} rest\ntext',
    '*{{#if p}}a\nl. B{{/if}} c*',
    '&{{#if p}}amp;{{/if}} {{amp}}amp; <{{#if p}}b{{/if}}>',
    '{{#if p}}a{{/if}}@e.com and {{#if p}}x@e.com{{/if}} _y_ {{#if p}}z{{/if}}',
    '{{#if p}}`{{/if}}a`',
    '\\{{#if p}}_a_{{/if}}',
    '[^n]: {{#if p}}_a_{{/if}}\n\nx[^n]',
  ])('%s', body =>
    expectInvariant(FRONTMATTER.replace('q:', 'amp: "&"\nq:') + body).catch(error => {
      throw new Error(`${body}: ${error.message}`);
    })
  );
});

describe('the report of H2', () => {
  const DOC =
    '---\np: true\nitems: [a, b]\n---\n\n{{#if p}}_Italic branch_ and **bold branch**.{{/if}}\n\n' +
    '{{#each items}}{{#if @first}}_First item:_ {{/if}}{{this}} {{/each}}\n';
  let dir: string;
  const read = (name: string): string => fs.readFileSync(path.join(dir, name), 'utf8');

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lm-tracking-'));
    fs.writeFileSync(path.join(dir, 'd.md'), DOC);
  });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  it('CLI: the HTML, the DOCX and the Markdown next to them', async () => {
    const flags = ['--html', '--docx', '--to-markdown', '--title', 'T'];
    expect((await runCli(['d.md', 'a/d.html', ...flags], { dir })).exitCode).toBe(0);
    expect((await runCli(['d.md', 'b/d.html', ...flags, '--highlight'], { dir })).exitCode).toBe(0);
    for (const name of ['d.html', 'd.md']) expect(read(`b/${name}`)).toBe(read(`a/${name}`));
    expect(read('a/d.html')).toContain(
      '<p><em>Italic branch</em> and <strong>bold branch</strong>.</p>'
    );
    expect(read('b/d.HIGHLIGHT.html')).toMatch(
      /<span [^>]*logic\.branch\.1[^>]*><em>Italic branch<\/em> and <strong>bold branch<\/strong>\.<\/span>/
    );
    const [plain, normal, review] = await Promise.all(
      ['a/d.docx', 'b/d.docx', 'b/d.HIGHLIGHT.docx'].map(documentXml)
    );
    expect(normal).toBe(plain);
    expect(review.match(/<w:i\/>/g)).toEqual(plain.match(/<w:i\/>/g));
    expect(review).not.toContain('_Italic');
  });

  it('CLI: a Markdown output, with --highlight and no other format', async () => {
    const plain = await runCli(['d.md', '--stdout'], { dir });
    expect(plain.stdout).toContain('*Italic branch*');
    expect((await runCli(['d.md', '--stdout', '--highlight'], { dir })).stdout).toBe(plain.stdout);
    const tracked = await runCli(['d.md', '--stdout', '--enable-field-tracking'], { dir });
    expect(tracked.stdout).toContain('data-field="logic.branch.1"');
    const both = await runCli(['d.md', '--stdout', '--enable-field-tracking', '--highlight'], {
      dir,
    });
    expect(both.stdout).toBe(tracked.stdout);
  });

  it('library: the wrappers', async () => {
    const normal = await generateHtml(DOC, { title: 'T' });
    expect(normal).toContain('<em>Italic branch</em>');
    const { ast } = await processLegalMarkdown(DOC);
    expect(normal).toContain(renderHtmlBody(ast).split('\n')[0]);
    const { highlighted } = await generateDocxVersions(DOC, path.join(dir, 'x.docx'), {});
    expect(highlighted.length).toBeGreaterThan(0);
    expect(await documentXml('x.docx')).toContain('<w:i/>');
  });

  async function documentXml(name: string): Promise<string> {
    const { default: JSZip } = await import('jszip');
    const zip = await JSZip.loadAsync(fs.readFileSync(path.join(dir, name)));
    return zip.file('word/document.xml')!.async('string');
  }
});

describe('the tracked Markdown', () => {
  it('reads as the same document', async () => {
    for (const body of CONTENT.filter(text => !/^[[<]|\n|\{\{missing|^!/.test(text))) {
      const frontmatter = FRONTMATTER.replace('l. |k| Key\n\n', '');
      const input = `${frontmatter}${BRANCHES[0][1](body)} after`;
      const { content } = await processLegalMarkdown(input, { enableFieldTracking: true });
      const { ast } = await processLegalMarkdown(input);
      expect(withoutSpans(renderHtmlBody(parseMarkdown(content))), content).toBe(
        serialised(renderHtmlBody(ast))
      );
    }
  });

  it('is what the HTML generator reads too', async () => {
    const { content } = await processLegalMarkdown(`${FRONTMATTER}{{#if p}}_a_{{/if}}`, {
      enableFieldTracking: true,
    });
    expect(await htmlGenerator.generateHtml(content)).toMatch(/<span [^>]*><em>a<\/em><\/span>/);
  });
});
