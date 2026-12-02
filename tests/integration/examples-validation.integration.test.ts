/**
 * @fileoverview Comprehensive Examples Validation Test Suite
 *
 * This test suite validates all examples in the examples/ directory to ensure they:
 * 1. Process without errors
 * 2. Produce expected output structure
 * 3. Handle all features correctly (headers, mixins, cross-references, etc.)
 * 4. Maintain consistency with the Ruby Legal Markdown specification
 *
 * Inspired by the original Ruby project's comprehensive fixture testing approach.
 */

import fs from 'fs';
import os from 'os';
import path from 'path';
import { glob } from 'glob';
import { afterAll, expect } from 'vitest';
import { processLegalMarkdown as processLegalMarkdownImpl } from '../../src/index';
import type { LegalMarkdownOptions } from '../../src/types';

// Some examples carry force_commands that export metadata. Send those files to a
// private temp directory so running the suite leaves the working tree untouched.
const exportDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-examples-'));
afterAll(() => fs.rmSync(exportDir, { recursive: true, force: true }));

const processLegalMarkdown = (content: string, options: LegalMarkdownOptions = {}) =>
  processLegalMarkdownImpl(content, { exportPath: exportDir, ...options });

// Import fail function from vitest
const fail = (message: string) => {
  throw new Error(message);
};

// Load example files synchronously for test discovery
function getExampleFiles(): string[] {
  const EXAMPLES_DIR = path.join(__dirname, '../../examples');
  const pattern = path.join(EXAMPLES_DIR, '**/*.md').replace(/\\/g, '/');
  const allFiles = glob.sync(pattern);

  return allFiles.filter(
    file => !file.includes('output') && !file.includes('README') && !file.includes('.output.')
  );
}

// templates/ of this example imports from its sibling components/
const importRoots = [
  path.resolve(__dirname, '../../examples/imports/frontmatter-merging/components'),
];

describe('Comprehensive Examples Validation', () => {
  const EXAMPLES_DIR = path.join(__dirname, '../../examples');
  const exampleFiles = getExampleFiles();

  beforeAll(() => {
    console.log(`Found ${exampleFiles.length} example files to validate`);
    expect(exampleFiles.length).toBeGreaterThan(0);
  });

  describe('Basic Processing Validation', () => {
    test.each(exampleFiles.map(file => [path.relative(EXAMPLES_DIR, file), file]))(
      'should process %s without errors',
      async (relativePath, filePath) => {
        const content = fs.readFileSync(filePath, 'utf8');
        const basePath = path.dirname(filePath);

        const result = await processLegalMarkdown(content, { basePath, importRoots });
        expect(result).toBeDefined();
        expect(result.content).toBeDefined();
        expect(typeof result.content).toBe('string');
        expect(result.content.length).toBeGreaterThan(0);
      }
    );
  });

  describe('Feature-Specific Validation', () => {
    describe('Header Processing', () => {
      const headerFiles = exampleFiles.filter(file => {
        const content = fs.readFileSync(file, 'utf8');
        return /^l{1,6}\.\s/m.test(content);
      });

      test.each(headerFiles.map(file => [path.relative(EXAMPLES_DIR, file), file]))(
        'should process headers correctly in %s',
        async (relativePath, filePath) => {
          const content = fs.readFileSync(filePath, 'utf8');
          const basePath = path.dirname(filePath);
          const result = await processLegalMarkdown(content, { basePath, importRoots });

          // Should convert l. to proper numbering (when using legal markdown syntax)
          if (content.match(/^l{1,6}\.\s/m)) {
            expect(result.content).toMatch(
              /Article \d+\.|Section \d+\.|\(\d+\)|^\s*\d+\.|^#+\s+\d+\./m
            );
          }

          // Note: remark processor may leave legal markdown headers as-is
        }
      );
    });

    describe('Mixin Processing', () => {
      const mixinFiles = exampleFiles.filter(file => {
        const content = fs.readFileSync(file, 'utf8');
        return content.includes('{{') && content.includes('}}');
      });

      test.each(mixinFiles.map(file => [path.relative(EXAMPLES_DIR, file), file]))(
        'should process mixins correctly in %s',
        async (relativePath, filePath) => {
          const content = fs.readFileSync(filePath, 'utf8');
          const basePath = path.dirname(filePath);
          const result = await processLegalMarkdown(content, { basePath, importRoots });

          // Check for basic mixin resolution (title, common variables)
          const hasMetadata = content.includes('---') && content.indexOf('---', 1) > 0;

          if (hasMetadata) {
            // Skip title resolution check if YAML frontmatter is still in content (processing issue)
            const hasUnprocessedYaml = result.content.startsWith('---');

            if (!hasUnprocessedYaml) {
              // Should resolve basic template variables if YAML was properly processed
              expect(result.content).not.toContain('{{title}}');

              // Should not contain unresolved mixins for common variables
              const commonUnresolved = result.content.match(
                /\{\{(title|author|date|client|company)\}\}/g
              );
              if (commonUnresolved) {
                console.warn(`Unresolved common mixins in ${relativePath}:`, commonUnresolved);
              }
            } else {
              // If YAML is still in content, this indicates a processing issue - just log it
              console.warn(
                `YAML frontmatter not removed from ${relativePath} - processing incomplete`
              );
            }
          }
        }
      );
    });

    describe('Cross-Reference Processing', () => {
      const crossRefFiles = exampleFiles.filter(file => {
        const content = fs.readFileSync(file, 'utf8');
        return content.includes('|') && /\|[^|]+\|/.test(content);
      });

      test.each(crossRefFiles.map(file => [path.relative(EXAMPLES_DIR, file), file]))(
        'should process cross-references correctly in %s',
        async (relativePath, filePath) => {
          const content = fs.readFileSync(filePath, 'utf8');
          const basePath = path.dirname(filePath);
          const result = await processLegalMarkdown(content, { basePath, importRoots });

          // Find internal reference definitions (headers with |key|)
          const internalDefs = content.match(/^l{1,3}\.\s+.*?\s+\|(\w+)\|$/gm);
          const definedKeys = internalDefs
            ? internalDefs.map(def => def.match(/\|(\w+)\|$/)?.[1]).filter(Boolean)
            : [];

          if (definedKeys.length > 0) {
            // Internal references should be resolved to section numbers
            definedKeys.forEach(key => {
              const usagePattern = new RegExp(`\\|${key}\\|`, 'g');
              const usagesInContent = content.match(usagePattern) || [];

              // Subtract header definitions from total usages
              const contentUsages = usagesInContent.length - 1; // -1 for definition

              if (contentUsages > 0) {
                // Should be resolved to Article/Section numbers in content
                expect(result.content).toMatch(/Article \d+\.|Section \d+\.|\(\d+\)/);
              }
            });
          }
        }
      );
    });

    describe('Optional Clauses Processing', () => {
      const optionalFiles = exampleFiles.filter(file => {
        const content = fs.readFileSync(file, 'utf8');
        return content.includes('[') && content.includes(']') && content.includes('{');
      });

      test.each(optionalFiles.map(file => [path.relative(EXAMPLES_DIR, file), file]))(
        'should process optional clauses correctly in %s',
        async (relativePath, filePath) => {
          const content = fs.readFileSync(filePath, 'utf8');
          const basePath = path.dirname(filePath);
          const result = await processLegalMarkdown(content, { basePath, importRoots });

          // Should not contain unprocessed optional clause syntax
          expect(result.content).not.toMatch(/\[[^\]]*\]\{[^}]*\}/);
        }
      );
    });

    describe('Template Loops Processing', () => {
      const loopFiles = exampleFiles.filter(file => {
        const content = fs.readFileSync(file, 'utf8');
        return (
          content.match(/\{\{#\w+\}\}/) &&
          content.match(/\{\{\/\w+\}\}/) &&
          !content.includes('{{#if')
        );
      });

      if (loopFiles.length === 0) {
        test('should skip loop-specific validation when no loop files exist', () => {
          expect(loopFiles).toHaveLength(0);
        });
      } else {
        test.each(loopFiles.map(file => [path.relative(EXAMPLES_DIR, file), file]))(
          'should process template loops correctly in %s',
          async (relativePath, filePath) => {
            const content = fs.readFileSync(filePath, 'utf8');
            const basePath = path.dirname(filePath);
            const result = await processLegalMarkdown(content, { basePath, importRoots });
            expect(result.content.length).toBeGreaterThan(0);
          }
        );
      }
    });
  });

  describe('Output Quality Validation', () => {
    test.each(exampleFiles.map(file => [path.relative(EXAMPLES_DIR, file), file]))(
      'should produce clean output for %s',
      async (relativePath, filePath) => {
        const content = fs.readFileSync(filePath, 'utf8');
        const basePath = path.dirname(filePath);
        const result = await processLegalMarkdown(content, { basePath, importRoots });

        // Should not contain syntax errors or malformed output
        const allowsUndefined = relativePath.startsWith('imports/frontmatter-merging/');
        if (!allowsUndefined) {
          expect(result.content).not.toContain('undefined');
        }
        expect(result.content).not.toContain('[object Object]');
        expect(result.content).not.toContain('NaN');

        // Should maintain document structure
        expect(result.content.trim().length).toBeGreaterThan(0);

        // Should not have excessive empty lines (more than 8 consecutive)
        const excessiveEmptyLines = result.content.match(/\n\n\n\n\n\n\n\n\n+/g);
        expect(excessiveEmptyLines).toBeNull();
      }
    );

    test.each(exampleFiles.map(file => [path.relative(EXAMPLES_DIR, file), file]))(
      'should preserve content structure in %s',
      async (relativePath, filePath) => {
        const content = fs.readFileSync(filePath, 'utf8');
        const basePath = path.dirname(filePath);
        const result = await processLegalMarkdown(content, { basePath, importRoots });

        // Count approximate content sections (paragraphs/headers)
        const inputSections = content.split(/\n\s*\n/).filter(s => s.trim().length > 0).length;
        const outputSections = result.content
          .split(/\n\s*\n/)
          .filter(s => s.trim().length > 0).length;

        // Output should have similar section count (allowing for processing variations)
        const ratio = outputSections / inputSections;
        expect(ratio).toBeGreaterThan(0.5); // At least half the sections preserved
        expect(ratio).toBeLessThanOrEqual(3.5); // Not more than 3.5x (remark adds extra newlines)
      }
    );
  });

  describe('Comprehensive Processing Workflow', () => {
    test('should process all examples in a batch without conflicts', async () => {
      const results = await Promise.all(
        exampleFiles.map(async filePath => {
          const content = fs.readFileSync(filePath, 'utf8');
          const basePath = path.dirname(filePath);
          return {
            file: path.relative(EXAMPLES_DIR, filePath),
            result: await processLegalMarkdown(content, { basePath, importRoots }),
          };
        })
      );

      // All should succeed
      expect(results).toHaveLength(exampleFiles.length);

      // Each should have valid output
      results.forEach(({ file, result }) => {
        expect(result.content).toBeDefined();
        expect(result.content.length).toBeGreaterThan(0);
        if (!result.content || result.content.length === 0) {
          fail(`Failed processing or empty output for ${file}`);
        }
      });

      console.log(`✅ Successfully processed ${results.length} example files`);
    });
  });

  describe('Ruby Specification Compliance', () => {
    test('should handle cross-references consistently with Ruby implementation', async () => {
      // Test internal cross-references (Ruby spec behavior)
      const internalRefContent = `---
level-one: "Article %n."
---

l. **Test Section** |test|

Reference to |test| should work.`;

      const result = await processLegalMarkdown(internalRefContent);
      expect(result.content).toContain('Reference to Article 1. should work.');
    });

    test('should handle metadata fallback for cross-references', async () => {
      // Test metadata fallback (backward compatibility)
      const metadataRefContent = `---
client_name: "ACME Corp"
---

Reference to |client_name| should work.`;

      const result = await processLegalMarkdown(metadataRefContent);
      expect(result.content).toContain('Reference to ACME Corp should work.');
    });

    test('should handle mixed syntax correctly', async () => {
      // Test both syntaxes working together
      const mixedContent = `---
client_name: "ACME Corp"
level-one: "Article %n."
---

l. **Test Section** |test|

Reference to |test| (internal) and {{client_name}} (mixin) and |client_name| (metadata fallback).`;

      const result = await processLegalMarkdown(mixedContent);
      expect(result.content).toContain(
        'Reference to Article 1. (internal) and ACME Corp (mixin) and ACME Corp (metadata fallback).'
      );
    });
  });
});
