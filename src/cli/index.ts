#!/usr/bin/env node

/**
 * Command Line Interface for Legal Markdown Processing
 *
 * Parses the arguments of the process with the program of `program.ts` and runs
 * it. See `legal-md --help`.
 *
 * @example
 * ```bash
 * legal-md input.md output.md
 * legal-md input.md --pdf --highlight --title "Contract"
 * cat input.md | legal-md --stdin --stdout
 * ```
 *
 * @module
 */

import { createProgram } from './program.js';

createProgram().parse();
