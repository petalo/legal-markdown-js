/** The core where there are no files, as in the browser bundle (see browser-bundle.integration). */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { processLegalMarkdown } from '../../../src/extensions/remark/legal-markdown-processor';
import { generateDocxBuffer } from '../../../src/extensions/generators/docx-browser';
import { logger } from '../../../src/utils/logger';

vi.mock('../../../src/utils/runtime-environment', () => ({ hasFileSystem: () => false }));

afterEach(() => {
  vi.restoreAllMocks();
});

describe('without a file system', () => {
  it('an @import says that it cannot be imported', async () => {
    await expect(processLegalMarkdown('@import other.md\n', {})).rejects.toThrow(
      'document:1: @import other.md: files cannot be imported in the browser'
    );
  });

  it.each([undefined, 'out.json'])('a metadata export is refused (%s)', async exportPath => {
    await expect(
      processLegalMarkdown('Text.\n', { exportMetadata: true, exportFormat: 'json', exportPath })
    ).rejects.toThrow('cannot be written to a file in the browser');
  });

  it('a DOCX leaves out an image that is a file, with a warning on the console', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(process, 'stderr', 'get').mockReturnValue(undefined as never);
    const docx = await generateDocxBuffer('<p>Text <img src="a.png"></p>', '');
    logger.warn('Another');
    expect(docx.size).toBeGreaterThan(1000);
    expect(warn.mock.calls.flat()).toEqual([
      '[WARN] Skipping image: files cannot be read in the browser {"source":"a.png"}',
      '[WARN] Another',
    ]);
  });
});
