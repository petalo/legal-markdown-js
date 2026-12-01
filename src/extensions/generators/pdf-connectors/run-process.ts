import { spawn } from 'child_process';

/** Default time a renderer process may run before it is killed. */
export const DEFAULT_RENDER_TIMEOUT_MS = 60_000;

/**
 * Run a renderer executable to completion, killing it if it does not finish in time.
 *
 * A renderer that hangs (a stuck Chrome, a WeasyPrint stalled on a resource)
 * would otherwise keep the whole conversion waiting forever.
 *
 * @param executablePath - Program to run
 * @param args - Its arguments
 * @param options - `label` names the renderer in errors; `timeoutMs` bounds its run time
 * @throws {Error} When the process cannot start, exits non-zero, or exceeds the timeout
 */
export function runRenderProcess(
  executablePath: string,
  args: string[],
  options: { label: string; timeoutMs?: number }
): Promise<void> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_RENDER_TIMEOUT_MS;

  return new Promise<void>((resolve, reject) => {
    // A new process group lets us stop the browser's helper processes with it.
    const useGroup = process.platform !== 'win32';
    const child = spawn(executablePath, args, { stdio: 'ignore', detached: useGroup });
    let settled = false;

    const killTree = (): void => {
      try {
        if (useGroup && child.pid) {
          process.kill(-child.pid, 'SIGKILL');
        } else {
          child.kill('SIGKILL');
        }
      } catch {
        child.kill('SIGKILL');
      }
    };

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      killTree();
      reject(
        new Error(
          `${options.label} did not finish within ${Math.round(timeoutMs / 1000)}s and was stopped. ` +
            'The document may be too large or the renderer is stuck; try again or use another --pdf-connector.'
        )
      );
    }, timeoutMs);

    child.on('error', error => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(error);
    });

    child.on('exit', code => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (code === 0) {
        resolve();
        return;
      }
      reject(new Error(`${options.label} exited with code ${code ?? 'unknown'}`));
    });
  });
}
