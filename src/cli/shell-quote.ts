/**
 * An argv as text that a shell turns back into the same argv: POSIX quoting,
 * with `$'…'` (bash, zsh) when an argument holds a control character, and
 * PowerShell quoting on Windows.
 *
 * @module
 */

/** What needs no quotes in any shell. */
const SAFE = /^[\w@%+=:,./-]+$/;
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/;

function ansiC(arg: string): string {
  const escaped = [...arg]
    .map(char => {
      if (char === '\\' || char === "'") return `\\${char}`;
      if (!CONTROL.test(char)) return char;
      return `\\x${char.codePointAt(0)!.toString(16).padStart(2, '0')}`;
    })
    .join('');
  return `$'${escaped}'`;
}

/** One argument, quoted for a POSIX shell. */
export function quotePosix(arg: string): string {
  if (SAFE.test(arg)) return arg;
  if (CONTROL.test(arg)) return ansiC(arg);
  return `'${arg.replace(/'/g, `'\\''`)}'`;
}

/** One argument, quoted for PowerShell. */
export function quotePowerShell(arg: string): string {
  if (SAFE.test(arg)) return arg;
  return `'${arg.replace(/['‘’‚‛]/g, quote => quote + quote)}'`;
}

/** The argv as one line for the shell of this platform. */
export function quoteCommand(argv: readonly string[], platform = process.platform): string {
  const quote = platform === 'win32' ? quotePowerShell : quotePosix;
  return argv.map(quote).join(' ');
}
