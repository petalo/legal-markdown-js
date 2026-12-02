import { describe, expect, it, vi } from 'vitest';
import { formatCliError } from '../../../src/cli/exit-codes';
import { PdfDependencyError } from '../../../src/errors';

vi.mock('../../../src/extensions/generators/pdf-connectors', async () => {
  const { PdfDependencyError: PDE } = await import('../../../src/errors');
  return { resolvePdfConnector: vi.fn().mockRejectedValue(new PDE()) };
});

// Dynamic import AFTER mock is set up to avoid circular init
const { CliService } = await import('../../../src/cli/service');

describe('CliService PDF dependency handling', () => {
  it('throws PdfDependencyError when PDF is requested without Puppeteer', async () => {
    const service = new CliService({ pdf: true });

    await expect(
      (service as any).generateFormattedOutputWithOptions('# Test', 'input.md', 'output.pdf', {
        pdf: true,
      })
    ).rejects.toBeInstanceOf(PdfDependencyError);
  });

  it('reports the cause of the error on one line', () => {
    const error = new PdfDependencyError('Requested PDF connector "weasyprint" is not available.');

    expect(formatCliError(error)).toBe(
      '[error] PIPELINE_ERROR: Requested PDF connector "weasyprint" is not available.'
    );
    expect(formatCliError(new PdfDependencyError('No backend.\n  - one\n  - two'))).toBe(
      '[error] PIPELINE_ERROR: No backend. - one - two'
    );
  });
});
