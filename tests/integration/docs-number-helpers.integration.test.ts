/**
 * F56: every example in docs/helpers/number-helpers.md prints the output the
 * page shows for it.
 */
import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';
import { processLegalMarkdown } from '../../src/extensions/remark/legal-markdown-processor';

const here = path.dirname(fileURLToPath(import.meta.url));
const doc = fs.readFileSync(path.join(here, '../../docs/helpers/number-helpers.md'), 'utf8');

const pairs: Array<{ example: string; output: string }> = [];
const blockRe =
  /### Examples\s+```handlebars\n([\s\S]*?)```\s+### Output\s+```text\n([\s\S]*?)```/g;
for (const m of doc.matchAll(blockRe)) {
  const examples = m[1].trim().split('\n');
  const outputs = m[2].trim().split('\n');
  expect(examples.length).toBe(outputs.length);
  examples.forEach((example, i) => pairs.push({ example, output: outputs[i] }));
}

describe('docs/helpers/number-helpers.md', () => {
  it('has examples', () => {
    expect(pairs.length).toBeGreaterThan(30);
  });
  it.each(pairs)('$example -> $output', async ({ example, output }) => {
    const result = await processLegalMarkdown(example);
    expect(result.content.trim()).toBe(output);
  });
});
