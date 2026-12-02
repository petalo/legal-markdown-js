/**
 * Interactive Service for Legal Markdown CLI
 *
 * Maps the answers of the interactive UI to the options of `CliService`, which
 * resolves them and runs the document exactly as the command line does.
 */

import * as path from 'path';
import { RESOLVED_PATHS } from '../../constants/index.js';
import { InteractiveConfig, PlannedRun, ProcessingResult } from './types.js';
import { CliService, type CliOptions } from '../service.js';

/**
 * Service for handling interactive CLI processing
 */
export class InteractiveService {
  private config: InteractiveConfig;

  /**
   * Creates a new interactive service instance
   *
   * @param config - Interactive configuration from user prompts
   */
  constructor(config: InteractiveConfig) {
    this.config = config;
  }

  /** What the answers give; what they leave open is `undefined`. */
  private toCliOptions(): CliOptions {
    const { outputFormats, processingOptions, archiveOptions, cssFile, outputFilename } =
      this.config;
    const yes = (answer: boolean) => answer || undefined;
    const { html, pdf, docx, markdown, metadata } = outputFormats;
    // With the document in charge, not asked is not the same as answered "no"
    const honored = this.config.useDocumentCommands === true;
    // Without a file name the questions were not asked; highlighting is asked about
    // only for a formatted output
    const askedHighlight = Boolean(outputFilename && (html || pdf || docx));

    return {
      importRoots: RESOLVED_PATHS.IMPORT_ROOTS,
      honorForceCommands: honored,
      debug: yes(processingOptions.debug),
      verbose: yes(processingOptions.debug),
      silent: true,
      html: yes(html),
      pdf: yes(pdf),
      docx: yes(docx),
      toMarkdown: yes(markdown),
      renameMarkdownOverSource: true,
      metadataOnly: metadata && !markdown && !html && !pdf && !docx,
      exportMetadata: yes(metadata),
      exportFormat: 'yaml',
      exportPath:
        metadata && outputFilename
          ? path.join(RESOLVED_PATHS.DEFAULT_OUTPUT_DIR, `${outputFilename}-metadata.yaml`)
          : undefined,
      highlight: honored ? yes(processingOptions.highlight) : processingOptions.highlight,
      enableFieldTracking: yes(processingOptions.fieldTracking),
      enableFieldTrackingInMarkdown: yes(processingOptions.fieldTracking),
      css: cssFile ? path.join(RESOLVED_PATHS.STYLES_DIR, cssFile) : undefined,
      title: outputFilename,
      chosen: {
        // The file name, which is not a title the user chose
        title: undefined,
        highlight: askedHighlight ? processingOptions.highlight : undefined,
      },
      archiveSource: archiveOptions.enabled ? archiveOptions.directory || true : undefined,
    };
  }

  private get outputPath(): string | undefined {
    const { outputFilename } = this.config;
    // The extension is replaced by that of each format
    return outputFilename && `${outputFilename}.md`;
  }

  /**
   * What `processFile` would do, without doing it
   *
   * @param inputFile - Absolute path to the input file
   */
  public plan(inputFile: string): PlannedRun {
    return new CliService(this.toCliOptions()).plan(inputFile, this.outputPath);
  }

  /**
   * Processes the input file and returns generated output files and archive results
   *
   * @param inputFile - Absolute path to the input file
   * @returns Promise resolving to processing results including output files and archive info
   */
  public async processFile(inputFile: string): Promise<ProcessingResult> {
    const { files, archive } = await new CliService(this.toCliOptions()).processFile(
      inputFile,
      this.outputPath
    );

    // Archived Markdown files are listed with the rest
    const archived = archive?.success
      ? [
          ...new Set([
            archive.archivedOriginalPath,
            archive.archivedProcessedPath,
            archive.archivedPath,
          ]),
        ].filter((file): file is string => file?.endsWith('.md') === true)
      : [];

    return {
      outputFiles: [...files, ...archived],
      archiveResult: archive,
    };
  }
}
