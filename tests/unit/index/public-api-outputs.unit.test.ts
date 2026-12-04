/**
 * Public API: generateHtml / generateDocx / generateDocxVersions from a
 * Legal Markdown string, with files in a throw-away directory.
 */
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import JSZip from 'jszip';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { generateDocx, generateDocxVersions, generateHtml } from '../../../src/index.js';

const DOC = `---
title: Metadata Title
client: Acme
level-1: "Article %n."
---

l. Parties
{{client}} signs.
`;

let dir: string;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-api-'));
});

afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

const documentXml = async (buffer: Buffer) =>
  (await (await JSZip.loadAsync(buffer)).file('word/document.xml')!.async('string')) ?? '';

describe('generateHtml', () => {
  it('uses the front matter title when no title option is given', async () => {
    const html = await generateHtml(DOC);

    expect(html).toContain('<title>Metadata Title</title>');
    expect(html).toContain('Article 1. Parties');
    expect(html).toContain('Acme');
  });

  it('prefers the title option', async () => {
    const html = await generateHtml(DOC, { title: 'Explicit' });

    expect(html).toContain('<title>Explicit</title>');
  });

  it('adds highlight markup only when asked', async () => {
    const plain = await generateHtml(DOC);
    const highlighted = await generateHtml(DOC, { includeHighlighting: true });

    expect(highlighted).toContain('legal-field');
    expect(highlighted.length).toBeGreaterThan(plain.length);
  });
});

describe('generateDocx', () => {
  it('writes the file, returns the same bytes and renders the document text', async () => {
    const out = path.join(dir, 'doc.docx');
    const buffer = await generateDocx(DOC, out);

    expect(fs.readFileSync(out).equals(buffer)).toBe(true);
    const xml = await documentXml(buffer);
    expect(xml).toContain('Article 1. Parties');
    expect(xml).toContain('Acme');
  });

  it('puts the front matter version in the footer', async () => {
    const out = path.join(dir, 'versioned.docx');
    const zip = await JSZip.loadAsync(
      await generateDocx('---\nversion: 3.2.1\n---\n\nBody\n', out)
    );
    const footers = await Promise.all(
      Object.keys(zip.files)
        .filter(n => n.startsWith('word/footer'))
        .map(n => zip.file(n)!.async('string'))
    );

    expect(footers.join('')).toContain('v3.2.1');
  });
});

describe('generateDocxVersions', () => {
  it('writes a normal and a HIGHLIGHT variant', async () => {
    const out = path.join(dir, 'pair.docx');
    const { normal, highlighted } = await generateDocxVersions(DOC, out);

    expect(fs.existsSync(out)).toBe(true);
    expect(fs.existsSync(path.join(dir, 'pair.HIGHLIGHT.docx'))).toBe(true);
    expect(normal.equals(highlighted)).toBe(false);
  });
});
