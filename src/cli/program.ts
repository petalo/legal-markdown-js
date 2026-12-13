/**
 * The `legal-md` command line: its options, subcommands and the run of a
 * document. Importing this module runs nothing; `index.ts` parses the process
 * arguments, and `legal-md ui` parses the command it shows with the same
 * program, so the two cannot disagree.
 *
 * @module
 */

import { Command, CommanderError } from 'commander';
import chalk from 'chalk';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as yaml from 'js-yaml';
import type { ExportFormat } from '../types.js';
import { CliService, type CliOptions } from './service.js';
import { parsePageFormat } from '../core/parsers/force-commands-parser.js';
import { runInit } from './init-command.js';
import { FileNotFoundError, LegalMarkdownError } from '../errors/index.js';
import { ExitCode, exitCodeFor, formatCliError, UsageError } from './exit-codes.js';
import { RESOLVED_PATHS } from '../constants/index.js';
import { getPackageVersion } from '../utils/package-resources.js';
import { DEFAULT_CONFIG, findProjectConfig, getConfig, loadConfig } from '../config/index.js';
import { getByPath, setConfigValue } from './config-set.js';
import { logger } from '../utils/logger.js';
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

function parsePageFormatOption(value: unknown): 'A4' | 'Letter' | undefined {
  if (typeof value !== 'string') return undefined;
  const format = parsePageFormat(value);
  if (format) return format;
  throw new UsageError(`Invalid --format value: ${value}. Expected one of: A4, Letter`);
}

/** The metadata formats asked for. */
function exportFormatsFrom(options: Record<string, unknown>): ExportFormat[] {
  return [
    ...(options.exportYaml ? (['yaml'] as const) : []),
    ...(options.exportJson ? (['json'] as const) : []),
  ];
}

/**
 * What the command line gives, for both the file and the stdin branch. What it
 * does not give is left out: the configuration and the document come after, in
 * `resolveOptions`.
 */
export function cliOptionsFrom(
  options: Record<string, unknown> & { importRoot: string[] }
): CliOptions {
  const flag = (name: string) => (options[name] === true ? true : undefined);
  const text = (name: string) =>
    typeof options[name] === 'string' ? (options[name] as string) : undefined;
  const off = (name: string) => options[name] === false;

  return {
    basePath: RESOLVED_PATHS.DEFAULT_INPUT_DIR,
    importRoots: [...RESOLVED_PATHS.IMPORT_ROOTS, ...options.importRoot],
    debug: flag('debug'),
    verbose: flag('debug'),
    strict: flag('strict'),
    yamlOnly: flag('yaml'),
    autoPopulateHeaders: options.headers === true,
    noHeaders: off('headers'),
    noClauses: off('clauses'),
    noReferences: off('references'),
    noImports: off('imports'),
    noMixins: off('mixins'),
    noReset: off('reset'),
    noIndent: off('indent'),
    toMarkdown: flag('toMarkdown'),
    stdout: flag('stdout'),
    exportMetadata: flag('exportYaml') ?? flag('exportJson'),
    exportFormat: exportFormatsFrom(options),
    exportPath: text('outputPath'),
    html: flag('html'),
    pdf: flag('pdf'),
    docx: flag('docx'),
    // --no-highlight wins over processing.highlight; a document's --highlight still wins over it
    highlight: off('highlight') ? false : flag('highlight'),
    format: parsePageFormatOption(options.format),
    pdfConnector: parsePdfConnectorPreference(options.pdfConnector),
    css: text('css'),
    title: text('title'),
    honorForceCommands: off('forceCommands') ? false : undefined,
    archiveSource: text('archiveSource') ?? flag('archiveSource'),
    enableFieldTracking: flag('enableFieldTracking'),
    enableFieldTrackingInMarkdown: flag('enableFieldTracking'),
    astFieldTracking: flag('astFieldTracking'),
    logicBranchHighlighting: flag('logicBranchHighlighting'),
    bracketedAsPending: flag('bracketedAsPending'),
    disableFrontmatterMerge: flag('disableFrontmatterMerge'),
    importTracing: flag('importTracing'),
    logImportOperations: flag('logImportOperations'),
  };
}

/** What cannot work when the document comes from stdin. */
function assertStdinArguments(
  output: string | undefined,
  extra: string | undefined,
  options: Record<string, unknown>
): void {
  // Two positionals look like "input output" and the first would be silently
  // overwritten: refuse instead.
  if (output && extra) {
    throw new UsageError(
      `--stdin takes a single output path, not two arguments: "${output}" would be overwritten as the output. Use: ... | legal-md --stdin <output>`
    );
  }
  if ((options.pdf || options.docx) && options.stdout) {
    throw new UsageError(
      'binary formats cannot be used with --stdout. Give an output file path when using --stdin with PDF/DOCX.'
    );
  }
  if ((options.html || options.pdf || options.docx) && !options.stdout && !output) {
    throw new UsageError(
      'Output file is required for formatted output when using --stdin. Give an output path, or use --stdout with --html.'
    );
  }
  if (options.toMarkdown && (options.stdout || !output)) {
    throw new UsageError(
      '--to-markdown needs an output path when using --stdin: the document has no name to derive one from.'
    );
  }
  if (options.archiveSource) {
    throw new UsageError(
      '--archive-source needs an input file: with --stdin there is none to move.'
    );
  }
}

function getProjectConfigPath(): string {
  return path.join(process.cwd(), '.legalmdrc.yaml');
}

function getGlobalConfigPath(): string {
  return path.join(os.homedir(), '.config', 'legal-md', 'config.yaml');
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

/** The options of a document run, as Commander gives them. */
export type DocumentCommandOptions = Record<string, unknown> & { importRoot: string[] };

/** What runs a document: `runDocument` for `legal-md`, a stand-in for `legal-md ui`. */
export type DocumentAction = (
  input: string | undefined,
  output: string | undefined,
  options: DocumentCommandOptions
) => Promise<void> | void;

/**
 * Processes the document a `legal-md` command names, or stdin, and ends the
 * process with the exit code of an error.
 */
export async function runDocument(
  input: string | undefined,
  output: string | undefined,
  options: DocumentCommandOptions
): Promise<void> {
  let service: CliService | undefined;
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

    if (options.pdf && options.stdout && !options.stdin) {
      throw new UsageError(
        '--pdf cannot be used with --stdout: PDF is a binary format. Give an output file path instead.'
      );
    }

    if (options.stdin) {
      assertStdinArguments(input, output, options);
      // With --stdin the single positional is the output
      service = new CliService(cliOptionsFrom(options));
      await service.processStdin(await readStdin(), options.stdout ? undefined : input);
      return;
    }

    // Handle input file
    if (!input) {
      throw new UsageError(
        'Input file is required. Use: legal-md <input> [output], or: ... | legal-md --stdin. See legal-md --help.'
      );
    }

    service = new CliService(cliOptionsFrom(options));
    await service.processFile(input, options.stdout ? undefined : output);
  } catch (error) {
    fail(withInputDirHint(error, input), Boolean(options.debug) || service?.debug);
  }
}

/**
 * A new `legal-md` program. Nothing is parsed or run until the caller does.
 *
 * @param main - What a document command does; by default, process it
 */
export function createProgram(main: DocumentAction = runDocument): Command {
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
      let exitCode: number;
      try {
        ({ exitCode } = await runInit(options, {
          isTTY: Boolean(process.stdin.isTTY && process.stdout.isTTY),
          getProjectConfigPath,
          getGlobalConfigPath,
          writeConfigFile,
        }));
      } catch (error) {
        return fail(error);
      }
      if (exitCode !== 0) {
        process.exit(exitCode);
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
      if (action === 'set') {
        if (!key || value === undefined) {
          return fail(new UsageError('key and value are required for config set'));
        }
        try {
          const { file, effective } = await setConfigValue(key, value, {
            globalPath: options.global ? getGlobalConfigPath() : undefined,
            defaultPath: getProjectConfigPath(),
          });
          console.log(chalk.green(`✅ Updated ${key} in ${file}`));
          if (!effective) {
            logger.warn(
              `${key} has another value in effect: the environment or another configuration file wins`
            );
          }
        } catch (error) {
          fail(error);
        }
        return;
      }

      let projectFile: string | undefined;
      try {
        await loadConfig();
        projectFile = (await findProjectConfig())?.filepath;
      } catch (error) {
        return fail(error);
      }

      if (action === 'show') {
        const globalPath = getGlobalConfigPath();
        const globalExists = fs.existsSync(globalPath);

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
    .option(
      '--no-force-commands',
      'Do not apply the force_commands of the document (nor warn about them)'
    )
    .version(version, '-V, --version', 'Output the version number')
    .helpOption('-h, --help', 'Show help')
    .optionsGroup('Processing:')
    .option('-y, --yaml', 'Process only YAML front matter')
    .option(
      '--headers',
      'Write the source with its YAML front matter filled in with header patterns, and stop'
    )
    .option('--no-headers', 'Skip header processing')
    .option('--no-clauses', 'Skip optional clause processing')
    .option('--no-references', 'Skip cross-reference processing')
    .option('--no-imports', 'Skip import processing')
    .option('--no-mixins', 'Do not substitute {{fields}} (they stay as written)')
    .option('--no-reset', 'Disable header numbering reset (continuous numbering)')
    .option('--no-indent', 'Disable header indentation in Markdown output (flat formatting)')
    .option(
      '--to-markdown',
      'Write the processed Markdown to a file (<name>.processed.md when no output name is given)'
    )
    .optionsGroup('Metadata export:')
    .option('--export-yaml', 'Export metadata as YAML')
    .option('--export-json', 'Export metadata as JSON')
    .option(
      '-o, --output-path <path>',
      'Path of the metadata export: a directory, or the file when one format is exported'
    )
    .optionsGroup('Output formats:')
    .option('--html', 'Generate HTML output')
    .option('--pdf', 'Generate PDF output')
    .option('--docx', 'Generate DOCX output')
    .option('--highlight', 'Enable review highlighting in HTML/PDF/DOCX')
    .option('--no-highlight', 'Turn review highlighting off, over processing.highlight')
    .option(
      '--pdf-connector <connector>',
      'PDF backend: auto | puppeteer | system-chrome | weasyprint'
    )
    .option(
      '--no-sandbox',
      'Launch Chrome without its sandbox for PDF output (also LEGAL_MD_NO_SANDBOX=1). Needed in Docker as root; turns off a security layer'
    )
    .option(
      '--format <size>',
      'Page size of PDF/DOCX output: A4 | Letter (default: pdf.format, A4)'
    )
    .option(
      '--archive-source [dir]',
      'Move the source file to an archive directory after processing (default: paths.archive, ./processed)'
    )
    .optionsGroup('Review and debugging:')
    .option(
      '--strict',
      'Exit with code 7 when fields are left unresolved (outputs are still written)'
    )
    .option(
      '--bracketed-as-pending',
      'Count a value such as "[To be defined]" as an unresolved field'
    )
    .option('-d, --debug', 'Enable debug mode (prints the stack trace of an error)')
    .option('--enable-field-tracking', 'Add field tracking spans to markdown output')
    .option(
      '--ast-field-tracking',
      'With field tracking, let the branches be marked (the default; overrides processing.astFieldTracking)'
    )
    .option(
      '--logic-branch-highlighting',
      'With field tracking, mark the branch each condition prints (the default; overrides processing.logicBranchHighlighting)'
    )
    .optionsGroup('Imports and frontmatter:')
    .option(
      '--import-root <dir>',
      'Directory the document may reach besides its own: imports, DOCX images, stylesheet, metadata files (repeatable, adds to paths.imports)',
      (dir: string, dirs: string[]) => [...dirs, path.resolve(dir)],
      []
    )
    .option(
      '--disable-frontmatter-merge',
      'Do not merge the frontmatter of imported files (merged by default, the main document wins)'
    )
    .option('--import-tracing', 'Add HTML comments showing imported content boundaries')
    .option('--log-import-operations', 'Warn about imported frontmatter that is dropped')
    .optionsGroup('AI docs:')
    .option('--llms-txt', 'Print bundled llms.txt for AI agents')
    .action(main);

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
    2  invalid arguments or options, or an invalid configuration
    3  input not found, unreadable, unsupported (.tex, .rst) or outside the allowed directories
       (document, import, image, stylesheet)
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
    legal-md ui [document]            Review in the terminal what a document will write, and the command, then generate it
    legal-md playground               Start local web playground (http://127.0.0.1:7891)
    legal-md install-browser          Download Chrome for PDF output (the only command that downloads a browser)
  `
  );

  return program;
}

/** A document command, parsed and not run. */
export interface ParsedDocumentCommand {
  input?: string;
  output?: string;
  /** What Commander gives */
  raw: DocumentCommandOptions;
  /** What `CliService` is given */
  options: CliOptions;
}

/**
 * Parses the arguments of a document command (no `legal-md`, no subcommand) with
 * the program of the CLI, without running it or printing anything.
 *
 * @throws {UsageError} When the program would reject them
 */
export async function parseDocumentCommand(
  argv: readonly string[]
): Promise<ParsedDocumentCommand> {
  let parsed: ParsedDocumentCommand | undefined;
  const program = createProgram((input, output, raw) => {
    parsed = { input, output, raw, options: cliOptionsFrom(raw) };
  });
  if (program.commands.some(command => command.name() === argv[0])) {
    throw new UsageError(`not a document command: ${argv[0]} is a subcommand`);
  }
  program.exitOverride().configureOutput({ writeOut: () => {}, writeErr: () => {} });
  try {
    await program.parseAsync([...argv], { from: 'user' });
  } catch (error) {
    if (error instanceof CommanderError)
      throw new UsageError(error.message.replace(/^error: /, ''));
    throw error;
  }
  if (!parsed) throw new UsageError(`not a document command: ${argv.join(' ')}`);
  return parsed;
}
