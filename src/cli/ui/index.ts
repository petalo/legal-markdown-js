/**
 * `legal-md ui [document]`: a short assistant around an editable summary. What
 * the user chooses is an argv of `legal-md`, parsed by the program of the CLI
 * (`parseDocumentCommand`), so the command shown is exactly the command run.
 * The UI has no option of its own but the format it picks when nothing asks for
 * one (`ui.format`).
 *
 * Exit codes: 0, 2 without a terminal or with bad arguments, 130 on Ctrl-C or
 * Ctrl-D, and those of the CLI for its errors. Prompts and messages go to
 * stderr; stdout gets the paths of the written files, one per line.
 *
 * @module
 */

import * as fs from 'fs';
import { Command, CommanderError } from 'commander';
import { getConfig, loadConfig } from '../../config/index.js';
import { FileNotFoundError } from '../../errors/index.js';
import { resolvePdfConnector } from '../../extensions/generators/pdf-connectors/index.js';
import type { PdfConnectorPreference } from '../../extensions/generators/pdf-connectors/index.js';
import { getPackageVersion } from '../../utils/package-resources.js';
import { printable } from '../../core/options/resolve-options.js';
import { ExitCode, exitCodeFor, formatCliError, UsageError } from '../exit-codes.js';
import { parseDocumentCommand } from '../program.js';
import { CliService, type Inspection, type Plan } from '../service.js';
import { quoteCommand } from '../shell-quote.js';
import { choose, chooseSome, find, say, type, yesNo } from './ask.js';
import { documentArgument, findDocuments, findStylesheets, shown } from './documents.js';
import {
  automaticFormat,
  FORMAT_NAMES,
  FORMATS,
  outputArgument,
  toArgv,
  type Choices,
  type Format,
} from './state.js';
import { describeRequest, formatsOf, renderDone, renderSummary } from './view.js';

const INTERRUPTED = 130;
const TYPE_A_PATH = Symbol('type a path');

/** A run as the summary shows it. */
export interface Review {
  argv: string[];
  service: CliService;
  plan: Plan;
  inspection: Inspection;
}

/** Where the loop goes next. */
type Step = 'choose' | 'request' | 'summary' | { exit: number };

/** Whether stdin and stderr are a terminal that can be redrawn. */
function hasTerminal(): boolean {
  return Boolean(process.stdin.isTTY && process.stderr.isTTY) && process.env.TERM !== 'dumb';
}

function report(error: unknown): number {
  say(formatCliError(error));
  return exitCodeFor(error);
}

/** Plans and inspects the run of these choices, with the program of the CLI. */
export async function review(choices: Choices): Promise<Review> {
  const argv = toArgv(choices);
  const { input, output, options } = await parseDocumentCommand(argv);
  const service = new CliService({ ...options, silent: true });
  const plan = service.plan(input!, output);
  return { argv, service, plan, inspection: await service.inspect(plan) };
}

/** Why the PDF of a plan cannot be made, if it cannot. */
const pdfProblems = new Map<string, Promise<string | undefined>>();
function pdfProblem(connector: PdfConnectorPreference = 'auto'): Promise<string | undefined> {
  if (!pdfProblems.has(connector)) {
    pdfProblems.set(
      connector,
      resolvePdfConnector(connector).then(
        () => undefined,
        (error: Error) => error.message
      )
    );
  }
  return pdfProblems.get(connector)!;
}

/** Whether a file read for the review is still what was reviewed. */
function unchanged({ sources }: Inspection): boolean {
  return sources.every(({ path: file, text }) => {
    if (!file) return true;
    try {
      return fs.readFileSync(file, 'utf8') === text;
    } catch {
      return false;
    }
  });
}

class Session {
  choices?: Choices;
  current?: Review;
  /** The format the UI picked itself, while the user has not changed the formats */
  automatic?: { format: Format; origin: string };
  /** Code of the last failure, for "Exit" */
  code: number = ExitCode.OK;

  async start(argument?: string): Promise<number> {
    let step: Step = argument ? this.open(argument) : 'choose';
    // A document named on the command line that cannot be read ends the UI
    if (argument && !(await this.refresh(this.choices!))) {
      if (exitCodeFor(this.error) === ExitCode.INPUT) return report(this.error);
      step = await this.failed();
    }
    for (;;) {
      if (typeof step === 'object') return step.exit;
      step = await this[step]();
    }
  }

  private open(document: string): Step {
    this.choices = { document, formats: [] };
    this.automatic = undefined;
    this.current = undefined;
    return 'request';
  }

  private async choose(): Promise<Step> {
    const documents = findDocuments();
    const picked = await find<string | typeof TYPE_A_PATH>('Document', term => [
      ...documents
        .map(file => ({ value: file, name: printable(shown(file)) }))
        .filter(option => option.name.toLowerCase().includes(term.toLowerCase())),
      { value: TYPE_A_PATH, name: 'Type a path...' },
    ]);
    if (picked === undefined) return 'choose';
    if (picked !== TYPE_A_PATH) return this.open(documentArgument(picked));
    const typed = await type('Path of the document', text =>
      text ? undefined : 'Type the path of a document'
    );
    return typed === undefined ? 'choose' : this.open(typed);
  }

  /** Asks whether to use what the document asks for, when it asks for something. */
  private async request(): Promise<Step> {
    const choices = this.choices!;
    if (!(await this.refresh({ ...choices, accept: undefined }))) return this.failed();
    const { plan } = this.current!;
    if (plan.request && plan.applied.length > 0) {
      say(`\n${printable(shown(plan.source.path ?? plan.source.name))} asks for (force_commands):`);
      say(`  ${describeRequest(plan.request.commands)}`);
      if (plan.ignored.length > 0) say(`  Not applied: ${plan.ignored.map(printable).join(', ')}`);
      const accept = await choose(
        'Use what it asks for?',
        [
          { value: true, name: 'Yes' },
          { value: false, name: 'No' },
          { value: undefined, name: 'Back' },
        ],
        choices.accept ?? true
      );
      if (accept === undefined) return 'choose';
      choices.accept = accept;
    } else {
      choices.accept = undefined;
    }
    await this.pickFormat();
    return (await this.refresh(choices)) ? 'summary' : this.failed();
  }

  /** The format of `ui.format`, when neither the user nor the document asks for one. */
  private async pickFormat(): Promise<void> {
    const choices = this.choices!;
    if (choices.formats.length > 0 && !this.automatic) return;
    if (this.automatic) choices.formats = [];
    this.automatic = undefined;
    const asked = choices.accept !== false && this.current?.plan.request?.commands;
    if (asked && (asked.html || asked.pdf || asked.docx)) return;
    const setting = getConfig().ui.format;
    const pdfAvailable = setting === 'auto' && !(await pdfProblem(getConfig().pdf.connector));
    const format = automaticFormat(setting, pdfAvailable);
    choices.formats = [format];
    this.automatic = { format, origin: setting === 'auto' ? 'automatic' : 'ui.format' };
  }

  /** Reviews the choices again; on failure, says why and keeps the error. */
  private error?: unknown;
  private async refresh(choices: Choices): Promise<boolean> {
    try {
      this.current = await review(choices);
      this.error = undefined;
      return true;
    } catch (error) {
      this.error = error;
      return false;
    }
  }

  private async failed(): Promise<Step> {
    const code = report(this.error);
    if (this.error instanceof FileNotFoundError) return 'choose';
    const next = await choose('What now?', [
      { value: 'retry', name: 'Retry' },
      { value: 'choose', name: 'Other document' },
      { value: 'exit', name: 'Exit' },
    ]);
    if (next === 'retry') return 'request';
    if (next === 'exit') return { exit: code };
    return 'choose';
  }

  private async summary(): Promise<Step> {
    const choices = this.choices!;
    if (!(await this.refresh(choices))) {
      // An edit made the run invalid: say why, and let it be changed
      say(formatCliError(this.error));
      return this.edit(true);
    }
    return this.edit(false);
  }

  private async edit(broken: boolean): Promise<Step> {
    const choices = this.choices!;
    const { plan, inspection, argv } = this.current!;
    const formats = formatsOf(plan);
    const blocked = broken
      ? 'the last change is not valid'
      : formats.includes('pdf')
        ? await pdfProblem(plan.options.pdfConnector)
        : undefined;
    const fromDocument = (key: keyof Plan['origins']) =>
      !broken && plan.origins[key] === 'document' ? 'set by the document' : undefined;
    const paged = formats.includes('pdf') || formats.includes('docx');
    const formatted = formats.some(format => format !== 'markdown');

    say('');
    say(
      renderSummary({
        plan,
        pending: inspection.unresolvedFields,
        automatic: this.automatic,
        command: `legal-md ${quoteCommand(argv)}`,
        blocked: blocked?.split('\n')[0],
        columns: process.stderr.columns ?? 80,
      })
    );
    say('');
    const action = await choose('What now?', [
      { value: 'generate', name: 'Generate', disabled: blocked ? 'cannot generate' : undefined },
      { value: 'formats', name: 'Formats' },
      ...(formatted
        ? [
            { value: 'highlight', name: 'Highlight', disabled: fromDocument('highlight') },
            { value: 'style', name: 'Style', disabled: fromDocument('css') },
          ]
        : []),
      ...(paged ? [{ value: 'page', name: 'Page', disabled: fromDocument('format') }] : []),
      { value: 'output', name: 'Output' },
      ...(plan.request && choices.accept !== undefined
        ? [{ value: 'request', name: 'What the document asks for' }]
        : []),
      { value: 'choose', name: 'Other document' },
      { value: 'exit', name: 'Exit' },
    ]);
    switch (action) {
      case undefined:
        return plan.request && choices.accept !== undefined ? 'request' : 'choose';
      case 'generate':
        return this.generate();
      case 'formats':
        await this.editFormats(plan);
        return 'summary';
      case 'highlight': {
        const on = await yesNo('Highlight the fields for review?', Boolean(plan.options.highlight));
        if (on !== undefined) choices.highlight = on;
        return 'summary';
      }
      case 'style':
        await this.editStyle();
        return 'summary';
      case 'page': {
        const page = await choose(
          'Page size',
          [
            { value: 'A4' as const, name: 'A4' },
            { value: 'Letter' as const, name: 'Letter' },
          ],
          plan.options.format as 'A4' | 'Letter' | undefined
        );
        if (page) choices.page = page;
        return 'summary';
      }
      case 'output':
        await this.editOutput();
        return 'summary';
      case 'request':
        return 'request';
      case 'choose':
        return 'choose';
      default:
        return { exit: this.code };
    }
  }

  private async editFormats(plan: Plan): Promise<void> {
    const choices = this.choices!;
    const current = formatsOf(plan);
    const picked = await chooseSome(
      'Formats to write',
      FORMATS.map(format => {
        const fixed = format !== 'markdown' && plan.origins[format] === 'document';
        return {
          value: format,
          name: FORMAT_NAMES[format],
          checked: current.includes(format),
          disabled: fixed ? 'asked for by the document' : undefined,
        };
      })
    );
    if (!picked) return;
    choices.formats = picked;
    this.automatic = undefined;
    if (choices.output) choices.output = outputArgument(stripExtension(choices.output), picked);
  }

  private async editStyle(): Promise<void> {
    const choices = this.choices!;
    const other = Symbol('other');
    const picked = await choose<string | symbol>('Stylesheet', [
      { value: '', name: 'The included one' },
      ...findStylesheets().map(file => ({ value: file, name: printable(shown(file)) })),
      { value: other, name: 'Type a path...' },
    ]);
    if (picked === undefined) return;
    if (picked === other) {
      const typed = await type('Path of the stylesheet', text =>
        fs.existsSync(text) ? undefined : 'No such file'
      );
      if (typed) choices.css = typed;
      return;
    }
    choices.css = (picked as string) ? shown(picked as string) : undefined;
  }

  private async editOutput(): Promise<void> {
    const choices = this.choices!;
    say('A name alone goes to paths.output; a path with a directory is relative to here.');
    const typed = await type(
      'Output name (empty for the name of the document)',
      () => undefined,
      choices.output && stripExtension(choices.output)
    );
    if (typed === undefined) return;
    choices.output = typed ? outputArgument(typed, choices.formats) : undefined;
  }

  private async generate(): Promise<Step> {
    const { service, plan, inspection, argv } = this.current!;
    const existing = plan.outputs.filter(output => output.exists);
    if (existing.length > 0) {
      const files = existing.map(output => printable(shown(output.path))).join(', ');
      const overwrite = await yesNo(`Overwrite ${files}?`, false);
      if (!overwrite) return 'summary';
    }
    if (!unchanged(inspection)) {
      say('The document or one of its imports changed since it was reviewed: review it again.');
      return 'request';
    }

    const names = formatsOf(plan).map(format => FORMAT_NAMES[format]);
    say(`Generating ${names.join(', ')}...`);
    const interrupt = () => {
      say('Interrupted: some of the files may have been written.');
      process.exit(INTERRUPTED);
    };
    process.once('SIGINT', interrupt);
    try {
      const { files } = await service.run(plan);
      say(renderDone(inspection.unresolvedFields));
      for (const file of files) process.stdout.write(`${file}\n`);
      say(`To repeat it: legal-md ${quoteCommand(argv)}`);
      this.code = ExitCode.OK;
    } catch (error) {
      this.code = report(error);
      return 'summary';
    } finally {
      process.off('SIGINT', interrupt);
    }
    const next = await choose('What now?', [
      { value: 'choose', name: 'Other document' },
      { value: 'summary', name: 'Back to the summary' },
      { value: 'exit', name: 'Exit' },
    ]);
    if (next === 'exit') return { exit: this.code };
    return next === 'choose' ? 'choose' : 'summary';
  }
}

function stripExtension(name: string): string {
  return name.replace(/\.(?:md|pdf|docx|html)$/i, '');
}

/** The `legal-md ui` command: its arguments, help and version. */
function uiProgram(start: (document?: string) => Promise<void>): Command {
  return new Command('legal-md ui')
    .description(
      'Choose a document, review what will be written and the command that writes it, and generate it'
    )
    .argument('[document]', 'Document to open; without one, choose it from paths.input')
    .version(getPackageVersion(), '-V, --version', 'Output the version number')
    .helpOption('-h, --help', 'Show help')
    .addHelpText(
      'after',
      '\nIt needs a terminal. Exit codes: 0, 2 (no terminal or bad arguments), 130 (Ctrl-C), and those of legal-md --help.'
    )
    .exitOverride()
    .action(start);
}

/**
 * Runs `legal-md ui` with its arguments (after `ui`).
 *
 * @returns The exit code
 */
export async function runUi(argv: readonly string[]): Promise<number> {
  let code: number = ExitCode.OK;
  const program = uiProgram(async document => {
    if (!hasTerminal()) {
      code = report(
        new UsageError('ui needs a terminal; use: legal-md <document> --pdf (see legal-md --help)')
      );
      return;
    }
    try {
      await loadConfig();
      code = await new Session().start(document);
    } catch (error) {
      code = (error as Error).name === 'ExitPromptError' ? INTERRUPTED : report(error);
    }
  });
  try {
    await program.parseAsync([...argv], { from: 'user' });
  } catch (error) {
    if (error instanceof CommanderError) {
      return error.exitCode === 0 ? ExitCode.OK : ExitCode.USAGE;
    }
    throw error;
  }
  return code;
}
