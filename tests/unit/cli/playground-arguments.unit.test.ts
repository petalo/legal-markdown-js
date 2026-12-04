/** The command line of the playground: `legal-md playground` and `legal-md-playground`. */
import { spawn, spawnSync } from 'node:child_process';
import * as path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { main } from '../../../src/cli/playground/index';
import { CLI_PATHS } from '../../utils/cli-paths';

const ROOT = path.resolve(import.meta.dirname, '../../..');
const COMMANDS: [string, string[]][] = [
  ['legal-md playground', [CLI_PATHS.router, 'playground']],
  ['legal-md-playground', ['--import', 'tsx', 'src/cli/playground/index.ts']],
];
// Nothing here may open a browser: there is none to open without a PATH
const env = { ...process.env, PATH: '/nonexistent', NODE_OPTIONS: '', NO_COLOR: '1' };

function run(command: string[], args: string[]) {
  const { status, signal, stdout, stderr } = spawnSync(process.execPath, [...command, ...args], {
    cwd: ROOT,
    env,
    encoding: 'utf8',
    timeout: 20_000,
  });
  return { status, signal, stdout, stderr };
}

/** The first line of a server that starts, which is then interrupted. */
function start(command: string[], args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [...command, ...args], { cwd: ROOT, env });
    let output = '';
    child.stderr.on('data', chunk => reject(new Error(String(chunk))));
    child.stdout.on('data', chunk => {
      output += chunk;
      if (output.includes('Press Ctrl+C')) child.kill();
    });
    child.on('close', () => resolve(output.split('\n')[0]));
  });
}

describe.each(COMMANDS)('%s', (name, command) => {
  it.each(['--help', '-h'])('%s shows the help and starts nothing', flag => {
    const result = run(command, [flag]);
    expect(result).toMatchObject({ status: 0, signal: null, stderr: '' });
    expect(result.stdout).toContain(`Usage: ${name} [options]`);
    expect(result.stdout).toContain('--port <port>');
    expect(result.stdout).toContain('--no-open');
    expect(result.stdout).not.toContain('running at');
  });

  it('asks for help before anything else it is given', () => {
    expect(run(command, ['--port=17900', '--no-open', '--help'])).toMatchObject({
      status: 0,
      stderr: '',
    });
  });

  it.each([
    [['--bogus'], "unknown option '--bogus'"],
    [['extra'], 'too many arguments'],
    [['--port'], 'argument missing'],
    [['--port='], 'between 1 and 65535'],
    [['--port', 'abc'], 'between 1 and 65535'],
    [['--port=80x'], 'between 1 and 65535'],
    [['--port', '0'], 'between 1 and 65535'],
    [['--port=65536'], 'between 1 and 65535'],
    [['--port', '1.5'], 'between 1 and 65535'],
  ])('%s is a usage error', (args, message) => {
    const result = run(command, args);
    expect(result).toMatchObject({ status: 2, signal: null, stdout: '' });
    expect(result.stderr).toContain(message);
  });

  it.each([[['--port', '17903']], [['--port=17903']]])('%s picks the port', async args => {
    expect(await start(command, [...args, '--no-open'])).toMatch(
      /(running at http:\/\/127\.0\.0\.1:17903$|^Port 17903 busy)/
    );
  });
});

describe('main', () => {
  const argv = process.argv;
  afterEach(() => {
    process.argv = argv;
    vi.restoreAllMocks();
  });

  function exits(args: string[]): Promise<void> {
    process.argv = ['node', 'playground', ...args];
    vi.spyOn(process.stdout, 'write').mockReturnValue(true);
    vi.spyOn(process.stderr, 'write').mockReturnValue(true);
    vi.spyOn(process, 'exit').mockImplementation(code => {
      throw new Error(`exit ${code}`);
    });
    return main();
  }

  it.each([
    [['--help'], 'exit 0'],
    [['--port', '0'], 'exit 2'],
    [['--bogus'], 'exit 2'],
  ])('%s ends with %s', async (args, outcome) => {
    await expect(exits(args)).rejects.toThrow(outcome);
  });
});
