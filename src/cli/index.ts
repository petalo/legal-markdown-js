#!/usr/bin/env node

/**
 * Command Line Interface for Legal Markdown Processing
 *
 * This module provides a comprehensive CLI tool for processing Legal Markdown
 * documents with support for various output formats, processing options, and
 * input/output methods (files, stdin/stdout).
 *
 * Features:
 * - File and stdin input processing
 * - Multiple output formats (Markdown, HTML, PDF)
 * - Comprehensive processing options and flags
 * - Field highlighting and styling options
 * - Metadata export capabilities
 * - Frontmatter merging from imported files
 * - Import tracing and debugging options
 * - Error handling and user feedback
 * - Debug mode support
 *
 * @example
 * ```bash
 * # Process a file
 * legal-md input.md output.md
 *
 * # Generate PDF with highlighting
 * legal-md input.md --pdf --highlight --title "Contract"
 *
 * # Process from stdin
 * cat input.md | legal-md --stdin --stdout
 *
 * # Export metadata
 * legal-md input.md --export-yaml --output-path metadata.yaml
 * ```
 *
 * @module
 */

import { Command } from 'commander';
import chalk from 'chalk';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as yaml from 'js-yaml';
import type { LegalMarkdownOptions } from '../types.js';
import { CliService } from './service.js';
import { runInit } from './init-command.js';
import { FileNotFoundError, LegalMarkdownError } from '../errors/index.js';
import { writeFileSync } from '../utils/index.js';
import { ExitCode, exitCodeFor, formatCliError, UsageError } from './exit-codes.js';
import { RESOLVED_PATHS } from '../constants/index.js';
import { getPackageVersion } from '../utils/package-resources.js';
import { createPrivateTempDir } from '../utils/private-temp-dir.js';
import {
  clearConfigCache,
  DEFAULT_CONFIG,
  getConfig,
  loadConfig,
  SEARCH_PLACES,
  validateConfig,
} from '../config/index.js';
import type { PdfConnectorPreference } from '../extensions/generators/pdf-connectors/index.js';
import { NO_SANDBOX_ENV } from '../extensions/generators/pdf-connectors/sandbox.js';
import { LLMS_TXT } from '../generated/llms-txt.js';

const version = getPackageVersion();

function printLlmsTxt(): void {
  process.stdout.write(LLMS_TXT);
  if (!LLMS_TXT.endsWith('\n')) {
    process.stdout.write('\n');
  }
}

/**
 * Helper function to read content from standard input
 *
 * @returns {Promise<string>} A promise that resolves to the stdin content
 * @throws {Error} When stdin reading fails
 */
async function readStdin(): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = '';
    process.stdin.setEncoding('utf8');

    process.stdin.on('data', chunk => {
      data += chunk;
    });

    process.stdin.on('end', () => {
      resolve(data);
    });

    process.stdin.on('error', error => {
      reject(error);
    });
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function deepMerge<T extends Record<string, unknown>>(...objects: Array<Partial<T>>): T {
  const result: Record<string, unknown> = {};

  for (const obj of objects) {
    if (!obj || !isRecord(obj)) continue;

    for (const [key, value] of Object.entries(obj)) {
      const existing = result[key];
      if (isRecord(existing) && isRecord(value)) {
        result[key] = deepMerge(existing, value);
      } else if (value !== undefined) {
        result[key] = value;
      }
    }
  }

  return result as T;
}

function parseConfigValue(rawValue: string): unknown {
  if (rawValue === 'true') return true;
  if (rawValue === 'false') return false;
  if (rawValue === 'null') return null;

  const asNumber = Number(rawValue);
  if (!Number.isNaN(asNumber) && rawValue.trim() !== '') {
    return asNumber;
  }

  try {
    return JSON.parse(rawValue);
  } catch {
    return rawValue;
  }
}

function getByPath(source: Record<string, unknown>, keyPath: string): unknown {
  const segments = keyPath.split('.').filter(Boolean);
  let current: unknown = source;

  for (const segment of segments) {
    if (!isRecord(current) || !(segment in current)) {
      return undefined;
    }
    current = current[segment];
  }

  return current;
}

function setByPath(source: Record<string, unknown>, keyPath: string, value: unknown): void {
  const segments = keyPath.split('.').filter(Boolean);
  if (segments.length === 0) return;

  let current: Record<string, unknown> = source;

  for (const segment of segments.slice(0, -1)) {
    const next = current[segment];
    if (!isRecord(next)) {
      current[segment] = {};
    }
    current = current[segment] as Record<string, unknown>;
  }

  current[segments[segments.length - 1]] = value;
}

const PDF_CONNECTOR_CHOICES: PdfConnectorPreference[] = [
  'auto',
  'puppeteer',
  'system-chrome',
  'weasyprint',
];

function parsePdfConnectorPreference(value: unknown): PdfConnectorPreference | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }

  if (PDF_CONNECTOR_CHOICES.includes(value as PdfConnectorPreference)) {
    return value as PdfConnectorPreference;
  }

  throw new UsageError(
    `Invalid --pdf-connector value: ${value}. Expected one of: ${PDF_CONNECTOR_CHOICES.join(', ')}`
  );
}

function getProjectConfigPath(): string {
  return path.join(process.cwd(), '.legalmdrc.yaml');
}

function getGlobalConfigPath(): string {
  return path.join(os.homedir(), '.config', 'legal-md', 'config.yaml');
}

function readConfigFile(configPath: string): Record<string, unknown> {
  if (!fs.existsSync(configPath)) {
    return {};
  }

  const content = fs.readFileSync(configPath, 'utf8');
  if (!content.trim()) {
    return {};
  }

  if (configPath.endsWith('.json')) {
    return JSON.parse(content) as Record<string, unknown>;
  }

  const parsed = yaml.load(content);
  return (parsed ?? {}) as Record<string, unknown>;
}

function writeConfigFile(configPath: string, config: Record<string, unknown>): void {
  fs.mkdirSync(path.dirname(configPath), { recursive: true });

  if (configPath.endsWith('.json')) {
    fs.writeFileSync(configPath, JSON.stringify(config, null, 2), 'utf8');
    return;
  }

  fs.writeFileSync(configPath, yaml.dump(config, { lineWidth: 120 }), 'utf8');
}

/**
 * Reports an error as one line on stderr and ends the process with its code.
 * The stack trace is printed only with `--debug`.
 */
function fail(error: unknown, debug = false): void {
  console.error(chalk.red(formatCliError(error)));
  if (debug) console.error(error);

  const code = exitCodeFor(error);
  if (code === ExitCode.UNRESOLVED) {
    // The document may still be draining to a pipe: let the process end on its own
    process.exitCode = code;
    return;
  }
  process.exit(code);
}

/** Says where a relative input was looked for when `paths.input` moved it out of the cwd. */
function withInputDirHint(error: unknown, input: unknown): unknown {
  const inputDir = path.resolve(RESOLVED_PATHS.DEFAULT_INPUT_DIR);
  if (
    !(error instanceof FileNotFoundError) ||
    typeof input !== 'string' ||
    path.isAbsolute(input) ||
    inputDir === process.cwd()
  ) {
    return error;
  }
  return new LegalMarkdownError(
    `${error.message} (relative inputs are looked up in paths.input: ${inputDir})`,
    error.code,
    error.context,
    { cause: error }
  );
}

// Create program
const program = new Command();

// Commander reports its own usage errors and exits 1; here they are usage errors (2).
// Set before the subcommands are added, which inherit it.
program.exitOverride(error => process.exit(error.exitCode === 0 ? ExitCode.OK : ExitCode.USAGE));

// Setup CLI information
program
  .name('legal-md')
  .description(
    'Process Legal Markdown documents into Markdown, HTML, PDF, DOCX, or metadata exports.'
  )
  .commandsGroup('Commands:');

program
  .command('init')
  .helpGroup('Commands:')
  .description('Create a legal-md configuration file')
  .option('-g, --global', 'Write to global config (~/.config/legal-md/config.yaml)')
  .option('-y, --yes', 'Write the current values as defaults without asking (no terminal needed)')
  .action(async options => {
    const result = await runInit(options, {
      isTTY: Boolean(process.stdin.isTTY && process.stdout.isTTY),
      getProjectConfigPath,
      getGlobalConfigPath,
      writeConfigFile,
    });
    if (result.exitCode !== 0) {
      process.exit(result.exitCode);
    }
  });

program
  .command('config')
  .helpGroup('Commands:')
  .description('Show, get, or set legal-md configuration values')
  .argument('[action]', 'show | get | set', 'show')
  .argument('[key]', 'dot-path key (e.g. paths.input)')
  .argument('[value]', 'value for set action')
  .option('-g, --global', 'Read/write the global configuration file')
  .action(async (action, key, value, options) => {
    await loadConfig();

    if (action === 'show') {
      const globalPath = getGlobalConfigPath();
      const globalExists = fs.existsSync(globalPath);

      const projectFile = SEARCH_PLACES.filter(f => f !== 'package.json')
        .map(f => path.join(process.cwd(), f))
        .find(f => fs.existsSync(f));

      const globalLabel = globalExists
        ? chalk.green(globalPath.replace(os.homedir(), '~'))
        : chalk.dim(globalPath.replace(os.homedir(), '~'));
      const globalStatus = globalExists ? chalk.green('(active)') : chalk.dim('(not found)');

      const projectLabel = projectFile
        ? chalk.green(path.relative(process.cwd(), projectFile))
        : chalk.dim('.legalmdrc.yaml');
      const projectStatus = projectFile ? chalk.green('(active)') : chalk.dim('(not found)');

      console.log('');
      console.log(chalk.bold('Sources:'));
      console.log(`  Global:  ${globalLabel}  ${globalStatus}`);
      console.log(`  Project: ${projectLabel}  ${projectStatus}`);
      if (!globalExists && !projectFile) {
        console.log(chalk.dim('  Using defaults only.'));
      }
      console.log('');

      const flattenConfig = (obj: Record<string, unknown>, prefix = ''): [string, unknown][] =>
        Object.entries(obj).flatMap(([k, v]) => {
          const key = prefix ? `${prefix}.${k}` : k;
          return v !== null && typeof v === 'object' && !Array.isArray(v)
            ? flattenConfig(v as Record<string, unknown>, key)
            : [[key, v]];
        });

      const entries = flattenConfig(getConfig() as unknown as Record<string, unknown>);
      const defaults = flattenConfig(DEFAULT_CONFIG as unknown as Record<string, unknown>);
      const defaultMap = new Map(defaults.map(([k, v]) => [k, v]));

      const keyWidth = Math.max(...entries.map(([k]) => k.length)) + 2;
      const valWidth = Math.max(...entries.map(([, v]) => String(v).length)) + 2;

      console.log(chalk.bold('Settings:'));
      for (const [k, v] of entries) {
        const isDefault = String(v) === String(defaultMap.get(k));
        const annotation = isDefault ? chalk.dim('(default)') : chalk.green('(set)');
        console.log(
          `  ${chalk.cyan(k.padEnd(keyWidth))}${String(v).padEnd(valWidth)}${annotation}`
        );
      }
      console.log('');
      return;
    }

    if (action === 'get') {
      if (!key) {
        return fail(new UsageError('key is required for config get'));
      }

      const result = getByPath(getConfig() as unknown as Record<string, unknown>, key); // see cast rationale above
      if (result === undefined) {
        return fail(new UsageError(`key not found: ${key}`));
      }

      if (typeof result === 'object') {
        console.log(JSON.stringify(result, null, 2));
      } else {
        console.log(String(result));
      }
      return;
    }

    if (action === 'set') {
      if (!key || value === undefined) {
        return fail(new UsageError('key and value are required for config set'));
      }

      const targetPath = options.global ? getGlobalConfigPath() : getProjectConfigPath();
      const fileConfig = readConfigFile(targetPath);

      setByPath(fileConfig, key, parseConfigValue(value));

      validateConfig(
        deepMerge(
          DEFAULT_CONFIG as unknown as Record<string, unknown>, // see cast rationale above
          fileConfig as unknown as Record<string, unknown>
        )
      );

      writeConfigFile(targetPath, fileConfig);
      clearConfigCache();
      await loadConfig();
      console.log(chalk.green(`✅ Updated ${key} in ${targetPath}`));
      return;
    }

    fail(new UsageError(`unsupported action '${action}'. Use show, get, or set.`));
  });

// Main command
program
  .argument('[input]', 'Input file path')
  .argument('[output]', 'Output file path')
  .optionsGroup('Common options:')
  .option('--stdin', 'Read input from standard input')
  .option('--stdout', 'Write text/HTML output to standard output')
  .option('--title <title>', 'Document title for HTML/PDF/DOCX')
  .option('--css <path>', 'Custom CSS for HTML/PDF/DOCX')
  .version(version, '-V, --version', 'Output the version number')
  .helpOption('-h, --help', 'Show help')
  .optionsGroup('Processing:')
  .option('-y, --yaml', 'Process only YAML front matter')
  .option('--headers', 'Auto-populate YAML front matter with header patterns and properties')
  .option('--no-headers', 'Skip header processing')
  .option('--no-clauses', 'Skip optional clause processing')
  .option('--no-references', 'Skip cross-reference processing')
  .option('--no-imports', 'Skip import processing')
  .option('--no-mixins', 'Skip mixin processing')
  .option('--no-reset', 'Disable header numbering reset (continuous numbering)')
  .option('--no-indent', 'Disable header indentation (flat formatting)')
  .option('--throwOnYamlError', 'Throw error on invalid YAML')
  .option(
    '--to-markdown',
    'Also write the processed Markdown (as <name>.processed.md when no output name is given)'
  )
  .optionsGroup('Metadata export:')
  .option('--export-yaml', 'Export metadata as YAML')
  .option('--export-json', 'Export metadata as JSON')
  .option('-o, --output-path <path>', 'Output path for metadata export')
  .optionsGroup('Output formats:')
  .option('--html', 'Generate HTML output')
  .option('--pdf', 'Generate PDF output')
  .option('--docx', 'Generate DOCX output')
  .option('--highlight', 'Enable review highlighting in HTML/PDF/DOCX')
  .option(
    '--pdf-connector <connector>',
    'PDF backend: auto | puppeteer | system-chrome | weasyprint'
  )
  .option(
    '--no-sandbox',
    'Launch Chrome without its sandbox for PDF output (also LEGAL_MD_NO_SANDBOX=1). Needed in Docker as root; turns off a security layer'
  )
  .option('--archive-source [dir]', 'Archive source file after successful processing')
  .optionsGroup('Review and debugging:')
  .option(
    '--strict',
    'Exit with code 7 when fields are left unresolved (outputs are still written)'
  )
  .option('-d, --debug', 'Enable debug mode (prints the stack trace of an error)')
  .option('--enable-field-tracking', 'Add field tracking spans to markdown output')
  .option('--ast-field-tracking', 'Use AST-first field tracking route (Phase 2 tokens -> Phase 3)')
  .option('--logic-branch-highlighting', 'Annotate winner branches for conditional blocks')
  .optionsGroup('Imports and frontmatter:')
  .option(
    '--import-root <dir>',
    'Directory the document may reach besides its own: imports, DOCX images, stylesheet, metadata files (repeatable, adds to paths.imports)',
    (dir: string, dirs: string[]) => [...dirs, path.resolve(dir)],
    []
  )
  .option(
    '--disable-frontmatter-merge',
    'Disable automatic frontmatter merging from imported files (enabled by default)'
  )
  .option('--import-tracing', 'Add HTML comments showing imported content boundaries')
  .option('--validate-import-types', 'Validate type compatibility during frontmatter merging')
  .option('--log-import-operations', 'Log detailed frontmatter merge operations')
  .optionsGroup('AI docs:')
  .option('--llms-txt', 'Print bundled llms.txt for AI agents')
  .action(async (input, output, options) => {
    try {
      if (options.sandbox === false) {
        // Read by both PDF generators when they launch Chrome
        process.env[NO_SANDBOX_ENV] = '1';
      }

      if (options.llmsTxt) {
        printLlmsTxt();
        return;
      }

      await loadConfig();

      if (options.docx && options.stdout) {
        throw new UsageError(
          '--docx cannot be used with --stdout: DOCX is a binary format. Give an output file path instead.'
        );
      }

      // Handle stdin input
      if (options.stdin) {
        const stdinContent = await readStdin();
        const cliOptions: LegalMarkdownOptions & {
          verbose?: boolean;
          pdf?: boolean;
          pdfConnector?: PdfConnectorPreference;
          html?: boolean;
          docx?: boolean;
          highlight?: boolean;
          css?: string;
          title?: string;
          archiveSource?: string | boolean;
          strict?: boolean;
          stdout?: boolean;
        } = {
          debug: options.debug,
          yamlOnly: options.yaml,
          autoPopulateHeaders: options.headers === true,
          noHeaders: options.headers === false,
          noClauses: options.clauses === false,
          noReferences: options.references === false,
          noImports: options.imports === false,
          noMixins: options.mixins === false,
          noReset: options.reset === false,
          noIndent: options.indent === false,
          throwOnYamlError: options.throwOnYamlError,
          toMarkdown: options.toMarkdown,
          exportMetadata: options.exportYaml || options.exportJson,
          exportFormat: options.exportYaml ? 'yaml' : 'json',
          exportPath: options.outputPath,
          basePath: RESOLVED_PATHS.DEFAULT_INPUT_DIR,
          importRoots: [...RESOLVED_PATHS.IMPORT_ROOTS, ...options.importRoot],
          verbose: options.debug,
          pdf: options.pdf,
          pdfConnector: parsePdfConnectorPreference(options.pdfConnector),
          html: options.html,
          docx: options.docx,
          highlight: options.highlight,
          enableFieldTracking: options.enableFieldTracking,
          enableFieldTrackingInMarkdown: options.enableFieldTracking,
          astFieldTracking: options.astFieldTracking || options.enableFieldTracking,
          logicBranchHighlighting: options.logicBranchHighlighting || options.enableFieldTracking,
          disableFrontmatterMerge: options.disableFrontmatterMerge,
          importTracing: options.importTracing,
          validateImportTypes: options.validateImportTypes,
          logImportOperations: options.logImportOperations,
          css: options.css,
          title: options.title,
          archiveSource: options.archiveSource,
          strict: options.strict,
          stdout: options.stdout,
        };

        // With --stdin the single positional is the OUTPUT path. Two positionals look like
        // "input output" and the first would be silently overwritten: refuse instead.
        if (input && output) {
          throw new UsageError(
            `--stdin takes a single output path, not two arguments: "${input}" would be overwritten as the output. Use: ... | legal-md --stdin <output>`
          );
        }

        const cliService = new CliService({
          ...cliOptions,
          documentDir: RESOLVED_PATHS.DEFAULT_INPUT_DIR,
        });
        // When using stdin, first argument is the output file
        const outputFile = input;
        const isFormattedOutputRequested = Boolean(options.html || options.pdf || options.docx);
        const isBinaryOutputRequested = Boolean(options.pdf || options.docx);

        if (isBinaryOutputRequested && options.stdout) {
          throw new UsageError(
            'binary formats cannot be used with --stdout. Give an output file path when using --stdin with PDF/DOCX.'
          );
        }

        if (isFormattedOutputRequested && !options.stdout && !outputFile) {
          throw new UsageError(
            'Output file is required for formatted output when using --stdin. Give an output path, or use --stdout with --html.'
          );
        }

        if (isFormattedOutputRequested) {
          // The piped document is staged in a directory only this run can read
          const tempDir = await createPrivateTempDir();
          try {
            const tempInputPath = await tempDir.writeFile('stdin.md', stdinContent);
            if (options.stdout) {
              await cliService.processFile(tempInputPath);
            } else {
              await cliService.processFile(tempInputPath, outputFile);
            }
          } finally {
            await tempDir.dispose();
          }
          return;
        }

        const result = await cliService.processContent(stdinContent);

        if (options.stdout || !outputFile) {
          console.log(result);
        } else {
          writeFileSync(outputFile, result);
          console.error(`✅ Output written to: ${outputFile}`);
        }
        cliService.reportUnresolvedFields();
        return;
      }

      // Handle input file
      if (!input) {
        throw new UsageError(
          'Input file is required. Use: legal-md <input> [output], or: ... | legal-md --stdin. See legal-md --help.'
        );
      }

      const cliOptions: LegalMarkdownOptions & {
        verbose?: boolean;
        pdf?: boolean;
        pdfConnector?: PdfConnectorPreference;
        html?: boolean;
        docx?: boolean;
        highlight?: boolean;
        css?: string;
        title?: string;
        archiveSource?: string | boolean;
        strict?: boolean;
        stdout?: boolean;
      } = {
        debug: options.debug,
        yamlOnly: options.yaml,
        autoPopulateHeaders: options.headers === true,
        noHeaders: options.headers === false,
        noClauses: options.clauses === false,
        noReferences: options.references === false,
        noImports: options.imports === false,
        noMixins: options.mixins === false,
        noReset: options.reset === false,
        noIndent: options.indent === false,
        throwOnYamlError: options.throwOnYamlError,
        toMarkdown: options.toMarkdown,
        exportMetadata: options.exportYaml || options.exportJson,
        exportFormat: options.exportYaml ? 'yaml' : 'json',
        exportPath: options.outputPath,
        basePath: RESOLVED_PATHS.DEFAULT_INPUT_DIR,
        importRoots: [...RESOLVED_PATHS.IMPORT_ROOTS, ...options.importRoot],
        verbose: options.debug,
        pdf: options.pdf,
        pdfConnector: parsePdfConnectorPreference(options.pdfConnector),
        html: options.html,
        docx: options.docx,
        highlight: options.highlight,
        enableFieldTracking: options.enableFieldTracking,
        enableFieldTrackingInMarkdown: options.enableFieldTracking,
        astFieldTracking: options.astFieldTracking || options.enableFieldTracking,
        logicBranchHighlighting: options.logicBranchHighlighting || options.enableFieldTracking,
        disableFrontmatterMerge: options.disableFrontmatterMerge,
        importTracing: options.importTracing,
        validateImportTypes: options.validateImportTypes,
        logImportOperations: options.logImportOperations,
        css: options.css,
        title: options.title,
        archiveSource: options.archiveSource,
        strict: options.strict,
        stdout: options.stdout,
      };

      const cliService = new CliService(cliOptions);

      // Force stdout if --stdout flag is used
      if (options.stdout) {
        await cliService.processFile(input);
      } else {
        await cliService.processFile(input, output);
      }
    } catch (error) {
      fail(withInputDirHint(error, input), options.debug);
    }
  });

program.addHelpText(
  'after',
  `
Examples:
  legal-md contract.md output.md
  legal-md contract.md --html
  legal-md contract.md --pdf --highlight
  cat contract.md | legal-md --stdin --stdout
  legal-md --export-json contract.md -o metadata.json
  legal-md --llms-txt
`
);

program.addHelpText(
  'after',
  `Exit codes:
  0  success (there may be warnings)
  1  general error
  2  invalid arguments or options
  3  input not found, unreadable or outside the allowed directories (document, import, image, stylesheet)
  4  output or metadata export cannot be written, is outside the allowed directories, or would
     overwrite the input
  5  invalid YAML in the frontmatter
  6  template error
  7  --strict and fields left unresolved (the document is generated)
`
);

program.addHelpText(
  'after',
  'More:\n  legal-md config show                      Show active configuration and config file paths\n'
);

program.addHelpText(
  'after',
  `Subcommands (pass as first argument before any options):
  legal-md ui                       Launch interactive terminal UI
  legal-md playground               Start local web playground (http://127.0.0.1:7891)
  legal-md install-browser          Download Chrome for PDF output (the only command that downloads a browser)
`
);

// Parse command line arguments
program.parse();
