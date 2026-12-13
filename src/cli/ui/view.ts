/**
 * What `legal-md ui` shows, as text: the summary of a run and its result. Every
 * value that comes from the document goes through `printable`, so a document
 * cannot add lines or control the terminal.
 *
 * @module
 */

import { printable } from '../../core/options/resolve-options.js';
import { COMMAND_FLAGS, type ParsedCommands } from '../../core/parsers/force-commands-parser.js';
import type { Plan, ValueOrigin } from '../service.js';
import { shown } from './documents.js';
import { FORMATS, FORMAT_NAMES, type Format } from './state.js';

const ORIGINS: Readonly<Record<ValueOrigin, string>> = {
  given: 'chosen',
  document: 'from the document',
  environment: 'environment',
  project: 'project configuration',
  global: 'global configuration',
  default: 'default',
};

/** Pending fields named in the summary; the rest are counted. */
const NAMED_PENDING = 5;
/** Below this width the origin goes after the value instead of in a column. */
const WIDE = 60;

export interface SummaryView {
  plan: Plan;
  /** Fields the document leaves unresolved */
  pending: readonly string[];
  /** The format the UI picked itself, and why */
  automatic?: { format: Format; origin: string };
  /** The command, quoted */
  command: string;
  /** Why it cannot be generated */
  blocked?: string;
  columns: number;
}

/** The formats a plan writes. */
export function formatsOf({ options, files }: Plan): Format[] {
  const markdown = Boolean(options.toMarkdown) || files.some(file => /\.md$/i.test(file));
  return FORMATS.filter(format => (format === 'markdown' ? markdown : options[format]));
}

/** What the document asks for, as options. */
export function describeRequest(commands: ParsedCommands): string {
  const first: (keyof ParsedCommands)[] = ['pdf', 'docx', 'html', 'highlight'];
  const keys = Object.keys(COMMAND_FLAGS) as (keyof ParsedCommands)[];
  return [...first, ...keys.filter(key => !first.includes(key))]
    .filter(key => commands[key] !== undefined)
    .map(key => {
      const value = commands[key];
      return value === true ? COMMAND_FLAGS[key] : `${COMMAND_FLAGS[key]} ${printable(value)}`;
    })
    .join(' ');
}

/** "3: a, b, c", with the rest counted. */
function describePending(fields: readonly string[]): string {
  if (fields.length === 0) return 'none';
  const named = fields.slice(0, NAMED_PENDING).map(printable).join(', ');
  const more = fields.length - NAMED_PENDING;
  return `${fields.length}: ${named}${more > 0 ? ` and ${more} more` : ''}`;
}

function origin(plan: Plan, key: keyof Plan['origins']): string {
  return ORIGINS[plan.origins[key] ?? 'default'];
}

function formatRow(view: SummaryView): [string, string] {
  const formats = formatsOf(view.plan);
  const origins = new Set(
    formats.map(format => {
      if (format === 'markdown') return ORIGINS.given;
      if (format === view.automatic?.format && view.plan.origins[format] === 'given') {
        return view.automatic.origin;
      }
      return origin(view.plan, format);
    })
  );
  return [
    formats.map(format => FORMAT_NAMES[format]).join(', ') || 'none',
    [...origins].join(', '),
  ];
}

/** The rows of the summary: label, value and, where it has one, origin. */
export function summaryRows(view: SummaryView): [string, string, string?][] {
  const { plan } = view;
  const { options } = plan;
  const formats = formatsOf(plan);
  const formatted = formats.some(format => format !== 'markdown');
  const rows: [string, string, string?][] = [['Formats', ...formatRow(view)]];
  if (formatted) {
    rows.push(['Highlight', options.highlight ? 'yes' : 'no', origin(plan, 'highlight')]);
    const css = options.documentCss ?? options.css;
    rows.push(['Style', css ? printable(css) : 'the included one', origin(plan, 'css')]);
  }
  if (formats.includes('pdf') || formats.includes('docx')) {
    const page = `${options.format ?? 'A4'}${options.landscape ? ', landscape' : ''}`;
    rows.push(['Page', page, origin(plan, 'format')]);
  }
  if (plan.request) {
    const asked = describeRequest(plan.request.commands);
    const used = plan.applied.length > 0 ? 'used' : 'not used';
    if (asked) rows.push(['Document', asked, used]);
    const ignored = plan.applied.length > 0 ? plan.ignored : plan.request.ignored;
    if (ignored.length > 0) rows.push(['', `Not applied: ${ignored.map(printable).join(', ')}`]);
  }
  rows.push(['Pending', describePending(view.pending)]);
  plan.outputs.forEach(({ path, exists }, index) =>
    rows.push([index === 0 ? 'Writes' : '', printable(shown(path)), exists ? 'EXISTS' : undefined])
  );
  rows.push(['Command', view.command]);
  return rows;
}

/** The summary of a run, before it is generated. */
export function renderSummary(view: SummaryView): string {
  const rows = summaryRows(view);
  const wide = view.columns >= WIDE;
  const width = Math.min(30, Math.max(...rows.map(([, value]) => value.length)));
  const lines = rows.map(([label, value, from]) => {
    const head = `  ${label.padEnd(11)}`;
    if (!from) return `${head}${value}`;
    return wide && value.length <= width
      ? `${head}${value.padEnd(width)}  ${from}`
      : `${head}${value} (${from})`;
  });
  const title = printable(shown(view.plan.source.path ?? view.plan.source.name));
  return [title, ...lines, ...(view.blocked ? [`  Cannot generate: ${view.blocked}`] : [])].join(
    '\n'
  );
}

/** What is said on stderr once a run is done; the files go to stdout. */
export function renderDone(pending: readonly string[]): string {
  if (pending.length === 0) return 'Done.';
  const noun = pending.length === 1 ? 'field' : 'fields';
  return `Done (${pending.length} ${noun} pending):`;
}
