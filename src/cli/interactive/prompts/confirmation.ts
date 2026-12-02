/**
 * @fileoverview Confirmation prompt for Interactive CLI
 */

import { confirm } from '@inquirer/prompts';
import { InteractiveConfig, PlannedRun } from '../types.js';
import type { ForceCommands } from '../../../core/parsers/force-commands-parser.js';
import { formatConfigSummary, formatDocumentRequest } from '../utils/format-helpers.js';

/**
 * Display what a document asks for in `force_commands` and ask whether to use it
 *
 * @param request - The commands of the document
 * @returns Promise resolving to true if the user accepts them
 */
export async function confirmDocumentRequest(request: ForceCommands): Promise<boolean> {
  console.log(formatDocumentRequest(request));

  return confirm({
    message: 'Use the configuration this document asks for?',
    default: false,
  });
}

/**
 * Display configuration summary and ask for user confirmation
 *
 * @param config - Interactive configuration object
 * @param plan - What the configuration would do
 * @returns Promise resolving to true if user confirms, false otherwise
 */
export async function confirmConfiguration(
  config: InteractiveConfig,
  plan?: PlannedRun
): Promise<boolean> {
  console.log(formatConfigSummary(config, plan));

  const confirmed = await confirm({
    message: 'Proceed with this configuration?',
    default: true,
  });

  return confirmed;
}
