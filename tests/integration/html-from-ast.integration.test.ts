/**
 * T45: the HTML comes from the tree of the document. Checks of F50 (C77), F26 (S2,
 * points 1 and 2), F64, F74, F76 and F103, through the library and the CLI.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as cheerio from 'cheerio';
import yaml from 'js-yaml';
import JSZip from 'jszip';
import {
  generateDocx,
  generateDocxVersions,
  generateHtml,
  processLegalMarkdown,
} from '../../src/index';
import { generateHighlightPath } from '../../src/utils/file-naming';
import { renderHtmlBody } from '../../src/core/pipeline/html-body';
import { runCli } from '../unit/cli/helpers/run-cli-in-process.js';

let dir: string;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lm-html-'));
});

afterEach(() => {
  vi.restoreAllMocks();
  fs.rmSync(dir, { recursive: true, force: true });
});

const document = (data: Record<string, unknown>, body: string): string =>
  `---\n${yaml.dump(data)}---\n\n${body}\n`;

const VARIANTS = [false, true];

async function body(content: string, includeHighlighting = false) {
  const $ = cheerio.load(await generateHtml(content, { includeHighlighting }));
  return { $, html: $('body').html()! };
}

const markdown = async (content: string, enableFieldTracking = false): Promise<string> =>
  (await processLegalMarkdown(content, { enableFieldTracking })).content;

const oneLine = (text: string): string => text.replace(/\s+/g, ' ').trim();

describe('signature lines (F50)', () => {
  const line = '_'.repeat(20);

  it.each([
    [`By: ${line} Title: ${line}\n`, 2],
    [`Signed:\n\n${line}\n\nName\n`, 1],
    [`Signed:\n${line}\nName\n`, 1],
    [`${line}/${line}`, 2],
    [`- ${line}  \n- **By:** ${line}`, 2],
    [`| A | B |\n| - | - |\n| ${line} | ${line} |`, 2],
    [`> ${line}`, 1],
    [`l. Sign ${line}`, 1],
  ])('C77: %j', async (content, count) => {
    for (const highlight of VARIANTS) {
      const { $, html } = await body(content, highlight);
      const lines = $('span.signature-line');
      expect(lines.map((_, element) => $(element).text()).get()).toEqual(Array(count).fill(line));
      expect(html).not.toMatch(/<hr|<strong>_|<em>/);
    }
  });

  it('rules, short sequences and code are what they were', async () => {
    const { $ } = await body(`***\n\n_________\n\nx _________\n\n\`${line}\`\n\n    ${line}`);
    expect($('hr')).toHaveLength(2);
    expect($('span.signature-line')).toHaveLength(0);
  });

  it('a value is not a signature line', async () => {
    const { $ } = await body(document({ v: line }, 'A {{v}}\n\n{{v}}'));
    expect($('p').last().text()).toBe(line);
    expect($('hr, span.signature-line')).toHaveLength(0);
  });
});

describe('nothing leaves its node (F26, F64)', () => {
  const script = '<script>window.X=1</script>';

  it('S2: the code of a fence, through the CLI', async () => {
    fs.writeFileSync(path.join(dir, 'a.md'), `\`\`\`html\n${script}\n\`\`\`\n`);
    const { stdout, exitCode } = await runCli(['a.md', '--html', '--stdout'], { dir });
    expect(exitCode).toBe(0);
    expect(stdout).not.toContain(script);
    expect(stdout).toContain('&lt;script&gt;window.X=1&lt;/script&gt;');
  });

  it('S2: a value of the frontmatter, through the CLI', async () => {
    const note = '"><script>window.Y=1</script>';
    const data = { note, title: note, description: note };
    fs.writeFileSync(path.join(dir, 'a.md'), document(data, '{{note}}'));
    const { stdout } = await runCli(['a.md', '--html', '--stdout'], { dir });
    expect(stdout).not.toContain('<script>window.Y=1</script>');
  });

  it('every kind of code', async () => {
    const content = `\`${script}\`\n\n    ${script}\n\n~~~x"><b>\n${script}\n~~~`;
    for (const highlight of VARIANTS) {
      const { $ } = await body(content, highlight);
      expect($('script, b')).toHaveLength(0);
      expect($('code').first().text()).toBe(script);
    }
  });

  const PAYLOADS = [
    '</style><img src=x>',
    '</script><img src=x>',
    '</title></textarea><img src=x>',
    '"><img src=x>',
    "'><img src=x>",
    'x onmouseover=y',
    '--><img src=x>',
    '--!><img src=x>',
    '><img src=x>',
    '-><img src=x>',
    '</span></p></body></html><img src=x>',
    '<!-- <img src=x>',
    'a\n\n<img src=x>',
    '`</code><img src=x>',
    '{{{v}}} <img src=x>',
  ];
  const PLACES = [
    '{{v}}',
    '{{{v}}}',
    '**{{v}}** [{{v}}]({{v}} "{{v}}") ![{{v}}]({{v}})',
    '| {{v}} |\n| - |\n| {{v}} |',
    'l. |key| {{v}}\n\n|key| |v|',
    '{{#if v}}{{v}}\n\n- {{v}}{{/if}}',
    '    {{v}}',
    '<div title="{{v}}" class=\'{{v}}\'>{{v}}</div>',
    '<div title="a < b {{v}}">x</div>',
    '<div title={{v}} {{v}}>x</div>',
    '<div {{#if v}}title="{{v}}"{{/if}}>|v|</div>',
    'x <b title="{{v}}">{{v}}</b> <i title={{v}}>y</i>',
    '<!-- {{v}} -->',
    '<!--{{v}}-->',
    'x <!-- a -{{v}} --> y',
    '<style>{{v}}</style>',
    '<script>{{v}}</script>',
    '<textarea>{{v}}</textarea>',
    '<iframe>{{v}}</iframe>',
    '`{{v}}`\n\n```\n{{v}}\n```',
  ];

  describe.each(PLACES)('a value in %j', place => {
    it.each(PAYLOADS)('%j', async v => {
      for (const highlight of VARIANTS) {
        const content = document({ v, title: v, author: v, lang: v, keywords: [v] }, place);
        const html = await generateHtml(content, {
          includeHighlighting: highlight,
          noReferences: false,
        });
        const $ = cheerio.load(html);
        const ours = (place.match(/!\[/g) ?? []).length;
        expect($('img[src="x"]')).toHaveLength(0);
        expect($('img')).toHaveLength(ours);
        expect($('[onmouseover]')).toHaveLength(0);
        expect(html.match(/<html/g)).toHaveLength(1);
        expect(html.match(/<body/g)).toHaveLength(1);
        expect($('head style')).toHaveLength(1);
        // The page is indented, which a blank of the text shows
        expect(oneLine($('title').text())).toBe(oneLine(v));
        expect($('meta[name="author"]').attr('content')).toBe(v);
        // The review variant marks the value, and only there
        if (!highlight) expect(html).not.toMatch(/data-field|legal-field|missing-value/);
      }
    });
  });

  it('a stylesheet cannot leave its element', async () => {
    const cssPath = path.join(dir, 'a.css');
    fs.writeFileSync(cssPath, 'a::after { content: "</style><img src=x>"; }');
    const $ = cheerio.load(await generateHtml('x', { cssPath }));
    expect($('img')).toHaveLength(0);
    expect($('style').text()).toContain('"<\\/style><img src=x>"');
  });

  it('a value in HTML shows as it is', async () => {
    const v = 'a "b" <c>\n\nd & \'e\'';
    const { $ } = await body(document({ v }, '<div title="{{v}}" data-a={{v}}>{{v}}</div>'));
    expect($('div').attr('title')).toBe(v);
    expect($('div').attr('data-a')).toBe(v);
    expect(oneLine($('div').text())).toBe(oneLine(v));
  });
});

describe('one document, with its review markup only for review (F64)', () => {
  const content = document(
    { name: 'Ana', ok: true, items: ['a'], url: 'https://e.com' },
    [
      'l. |key| Title',
      '{{name}} {{missing}} {{upper name}} |key| |name| |nope| [{{name}}]({{url}})',
      '{{#if ok}}One **two**',
      'Three',
      '- {{name}}\n- x{{/if}}',
      '{{#each items}}{{.}}{{/each}}',
      '{{#trackField "t"}}tracked{{/trackField}}',
      '<div>{{name}} {{#if ok}}in{{/if}} |key|</div>',
      '| {{name}} |\n| - |\n| {{missing}} |',
    ].join('\n\n')
  );

  it('the clean variant', async () => {
    const { $, html } = await body(content);
    expect(html).not.toMatch(/data-field|data-logic|legal-field|imported-value|missing-value/);
    expect(html).not.toContain('class="highlight');
    expect($('p').first().text()).toBe('Ana {{missing}} ANA 1. |name| |nope| Ana');
    expect($('span')).toHaveLength(0);
  });

  it('the whole page, through the CLI', async () => {
    fs.writeFileSync(path.join(dir, 'a.md'), content);
    const { exitCode } = await runCli(['a.md', 'out.HTML', '--html', '--highlight'], { dir });
    expect(exitCode).toBe(0);
    const files = fs
      .readdirSync(dir)
      .filter(name => /html$/i.test(name))
      .sort();
    expect(files).toEqual(['out.HIGHLIGHT.html', 'out.html']);
    const [highlight, clean] = files.map(name => fs.readFileSync(path.join(dir, name), 'utf8'));
    expect(clean).not.toMatch(/data-field|legal-field|imported-value|missing-value/);
    expect(highlight).toContain('data-field="name"');
    for (const html of [clean, highlight]) expect(html.match(/<html\b/g)).toHaveLength(1);
  });

  it('both variants have the same text', async () => {
    const [clean, highlight] = await Promise.all(VARIANTS.map(one => body(content, one)));
    const text = ({ $ }: typeof clean): string => oneLine($('body').text());
    expect(text(highlight)).toBe(text(clean));
  });

  it('a branch is marked in each of its blocks, and no further', async () => {
    const { $ } = await body(content, true);
    const branch = $('[data-field="logic.branch.1"]');
    expect(branch.map((_, element) => $(element).text()).get()).toEqual([
      'One two',
      'Three',
      'Ana',
      'x',
    ]);
    expect($('[data-field="t"]').text()).toBe('tracked');
    expect($('div > [data-field="logic.branch.2"]').text()).toBe('in');
    expect($('a span').text()).toBe('Ana');
    expect($('a').attr('href')).toBe('https://e.com');
  });

  it('a branch that HTML or code starts, and that ends elsewhere', async () => {
    for (const text of [
      '<div>{{#if ok}}a\n\nb{{/if}} c</div>\n\nafter',
      '{{#if ok}}a\n\n<div>b{{/if}} c</div>\n\nafter',
      '[x](y{{#if ok}} "t") a{{/if}} b\n\nafter',
      '{{#if ok}}a **b{{/if}} c**\n\nafter',
      'a **b {{#if ok}}c** d{{/if}}\n\nafter',
    ]) {
      const { $ } = await body(document({ ok: true }, text), true);
      expect($('p').last().html()).toBe('after');
      expect($('body').text()).not.toContain('span');
    }
  });

  it('the body of a processed document that is not a template is still HTML', async () => {
    const { $ } = await body('# x');
    expect($('h1').text()).toBe('x');
    const html = await generateHtml('# x\n\n**y**', { yamlOnly: true });
    expect(html).toContain('<strong>y</strong>');
  });
});

describe('underscores (F76)', () => {
  it.each([
    'snake\\_case',
    '\\_draft\\_ and \\_more\\_',
    '**a\\_b** [c\\_d](e) ~~\\_f\\_~~',
    '| a\\_b  |\n| ----- |\n| \\_c\\_ |',
    '> - \\_x\\_',
    'snake_case {{snake_case}} \\_x',
  ])('%j keeps its escapes', async content => {
    expect((await markdown(content)).trim()).toBe(content);
    const { $, html } = await body(content);
    expect(html).not.toContain('<em>');
    expect($('body').text()).not.toContain('\\');
  });

  it('in HTML', async () => {
    const { html } = await body('snake\\_case and \\_draft\\_');
    expect(html).toContain('<p>snake_case and _draft_</p>');
  });

  it('next to a value, a signature line and a reference', async () => {
    const content = document(
      { v: '_v_' },
      'l. |k| a\\_b\n\n\\_a\\_ {{v}} \\_b\\_ |k| __________ \\_c'
    );
    const text = '_a_ _v_ _b_ 1. __________ _c';
    expect((await body(content)).$('p').text()).toBe(text);
    expect((await body(content)).$('h1').text()).toBe('1. a_b');
    expect(await markdown(content)).toContain(
      '\\_a\\_ \\_v\\_ \\_b\\_ 1. <span class="signature-line">__________</span> \\_c'
    );
  });
});

describe('ordinary Markdown is not altered (F103)', () => {
  const constructs = fs.readFileSync(
    path.join(__dirname, '../golden/spec/120-markdown-constructs/input.md'),
    'utf8'
  );

  it('a document with no directives is the same', async () => {
    expect(await markdown(constructs)).toBe(constructs);
    expect(await markdown(constructs, true)).toBe(constructs);
  });

  it('an address in prose is a link that keeps its form', async () => {
    for (const [text, ...addresses] of [
      ['Write to a.b_c@example.com, or to (x@y.org).', 'a.b_c@example.com', 'x@y.org'],
      ['**me@example.com** and mailto:me@example.com', 'me@example.com', 'me@example.com'],
      ['- a@b.co\n- c@d.co, e', 'a@b.co', 'c@d.co'],
      ['> q@q.co', 'q@q.co'],
    ]) {
      const { $ } = await body(text);
      const links = $('a').toArray();
      expect(links.map(link => $(link).attr('href'))).toEqual(addresses.map(a => `mailto:${a}`));
      expect(links.map(link => $(link).text())).toEqual(addresses);
      expect((await markdown(text)).trim()).toBe(text);
      expect((await markdown(text, true)).trim()).toBe(text);
    }
    expect((await body('l. Ask k@l.co now')).$('h1 a').attr('href')).toBe('mailto:k@l.co');
  });

  it('an address in code, in braces, in a value or that is a piece of a text is not a link', async () => {
    for (const text of [
      '`c@d.co`',
      'a\n\n    c@d.co',
      '{e@f.co} and \\{{u@v.co}}',
      'a\\_b@example.com \\_x\\_',
      '{{v}} x{{v}}',
      'me@{{w}}.com {{w}}@x.com {{w}}me@x.com',
      'señor@x.co',
    ]) {
      const content = document({ v: 'q@example.com', w: 'a' }, text);
      expect((await body(content)).$('a')).toHaveLength(0);
      expect(await markdown(content)).not.toMatch(/[<[][^ ]*@|\\@/);
    }
    // `{{{ }}}` says that the value is Markdown: an address in it is as one in the text
    expect((await body(document({ v: 'q@e.co https://e.co' }, '{{{v}}}'))).$('a')).toHaveLength(2);
    const unresolved = await processLegalMarkdown('{{e@f.co}}', { noMixins: true });
    expect(renderHtmlBody(unresolved.ast)).not.toContain('<a');
    expect((await body('[g@h.co](https://x.y)')).$('a')).toHaveLength(1);
    const written = document({ v: 'q@example.com' }, '[{{v}}](mailto:{{v}})');
    const link = (await body(written)).$('a');
    expect([link.attr('href'), link.text()]).toEqual(['mailto:q@example.com', 'q@example.com']);
    expect((await body('<me@example.com>')).$('a').attr('href')).toBe('mailto:me@example.com');
  });

  it('a URL in prose is a link that keeps its form', async () => {
    const content = 'See https://example.com/a_b, (www.example.com) and <https://e.com>.\n';
    expect(await markdown(content)).toBe(content);
    expect((await body(content)).$('a')).toHaveLength(3);
    const field = document({ id: 'a b' }, 'https://example.com/{{id}}/x');
    expect((await body(field)).$('body').text().trim()).toBe('https://example.com/a b/x');
  });

  it('notes have no title nor arrows of their own', async () => {
    const { $ } = await body(constructs);
    expect($('.footnotes').text().trim()).toBe('The footnote text.');
    expect($('sup a').attr('href')).toBe(`#${$('.footnotes li').attr('id')}`);
  });
});

describe('legal headings', () => {
  it('have the class of their level and the nodes of their title', async () => {
    const { $ } = await body('l. A **b** `c`\n\nll. *d*\n\nlllllll. Seven');
    expect($('h1.legal-header-level-1').html()).toBe('1. A <strong>b</strong> <code>c</code>');
    expect($('h2.legal-header-level-2').html()).toBe('1. <em>d</em>');
    expect($('p.legal-header-level-7').text()).toBe('1. Seven');
  });
});

describe('a failure is told once (F74)', () => {
  it.each(['html', 'docx'])('%s', async format => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const bad = 'x\n\n{{nope a}}\n';
    const run = format === 'html' ? generateHtml(bad) : generateDocx(bad, path.join(dir, 'a.docx'));
    await expect(run).rejects.toThrow('document:3: {{nope a}}');
    expect(warn).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
  });

  it('the code and the notes of a DOCX', async () => {
    const content = 'a[^1]\n\n```\n<b>\n```\n\n[^1]: Note.\n';
    const zip = await JSZip.loadAsync(await generateDocx(content, path.join(dir, 'a.docx')));
    const xml = await zip.file('word/document.xml')!.async('string');
    const texts = [...xml.matchAll(/<w:t[^>]*>([^<]*)/g)].map(match => match[1]);
    expect(texts).toEqual(['a', '1', '&lt;b&gt;', 'Note.']);
    expect(xml).toContain('<w:vertAlign w:val="superscript"/>');
  });

  it('both DOCX variants, with an extension in capitals, in two files', async () => {
    const output = path.join(dir, 'out.DOCX');
    const content = document({ name: 'Ana' }, '{{name}}');
    const { normal, highlighted } = await generateDocxVersions(content, output);
    expect(fs.readdirSync(dir).sort()).toEqual(['out.DOCX', 'out.HIGHLIGHT.DOCX']);
    expect(normal.equals(highlighted)).toBe(false);
    expect(generateHighlightPath('a.pdf/out')).toBe('a.pdf/out.HIGHLIGHT');
  });
});
