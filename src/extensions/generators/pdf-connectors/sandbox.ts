/**
 * @fileoverview Chrome sandbox opt-out.
 *
 * Chrome's sandbox stays on. It is switched off only on request, because some
 * environments cannot run it (a container running as root, a kernel without
 * unprivileged user namespaces). The request is the `noSandbox` option of the
 * caller, the `--no-sandbox` flag of the CLI, or this environment variable.
 */

/** Environment variable that turns Chrome's sandbox off for PDF rendering. */
export const NO_SANDBOX_ENV = 'LEGAL_MD_NO_SANDBOX';

/**
 * Whether Chrome must be launched without its sandbox.
 *
 * @param explicit - The caller's own choice; `true` or `false` beats the environment
 * @param env - Environment to read (defaults to the process environment)
 */
export function resolveNoSandbox(
  explicit?: boolean,
  env: Record<string, string | undefined> = process.env
): boolean {
  if (explicit !== undefined) {
    return explicit;
  }
  const value = env[NO_SANDBOX_ENV]?.trim().toLowerCase();
  return value !== undefined && value !== '' && !['0', 'false', 'no', 'off'].includes(value);
}

/** What to tell the user when Chrome fails to start. */
export const SANDBOX_HINT =
  `If Chrome cannot start its sandbox (a container running as root, or a kernel without ` +
  `unprivileged user namespaces), rerun with --no-sandbox or set ${NO_SANDBOX_ENV}=1. ` +
  `This turns off a security layer: do it only for documents you trust.`;
