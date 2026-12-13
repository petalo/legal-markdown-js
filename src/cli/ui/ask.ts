/**
 * The questions of `legal-md ui`: the only module that uses Inquirer. Prompts
 * are drawn on stderr, so stdout carries only the paths of the written files.
 * Esc goes back (`undefined`); Ctrl-C and Ctrl-D reject with `ExitPromptError`.
 *
 * @module
 */

import { checkbox, confirm, input, search, select } from '@inquirer/prompts';

type Context = { output: NodeJS.WritableStream; signal: AbortSignal };

export interface Option<T> {
  value: T;
  name: string;
  /** Why it cannot be chosen */
  disabled?: string;
}

/** Asks with Esc as "back": the answer, or `undefined`. */
async function withBack<T>(ask: (context: Context) => Promise<T>): Promise<T | undefined> {
  const controller = new AbortController();
  const onKey = (_: string, key?: { name?: string }) => {
    if (key?.name === 'escape') controller.abort();
  };
  process.stdin.on('keypress', onKey);
  try {
    return await ask({ output: process.stderr, signal: controller.signal });
  } catch (error) {
    if ((error as Error).name === 'AbortPromptError') return undefined;
    throw error;
  } finally {
    process.stdin.off('keypress', onKey);
  }
}

/** One of `options`. */
export function choose<T>(
  message: string,
  options: readonly Option<T>[],
  preselected?: T
): Promise<T | undefined> {
  return withBack(context =>
    select(
      {
        message,
        choices: options.map(({ value, name, disabled }) => ({ value, name, disabled })),
        default: preselected,
        pageSize: 12,
        loop: false,
      },
      context
    )
  );
}

/** Some of `options`; at least one. */
export function chooseSome<T>(
  message: string,
  options: readonly (Option<T> & { checked: boolean })[]
): Promise<T[] | undefined> {
  return withBack(context =>
    checkbox(
      {
        message,
        choices: options.map(({ value, name, disabled, checked }) => ({
          value,
          name,
          checked,
          disabled,
        })),
        required: true,
      },
      context
    )
  );
}

/** One of `options`, filtered by what is typed. */
export function find<T>(
  message: string,
  options: (term: string) => Option<T>[]
): Promise<T | undefined> {
  return withBack(context =>
    search({ message, source: term => options(term ?? ''), pageSize: 12 }, context)
  );
}

/** A line of text; `validate` gives the reason it is not valid. */
export function type(
  message: string,
  validate: (text: string) => string | undefined,
  preset?: string
): Promise<string | undefined> {
  return withBack(context =>
    input({ message, default: preset, validate: text => validate(text.trim()) ?? true }, context)
  ).then(text => text?.trim());
}

/** Yes or no, with `preselected` marked. */
export function yesNo(message: string, preselected: boolean): Promise<boolean | undefined> {
  return withBack(context => confirm({ message, default: preselected }, context));
}

/** Text that is not a question. */
export function say(text: string): void {
  process.stderr.write(`${text}\n`);
}
