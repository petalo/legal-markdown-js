import { describe, it, expect } from 'vitest';
import { resolve } from 'node:path';
import * as prettier from 'prettier';

const ROOT = resolve(__dirname, '../../..');

// Legal Markdown samples inside fences must survive prettier untouched (F38).
const SAMPLE = [
  '# Sample',
  '',
  '```markdown',
  'Signature: ' + '_'.repeat(26),
  '',
  'l. Services',
  'll. Scope of Work The Provider agrees to perform professional services as detailed in Schedule A.',
  '```',
  '',
].join('\n');

async function format(relPath: string): Promise<string> {
  const filepath = resolve(ROOT, relPath);
  const options = (await prettier.resolveConfig(filepath)) ?? {};
  return prettier.format(SAMPLE, { ...options, filepath });
}

describe('prettier on docs/**/*.md', () => {
  it('leaves fenced Legal Markdown samples and prose line breaks as written', async () => {
    expect(await format('docs/features/sample.md')).toBe(SAMPLE);
  });
});
