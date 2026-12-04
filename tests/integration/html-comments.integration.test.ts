/**
 * HTML comments survive next to legal headers, in the document and in what it imports.
 */

import { describe, it, expect } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { processLegalMarkdown } from '../../src/index';

async function render(text: string, imported?: string): Promise<string> {
  const basePath = fs.mkdtempSync(path.join(os.tmpdir(), 'html-comments-test-'));
  try {
    if (imported !== undefined) fs.writeFileSync(path.join(basePath, 'imported.md'), imported);
    return (await processLegalMarkdown(text, { basePath })).content;
  } finally {
    fs.rmSync(basePath, { recursive: true, force: true });
  }
}

describe('HTML comments', () => {
  it('are kept next to legal headers', async () => {
    const output = await render(`<!-- Header comment -->
ll. - First Section

Content for first section.

<!-- Middle comment -->
lll. Subsection

<!-- Footer comment -->`);

    expect(output).toContain('<!-- Header comment -->');
    expect(output).toContain('<!-- Middle comment -->');
    expect(output).toContain('<!-- Footer comment -->');
    expect(output).not.toContain('&lt;!--');
    expect(output).toMatch(/^## .*First Section$/m);
    expect(output).toMatch(/^### .*Subsection$/m);
  });

  it('are kept inside a header', async () => {
    const output = await render('ll. - Section <!-- inline comment --> Title\n\nContent here.');
    expect(output).toContain('<!-- inline comment -->');
  });

  it('are kept in imported files', async () => {
    const output = await render(
      '<!-- Direct comment -->\nll. - Direct Section\n\n@import imported.md',
      `<!-- Comment before header -->
ll. - Imported Section
<!-- Comment after header -->

Content from imported file.

<!-- Footer comment -->`
    );

    expect(output).toContain('<!-- Direct comment -->');
    expect(output).toContain('<!-- Comment before header -->');
    expect(output).toContain('<!-- Comment after header -->');
    expect(output).toContain('<!-- Footer comment -->');
    expect(output).toMatch(/^## .*Imported Section$/m);
  });
});
