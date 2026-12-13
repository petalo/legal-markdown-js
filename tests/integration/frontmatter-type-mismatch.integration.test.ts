/**
 * Integration Tests: Frontmatter Type Mismatch Bug (Issue #141)
 *
 * Tests the bug where special object types (Date, RegExp, Error, etc.) were being
 * incorrectly flattened during frontmatter merging, causing the "source always wins"
 * strategy to fail when there were type conflicts.
 */

import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { processLegalMarkdown } from '../../src/index';

async function processWithImport(mainContent: string, importedContent: string) {
  const basePath = fs.mkdtempSync(path.join(os.tmpdir(), 'lm-type-mismatch-'));
  try {
    fs.writeFileSync(path.join(basePath, 'imported.md'), importedContent);
    return await processLegalMarkdown(mainContent, { basePath });
  } finally {
    fs.rmSync(basePath, { recursive: true, force: true });
  }
}

describe('Frontmatter Type Mismatch (Issue #141)', () => {
  describe('Bug Fix: Main Wins Conflicts', () => {
    it('should keep main string when import has different string', async () => {
      const importedContent = `---
title: "Import Title (should lose)"
version: "1.0.0"
---`;

      const mainContent = `---
title: "Main Title"
version: "2.0.0"
---

@import imported.md`;

      const result = await processWithImport(mainContent, importedContent);

      // Main values should win
      expect(result.metadata.title).toBe('Main Title');
      expect(result.metadata.version).toBe('2.0.0');
    });

    it('should keep main value when types differ (string vs number)', async () => {
      const importedContent = `---
count: 100
price: "50.00"
---`;

      const mainContent = `---
count: "200"
price: 75.50
---

@import imported.md`;

      const result = await processWithImport(mainContent, importedContent);

      // Main values should win despite type differences (string/number are compatible)
      expect(result.metadata.count).toBe('200');
      expect(result.metadata.price).toBe(75.50);
    });
  });

  describe('Nested Object Conflicts', () => {
    it('should handle property-level conflicts in nested objects', async () => {
      const importedContent = `---
config:
  level: "high"
  timeout: 5000
  debug: false
---`;

      const mainContent = `---
config:
  level: "low"
  enabled: true
---

@import imported.md`;

      const result = await processWithImport(mainContent, importedContent);

      // Main values win conflicts, the import adds the missing fields
      expect(result.metadata.config.level).toBe('low'); // Main wins
      expect(result.metadata.config.enabled).toBe(true); // From main

      expect(result.metadata.config).toEqual({
        level: 'low',
        enabled: true,
        timeout: 5000,
        debug: false,
      });
    });
  });

  describe('Array Handling', () => {
    it('should treat arrays as atomic values (main wins)', async () => {
      const importedContent = `---
tags: ["import", "test", "demo"]
parties: ["Party A", "Party B", "Party C"]
---`;

      const mainContent = `---
tags: ["main", "production"]
parties: ["Party X", "Party Y"]
---

@import imported.md`;

      const result = await processWithImport(mainContent, importedContent);

      // Main arrays should win completely (not merged element-wise)
      expect(result.metadata.tags).toEqual(['main', 'production']);
      expect(result.metadata.parties).toEqual(['Party X', 'Party Y']);
    });
  });

  describe('Null Handling', () => {
    it('should keep main null value (null is compatible with any type)', async () => {
      const importedContent = `---
expiryDate: "2020-12-31"
optionalField: "some value"
---`;

      const mainContent = `---
expiryDate: null
optionalField: null
---

@import imported.md`;

      const result = await processWithImport(mainContent, importedContent);

      // Main null values should win
      expect(result.metadata.expiryDate).toBeNull();
      expect(result.metadata.optionalField).toBeNull();
    });
  });

  describe('Boolean Type Handling', () => {
    it('should handle boolean vs string conflicts', async () => {
      const importedContent = `---
enabled: true
debug: "false"
---`;

      const mainContent = `---
enabled: "yes"
debug: false
---

@import imported.md`;

      const result = await processWithImport(mainContent, importedContent);

      // Main values win (boolean/string are compatible)
      expect(result.metadata.enabled).toBe('yes');
      expect(result.metadata.debug).toBe(false);
    });
  });
});
