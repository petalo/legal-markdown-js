/**
 * `legal-md init`: interactive creation of a configuration file.
 *
 * Kept separate from `index.ts` so it can be tested without running the whole
 * CLI. It never overwrites an existing file without confirmation, and it
 * refuses to prompt when there is no terminal.
 *
 * @module
 */

import * as fs from 'fs';
import chalk from 'chalk';
import { confirm, input as promptInput, select } from '@inquirer/prompts';
import { clearConfigCache, getConfig, loadConfig, validateConfig } from '../config/index.js';
import { exitCodeFor, formatCliError, UsageError } from './exit-codes.js';

export interface InitOptions {
  /** Write to the global config file. */
  global?: boolean;
  /** Accept the defaults (current values), ask nothing, and allow overwriting. */
  yes?: boolean;
}

export interface InitDeps {
  /** Whether stdin and stdout are both terminals. */
  isTTY: boolean;
  getProjectConfigPath: () => string;
  getGlobalConfigPath: () => string;
  writeConfigFile: (configPath: string, config: Record<string, unknown>) => void;
}

export interface InitResult {
  /** `true` when a file was written. */
  written: boolean;
  /** Process exit code the caller should use (0 on success or user decline). */
  exitCode: number;
  configPath?: string;
}

export async function runInit(options: InitOptions, deps: InitDeps): Promise<InitResult> {
  if (!deps.isTTY && !options.yes) {
    const error = new UsageError(
      'init needs a terminal to ask questions; use --yes to write the defaults.'
    );
    console.error(chalk.red(formatCliError(error)));
    return { written: false, exitCode: exitCodeFor(error) };
  }

  await loadConfig();
  const current = getConfig();
  const interactive = !options.yes;

  const scope = options.global
    ? 'global'
    : options.yes
      ? 'project'
      : await select({
          message: 'Where should configuration be saved?',
          choices: [
            { name: 'Project (.legalmdrc.yaml)', value: 'project' },
            { name: 'Global (~/.config/legal-md/config.yaml)', value: 'global' },
          ],
        });

  const configPath = scope === 'global' ? deps.getGlobalConfigPath() : deps.getProjectConfigPath();

  if (interactive && fs.existsSync(configPath)) {
    const overwrite = await confirm({
      message: `${configPath} already exists. Overwrite it?`,
      default: false,
    });
    if (!overwrite) {
      console.log(chalk.yellow(`Left ${configPath} unchanged.`));
      return { written: false, exitCode: 0, configPath };
    }
  }

  const ask = async (message: string, fallback: string): Promise<string> =>
    interactive ? promptInput({ message, default: fallback }) : fallback;

  const images = await ask('Images directory', current.paths.images);
  const styles = await ask('Styles directory', current.paths.styles);
  const inputDir = await ask('Default input directory', current.paths.input);
  const outputDir = await ask('Default output directory', current.paths.output);
  const archiveDir = await ask('Archive directory', current.paths.archive);

  const logLevel = interactive
    ? await select({
        message: 'Log level',
        default: current.logging.level,
        choices: [
          { name: 'error', value: 'error' },
          { name: 'warn', value: 'warn' },
          { name: 'info', value: 'info' },
          { name: 'debug', value: 'debug' },
        ],
      })
    : current.logging.level;

  const debug = interactive
    ? await confirm({ message: 'Enable debug logging?', default: current.logging.debug })
    : current.logging.debug;

  const validationMode = interactive
    ? await select({
        message: 'Validation mode',
        default: current.processing.validationMode,
        choices: [
          { name: 'auto', value: 'auto' },
          { name: 'strict', value: 'strict' },
          { name: 'permissive', value: 'permissive' },
        ],
      })
    : current.processing.validationMode;

  const config = validateConfig({
    ...current,
    paths: {
      ...current.paths,
      images,
      styles,
      input: inputDir,
      output: outputDir,
      archive: archiveDir,
    },
    logging: { ...current.logging, level: logLevel, debug },
    processing: { ...current.processing, validationMode },
  });

  // `LegalMdConfig` is structurally compatible with `Record<string, unknown>`
  // but nominally distinct, so the cast satisfies the writer's signature.
  deps.writeConfigFile(configPath, config as unknown as Record<string, unknown>);
  clearConfigCache();
  await loadConfig();
  console.log(chalk.green(`✅ Configuration written to ${configPath}`));
  return { written: true, exitCode: 0, configPath };
}
