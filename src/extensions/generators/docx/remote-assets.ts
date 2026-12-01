/**
 * @fileoverview Bounded download of remote assets for DOCX generation.
 *
 * The DOCX generator downloads the logo named by `--logo-filename` and every
 * remote `<img>`. A plain `fetch` has no deadline: a server or proxy that
 * accepts the connection and never answers keeps the CLI waiting forever
 * with no output. The compiled binary hit this with the default stylesheet,
 * whose logo is a remote URL, because Bun routes `fetch` through
 * `HTTPS_PROXY`. Every remote download in the DOCX path goes through
 * {@link fetchRemoteAsset}, which gives up after
 * {@link REMOTE_ASSET_TIMEOUT_MS}, logs a warning and lets the document be
 * written without that asset.
 */

import { logger } from '../../../utils/logger.js';

/** Longest wait, connection and body included, for one remote asset. */
export const REMOTE_ASSET_TIMEOUT_MS = 10_000;

/** Whether `source` is an `http:` or `https:` URL. */
export function isRemoteAsset(source: string): boolean {
  return source.startsWith('http://') || source.startsWith('https://');
}

/**
 * Download a remote asset with a deadline.
 *
 * @param url - `http:` or `https:` URL of the asset
 * @param timeoutMs - deadline for the whole download, body included
 * @returns the bytes, or `undefined` when the server answers with an error
 * status, the request fails or the deadline passes (each logged as a warning)
 */
export async function fetchRemoteAsset(
  url: string,
  timeoutMs: number = REMOTE_ASSET_TIMEOUT_MS
): Promise<Buffer | undefined> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
    if (!response.ok) {
      logger.warn('Skipping remote asset for DOCX: server answered with an error', {
        url,
        status: response.status,
      });
      return undefined;
    }
    // The signal also bounds reading the body.
    return Buffer.from(await response.arrayBuffer());
  } catch (error) {
    const timedOut =
      error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
    logger.warn(
      timedOut
        ? `Skipping remote asset for DOCX: no answer within ${timeoutMs} ms`
        : 'Skipping remote asset for DOCX: request failed',
      { url, error: error instanceof Error ? error.message : String(error) }
    );
    return undefined;
  }
}
