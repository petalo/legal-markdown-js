/**
 * Unit tests for Phase 1: Processing Context Builder
 *
 * Tests the buildProcessingContext function that creates unified processing
 * contexts by parsing YAML, resolving force-commands, and merging options.
 *
 * @module
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  buildProcessingContext,
  mergeMetadata,
  validateProcessingContext,
} from '../../../../src/core/pipeline/context-builder';
import type { ProcessingContext, ProcessingOptions } from '../../../../src/types';

// Mock the parsers
vi.mock('../../../../src/core/parsers/yaml-parser', () => ({
  parseYamlFrontMatter: vi.fn(),
}));

import { parseYamlFrontMatter } from '../../../../src/core/parsers/yaml-parser';

const mockedParseYamlFrontMatter = parseYamlFrontMatter as ReturnType<typeof vi.fn>;

describe('Phase 1: Context Builder', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('buildProcessingContext', () => {
    it('should build basic context without force-commands', async () => {
      const rawContent = `---
title: Test Document
author: John Doe
---
# Test Content`;

      mockedParseYamlFrontMatter.mockReturnValue({
        content: '# Test Content',
        metadata: { title: 'Test Document', author: 'John Doe' },
      });

      const context = await buildProcessingContext(rawContent, { debug: false }, '/test/path');

      expect(context).toMatchObject({
        content: '# Test Content',
        rawContent,
        metadata: { title: 'Test Document', author: 'John Doe' },
        basePath: '/test/path',
      });

      expect(context.options).toMatchObject({
        debug: false,
        basePath: '/test/path',
      });
    });

    const forced = { title: 'Test', force_commands: '--pdf --title "Custom Title" --export-json' };

    it('ignores force-commands unless the caller honours them', async () => {
      mockedParseYamlFrontMatter.mockReturnValue({ content: 'Content', metadata: forced });

      const { options } = await buildProcessingContext('Content', { html: true }, '/test');

      expect(options.html).toBe(true);
      expect(options.pdf).toBeUndefined();
      expect(options.title).toBeUndefined();
    });

    it('applies force-commands, once, when the caller honours them', async () => {
      mockedParseYamlFrontMatter.mockReturnValue({ content: 'Content', metadata: forced });

      const { options } = await buildProcessingContext(
        'Content',
        { html: true, title: 'CLI', honorForceCommands: true },
        '/test'
      );

      expect(options).toMatchObject({
        html: true,
        pdf: true,
        title: 'Custom Title',
        honorForceCommands: false,
      });
      expect(options.exportMetadata).toBeUndefined();
    });

    it('should enable field tracking when highlight is requested', async () => {
      mockedParseYamlFrontMatter.mockReturnValue({
        content: 'Test',
        metadata: {},
      });

      const context = await buildProcessingContext('Test', { highlight: true }, '/test');

      expect(context.options.enableFieldTracking).toBe(true);
      expect(context.options.highlight).toBe(true);
    });

    it('should merge additional metadata when provided', async () => {
      mockedParseYamlFrontMatter.mockReturnValue({
        content: 'Test',
        metadata: { title: 'Original' },
      });

      const context = await buildProcessingContext(
        'Test',
        { additionalMetadata: { author: 'Test Author' } },
        '/test'
      );

      expect(context.metadata).toMatchObject({
        title: 'Original',
        author: 'Test Author',
      });
    });

    it('should handle content without YAML frontmatter', async () => {
      mockedParseYamlFrontMatter.mockReturnValue({
        content: '# Plain Content',
        metadata: null,
      });

      const context = await buildProcessingContext('# Plain Content', {}, '/test');

      expect(context.content).toBe('# Plain Content');
      expect(context.metadata).toEqual({});
    });

    it('should preserve rawContent for archiving purposes', async () => {
      const rawContent = '---\ntitle: Test\n---\nContent';

      mockedParseYamlFrontMatter.mockReturnValue({
        content: 'Content',
        metadata: { title: 'Test' },
      });

      const context = await buildProcessingContext(rawContent, {}, '/test');

      expect(context.rawContent).toBe(rawContent);
      expect(context.content).toBe('Content');
    });
  });

  describe('mergeMetadata', () => {
    it('should merge simple metadata objects', () => {
      const target = { title: 'Original', version: '1.0' };
      const source = { author: 'Test', version: '2.0' };

      const result = mergeMetadata(target, source);

      expect(result).toEqual({
        title: 'Original',
        author: 'Test',
        version: '2.0',
      });
    });

    it('should recursively merge nested objects', () => {
      const target = {
        config: {
          display: 'block',
          font: 'Arial',
        },
      };
      const source = {
        config: {
          color: 'red',
          font: 'Helvetica',
        },
      };

      const result = mergeMetadata(target, source);

      expect(result).toEqual({
        config: {
          display: 'block',
          color: 'red',
          font: 'Helvetica',
        },
      });
    });

    it('should not merge arrays (direct override)', () => {
      const target = { tags: ['original'] };
      const source = { tags: ['new', 'tags'] };

      const result = mergeMetadata(target, source);

      expect(result.tags).toEqual(['new', 'tags']);
    });

    it('should handle empty objects', () => {
      const result1 = mergeMetadata({}, { key: 'value' });
      const result2 = mergeMetadata({ key: 'value' }, {});

      expect(result1).toEqual({ key: 'value' });
      expect(result2).toEqual({ key: 'value' });
    });
  });

  describe('validateProcessingContext', () => {
    it('should validate a correct processing context', () => {
      const validContext: ProcessingContext = {
        content: 'Test',
        rawContent: 'Test',
        metadata: {},
        options: {},
        basePath: '/test',
      };

      expect(() => validateProcessingContext(validContext)).not.toThrow();
    });

    it('should throw on null or undefined context', () => {
      expect(() => validateProcessingContext(null as any)).toThrow('null or undefined');
      expect(() => validateProcessingContext(undefined as any)).toThrow('null or undefined');
    });

    it('should throw on invalid content type', () => {
      const invalidContext: any = {
        content: 123, // Should be string
        rawContent: 'Test',
        metadata: {},
        options: {},
        basePath: '/test',
      };

      expect(() => validateProcessingContext(invalidContext)).toThrow('content must be a string');
    });

    it('should throw on invalid metadata type', () => {
      const invalidContext: any = {
        content: 'Test',
        rawContent: 'Test',
        metadata: 'not-an-object', // Should be object
        options: {},
        basePath: '/test',
      };

      expect(() => validateProcessingContext(invalidContext)).toThrow('metadata must be an object');
    });

    it('should throw on invalid options type', () => {
      const invalidContext: any = {
        content: 'Test',
        rawContent: 'Test',
        metadata: {},
        options: null, // Should be object
        basePath: '/test',
      };

      expect(() => validateProcessingContext(invalidContext)).toThrow('options must be an object');
    });

    it('should throw on invalid basePath type', () => {
      const invalidContext: any = {
        content: 'Test',
        rawContent: 'Test',
        metadata: {},
        options: {},
        basePath: 123, // Should be string
      };

      expect(() => validateProcessingContext(invalidContext)).toThrow('basePath must be a string');
    });
  });

  describe('Integration with force-commands', () => {
    it('should correctly apply force-commands precedence', async () => {
      const rawContent = `---
title: Test
force_commands: '--pdf'
---
Content`;

      mockedParseYamlFrontMatter.mockReturnValue({
        content: 'Content',
        metadata: { title: 'Test', force_commands: '--pdf' },
      });

      const context = await buildProcessingContext(
        rawContent,
        { html: true, pdf: false, honorForceCommands: true }, // CLI says no PDF
        '/test'
      );

      expect(context.options).toMatchObject({ html: true, pdf: true });
    });
  });
});
