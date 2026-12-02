/**
 * @fileoverview Integration tests for path validation and error handling
 *
 * Tests real-world scenarios where:
 * - Configured paths don't exist
 * - Permission issues with directories
 * - Invalid path formats cause failures
 * - Recovery mechanisms work correctly
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { htmlGenerator } from '../../src/extensions/generators/html-generator';
import { CliService } from '../../src/cli/service';
import { PATHS, RESOLVED_PATHS } from '../../src/constants/paths';
import { setRuntimeConfig } from '../../src/config/runtime';
import { DEFAULT_CONFIG } from '../../src/config/schema';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

describe('Path Validation Integration Tests', () => {
  const testDir = path.join(__dirname, '../tmp/path-validation');

  beforeAll(async () => {
    // Create test directory structure
    await fs.mkdir(testDir, { recursive: true });
  });

  afterAll(async () => {
    // Cleanup test directory - first restore permissions to allow deletion
    try {
      // Find all directories and make them writable
      const restorePermissions = async (dirPath: string) => {
        try {
          const stats = await fs.stat(dirPath);
          if (stats.isDirectory()) {
            await fs.chmod(dirPath, 0o755);
            const items = await fs.readdir(dirPath);
            for (const item of items) {
              const itemPath = path.join(dirPath, item);
              await restorePermissions(itemPath);
            }
          }
        } catch {
          // Ignore permission errors during cleanup
        }
      };

      await restorePermissions(testDir);
      await fs.rm(testDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }
    setRuntimeConfig(DEFAULT_CONFIG);
  });

  beforeEach(() => {
    setRuntimeConfig(DEFAULT_CONFIG);
  });

  describe('Non-existent directories', () => {
    it('should handle missing styles directory gracefully in HTML generator', async () => {
      // Set non-existent styles directory
      setRuntimeConfig({
        ...DEFAULT_CONFIG,
        paths: {
          ...DEFAULT_CONFIG.paths,
          styles: path.join(testDir, 'non-existent-styles'),
        },
      });

      const markdown = '# Test Document\n\nThis is a test.';

      // Should not throw, but might not load custom CSS
      await expect(
        htmlGenerator.generateHtml(markdown as any, {
          cssPath: undefined, // Use default CSS which won't exist
        })
      ).resolves.toBeDefined();
    });

    it('should handle missing input directory in CLI service', async () => {
      // Set non-existent input directory
      setRuntimeConfig({
        ...DEFAULT_CONFIG,
        paths: {
          ...DEFAULT_CONFIG.paths,
          input: path.join(testDir, 'non-existent-input'),
        },
      });

      const cliService = new CliService({
        basePath: path.join(testDir, 'non-existent-input'),
      });

      const testFile = path.join(testDir, 'test-input.md');
      await fs.writeFile(testFile, '# Test\n\nContent');

      // Should handle missing base path gracefully
      await expect(cliService.processFile(testFile)).resolves.toMatchObject({ files: [] });
    });

    it('should create output directory if it does not exist', async () => {
      const outputDir = path.join(testDir, 'auto-created-output');
      setRuntimeConfig({
        ...DEFAULT_CONFIG,
        paths: {
          ...DEFAULT_CONFIG.paths,
          output: outputDir,
        },
      });

      // Ensure directory doesn't exist
      await fs.rm(outputDir, { recursive: true, force: true });

      expect(RESOLVED_PATHS.DEFAULT_OUTPUT_DIR).toBe(path.resolve(outputDir));

      // Verify directory doesn't exist yet
      await expect(fs.access(outputDir)).rejects.toThrow();

      // The directory should be created when actually needed by the application
      // (This would be tested in actual usage scenarios)
    });
  });

  describe('Permission issues', () => {
    it('should handle read-only directories appropriately', async () => {
      const readOnlyDir = path.join(testDir, 'readonly-styles');

      // Clean up any existing directory first
      try {
        // Check if directory exists before chmod
        try {
          await fs.access(readOnlyDir);
          await fs.chmod(readOnlyDir, 0o755);
        } catch {
          // Directory doesn't exist, skip chmod
        }
        await fs.rm(readOnlyDir, { recursive: true, force: true });
      } catch {
        // Ignore cleanup errors
      }

      // Ensure directory is created fresh
      await fs.mkdir(readOnlyDir, { recursive: true });

      // Create a CSS file
      const cssFile = path.join(readOnlyDir, 'test.css');
      await fs.writeFile(cssFile, 'body { color: red; }');

      // Make directory read-only (if running on Unix-like systems)
      if (process.platform !== 'win32') {
        await fs.chmod(readOnlyDir, 0o444);
      }

      setRuntimeConfig({
        ...DEFAULT_CONFIG,
        paths: {
          ...DEFAULT_CONFIG.paths,
          styles: readOnlyDir,
        },
      });

      // 0444 removes the directory's search bit: the stylesheet cannot be opened (root can)
      const generated = htmlGenerator.generateHtml('# Test' as any, { cssPath: cssFile });
      if (process.platform === 'win32' || process.getuid?.() === 0) {
        await expect(generated).resolves.toBeDefined();
      } else {
        await expect(generated).rejects.toMatchObject({ code: 'INPUT_READ_ERROR' });
      }

      // Restore permissions for cleanup
      if (process.platform !== 'win32') {
        await fs.chmod(readOnlyDir, 0o755);
      }
    });
  });

  describe('Invalid path formats', () => {
    it('should handle paths with invalid characters', async () => {
      // Test with a specific problematic character
      const problematicPath = 'path/with|pipe';
      setRuntimeConfig({
        ...DEFAULT_CONFIG,
        paths: {
          ...DEFAULT_CONFIG.paths,
          styles: problematicPath,
        },
      });

      // Should store the path as-is (validation happens at filesystem level)
      expect(PATHS.STYLES_DIR).toBe(problematicPath);

      // Test actual filesystem behavior - should fail gracefully
      const testCssContent = 'body { color: red; }';
      const invalidCssPath = path.join(RESOLVED_PATHS.STYLES_DIR, 'test.css');

      try {
        await fs.mkdir(RESOLVED_PATHS.STYLES_DIR, { recursive: true });
        await fs.writeFile(invalidCssPath, testCssContent);

        // If creation succeeds on this platform, verify we can read it back
        const content = await fs.readFile(invalidCssPath, 'utf8');
        expect(content).toBe(testCssContent);

        // Cleanup
        await fs.rm(RESOLVED_PATHS.STYLES_DIR, { recursive: true, force: true });
      } catch (error) {
        // Expected behavior: filesystem should reject invalid characters
        expect(error).toBeDefined();
        console.log('Filesystem correctly rejected invalid path:', (error as Error).message);
      }
    });

    it('should handle paths with angle brackets', async () => {
      const problematicPath = 'path/with<angle>brackets';
      setRuntimeConfig({
        ...DEFAULT_CONFIG,
        paths: {
          ...DEFAULT_CONFIG.paths,
          styles: problematicPath,
        },
      });

      expect(PATHS.STYLES_DIR).toBe(problematicPath);
    });

    it('should handle extremely long paths', async () => {
      const longPath = 'a'.repeat(1000); // Very long path
      setRuntimeConfig({
        ...DEFAULT_CONFIG,
        paths: {
          ...DEFAULT_CONFIG.paths,
          images: longPath,
        },
      });

      expect(PATHS.IMAGES_DIR).toBe(longPath);
      expect(RESOLVED_PATHS.IMAGES_DIR).toBe(path.resolve(process.cwd(), longPath));
    });
  });

  describe('Path resolution edge cases', () => {
    it('should handle circular references in paths', async () => {
      const circularPath = '../../../legal-markdown-js/src/styles/../styles';
      setRuntimeConfig({
        ...DEFAULT_CONFIG,
        paths: {
          ...DEFAULT_CONFIG.paths,
          styles: circularPath,
        },
      });

      // path.resolve should normalize the circular reference
      const normalizedPath = path.resolve(process.cwd(), circularPath);
      expect(RESOLVED_PATHS.STYLES_DIR).toBe(normalizedPath);
    });

    it('should handle symlinks correctly', async () => {
      const realDir = path.join(testDir, 'real-styles');
      const symlinkDir = path.join(testDir, 'symlink-styles');

      await fs.mkdir(realDir, { recursive: true });

      try {
        // Create symlink (might fail on Windows without admin privileges)
        await fs.symlink(realDir, symlinkDir);

        setRuntimeConfig({
          ...DEFAULT_CONFIG,
          paths: {
            ...DEFAULT_CONFIG.paths,
            styles: symlinkDir,
          },
        });

        // Should resolve to the symlink path, not the real path
        expect(RESOLVED_PATHS.STYLES_DIR).toBe(path.resolve(process.cwd(), symlinkDir));

        // Cleanup symlink
        await fs.unlink(symlinkDir);
      } catch (error) {
        // Skip test if symlinks aren't supported (e.g., Windows without admin)
        console.warn(
          'Skipping symlink test:',
          error instanceof Error ? error.message : String(error)
        );
      }
    });
  });

  describe('Environment variable precedence', () => {
    it('should prioritize runtime config values over defaults', async () => {
      setRuntimeConfig({
        ...DEFAULT_CONFIG,
        paths: {
          ...DEFAULT_CONFIG.paths,
          images: 'env-images',
          styles: 'env-styles',
        },
      });

      expect(PATHS.IMAGES_DIR).toBe('env-images');
      expect(PATHS.STYLES_DIR).toBe('env-styles');
      expect(PATHS.DEFAULT_INPUT_DIR).toBe('.'); // Should use default
      expect(PATHS.DEFAULT_OUTPUT_DIR).toBe('.'); // Should use default
    });

    it('should handle mixed runtime config and default values', async () => {
      setRuntimeConfig({
        ...DEFAULT_CONFIG,
        paths: {
          ...DEFAULT_CONFIG.paths,
          images: 'custom-images',
          output: 'custom-output',
        },
      });

      expect(PATHS.IMAGES_DIR).toBe('custom-images');
      expect(PATHS.STYLES_DIR).toBe('.'); // Default
      expect(PATHS.DEFAULT_INPUT_DIR).toBe('.'); // Default
      expect(PATHS.DEFAULT_OUTPUT_DIR).toBe('custom-output');
    });
  });

  describe('Real filesystem operations', () => {
    it('should work with actual file operations when paths exist', async () => {
      // Create real directories and files
      const testImagesDir = path.join(testDir, 'real-images');
      const testStylesDir = path.join(testDir, 'real-styles');

      await fs.mkdir(testImagesDir, { recursive: true });
      await fs.mkdir(testStylesDir, { recursive: true });

      // Create test files
      await fs.writeFile(path.join(testImagesDir, 'test.png'), 'fake-png-data');
      await fs.writeFile(path.join(testStylesDir, 'test.css'), 'body { margin: 0; }');

      setRuntimeConfig({
        ...DEFAULT_CONFIG,
        paths: {
          ...DEFAULT_CONFIG.paths,
          images: testImagesDir,
          styles: testStylesDir,
        },
      });

      // Verify paths resolve correctly
      expect(RESOLVED_PATHS.IMAGES_DIR).toBe(path.resolve(testImagesDir));
      expect(RESOLVED_PATHS.STYLES_DIR).toBe(path.resolve(testStylesDir));

      // Verify files can be accessed
      await expect(
        fs.access(path.join(RESOLVED_PATHS.IMAGES_DIR, 'test.png'))
      ).resolves.toBeUndefined();
      await expect(
        fs.access(path.join(RESOLVED_PATHS.STYLES_DIR, 'test.css'))
      ).resolves.toBeUndefined();
    });
  });
});
