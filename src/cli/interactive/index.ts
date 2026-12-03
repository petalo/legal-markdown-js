#!/usr/bin/env node

/**
 * Interactive CLI for Legal Markdown Processing
 *
 * This module provides an interactive command-line interface for Legal Markdown
 * processing, guiding users through file selection, format options, and processing
 * configuration with intuitive prompts.
 *
 * Features:
 * - Interactive file selection with recursive directory scanning
 * - Multiple output format selection (HTML, PDF, DOCX, Markdown, Metadata)
 * - Conditional processing options based on selected formats
 * - CSS file selection for HTML/PDF/DOCX styling
 * - Configuration confirmation and summary display
 * - Integration with existing CliService for processing
 *
 * @example
 * ```bash
 * # Launch interactive mode
 * legal-md ui
 * ```
 */

import { Command } from 'commander';
import chalk from 'chalk';
import { selectInputFile } from './prompts/file-selector.js';
import { selectOutputFormats } from './prompts/output-format.js';
import { promptProcessingOptions } from './prompts/processing-options.js';
import { selectCssFile } from './prompts/css-selector.js';
import { promptOutputFilename } from './prompts/filename.js';
import { promptArchiveOptions } from './prompts/archive-options.js';
import { confirmConfiguration, confirmDocumentRequest } from './prompts/confirmation.js';
import { InteractiveService } from './service.js';
import { InteractiveConfig } from './types.js';
import { formatSuccessMessage, formatErrorMessage } from './utils/format-helpers.js';
import { readFileSync as readFileSyncUtil } from '../../utils/index.js';
import { parseYamlFrontMatter } from '../../core/parsers/yaml-parser.js';
import { readForceCommands, type ForceCommands } from '../../core/parsers/force-commands-parser.js';
import { exitCodeFor, formatCliError, UsageError } from '../exit-codes.js';
import { getPackageVersion } from '../../utils/package-resources.js';
import { loadConfig } from '../../config/index.js';

const version = getPackageVersion();

/** What a document asks for in `force_commands`, or `null`. */
function readDocumentRequest(inputFile: string): ForceCommands | null {
  const { metadata } = parseYamlFrontMatter(readFileSyncUtil(inputFile), inputFile);
  return readForceCommands(metadata ?? {});
}

/** The configuration of a document that chooses its own output formats. */
function configFromDocument(
  inputFile: string,
  { html = false, pdf = false, docx = false }: ForceCommands['commands']
): InteractiveConfig {
  return {
    inputFile,
    outputFormats: { html, pdf, docx, markdown: false, metadata: false },
    processingOptions: { debug: false, fieldTracking: false, highlight: false },
    archiveOptions: { enabled: false },
    useDocumentCommands: true,
  };
}

/** Shows what is about to happen and, if the user agrees, does it. */
async function confirmAndRun(config: InteractiveConfig): Promise<void> {
  const service = new InteractiveService(config);
  const confirmed = await confirmConfiguration(config, service.plan(config.inputFile));

  if (!confirmed) {
    console.log(chalk.yellow('\n❌ Operation cancelled.\n'));
    return;
  }

  const result = await service.processFile(config.inputFile);
  console.log(formatSuccessMessage(result.outputFiles, result.archiveResult));
}

/**
 * Continue with the interactive flow after file selection
 *
 * @param inputFile - Path to the selected input file
 */
async function continueInteractiveFlow(inputFile: string): Promise<void> {
  // A document only configures its own processing if the user agrees
  const request = readDocumentRequest(inputFile);
  const asksSomething = request !== null && Object.keys(request.commands).length > 0;
  const useDocumentCommands = asksSomething && (await confirmDocumentRequest(request));
  if (request && useDocumentCommands) {
    const { html, pdf, docx } = request.commands;
    if (html || pdf || docx) {
      await confirmAndRun(configFromDocument(inputFile, request.commands));
      return;
    }
  }

  // Normal interactive flow
  // Step 2: Select output formats
  const outputFormats = await selectOutputFormats();

  // Step 3: Configure processing options
  const processingOptions = await promptProcessingOptions(outputFormats);

  // Step 4: Select CSS file (if needed)
  const cssFile = await selectCssFile(outputFormats);

  // Step 5: Enter output filename
  const outputFilename = await promptOutputFilename(inputFile);

  // Step 6: Configure archive options
  const archiveResult = await promptArchiveOptions();
  const archiveOptions = {
    enabled: archiveResult.enableArchiving,
    directory: archiveResult.archiveDirectory,
  };

  await confirmAndRun({
    inputFile,
    outputFilename,
    outputFormats,
    processingOptions,
    archiveOptions,
    cssFile,
    useDocumentCommands,
  });
}

/**
 * Main interactive flow that guides users through the complete Legal Markdown processing workflow
 *
 * This function orchestrates the entire interactive experience by:
 * 1. Displaying welcome message and scanning for input files
 * 2. Prompting for file selection from available documents
 * 3. Collecting output format preferences (PDF, HTML, DOCX, Markdown, Metadata)
 * 4. Gathering processing options based on selected formats
 * 5. Optional CSS file selection for styling
 * 6. Output filename specification
 * 7. Archive options configuration
 * 8. Configuration confirmation and processing execution
 *
 * @returns Promise that resolves when the interactive flow completes
 * @throws Error when processing fails or user cancels operation
 */
async function runInteractiveMode(): Promise<void> {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    const error = new UsageError(
      'ui needs a terminal to ask questions. Without one use: legal-md <input> [output], or: ... | legal-md --stdin. See legal-md --help.'
    );
    console.error(chalk.red(formatCliError(error)));
    process.exit(exitCodeFor(error));
  }

  try {
    await loadConfig();

    console.log(chalk.bold.blue('\n🎯 Legal Markdown Interactive CLI\n'));
    console.log(chalk.gray('Follow the prompts to configure your document processing.\n'));

    // Step 1: Select input file
    const inputFile = await selectInputFile();

    // Continue with the rest of the flow
    await continueInteractiveFlow(inputFile);
  } catch (error) {
    if (error instanceof Error && error.message.includes('User force closed')) {
      console.log(chalk.yellow('\n👋 Goodbye!\n'));
      return;
    }

    console.log(formatErrorMessage(error instanceof Error ? error.message : String(error)));
    process.exit(exitCodeFor(error));
  }
}

// Create program
const program = new Command();

// Setup CLI information
program
  .name('legal-md ui')
  .description(
    'Interactive CLI for Legal Markdown document processing (experimental: it may change in a minor version)'
  )
  .version(version)
  .action(async () => {
    await runInteractiveMode();
  });

// Parse command line arguments
program.parse();
