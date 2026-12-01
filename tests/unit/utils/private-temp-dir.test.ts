import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
import {
  createPrivateTempDir,
  withPrivateTempDir,
  liveTempDirCount,
} from '../../../src/utils/private-temp-dir';

const mode = (p: string) => fs.statSync(p).mode & 0o777;

describe('private temp dir', () => {
  it('creates a unique directory under the system temp dir with mode 0700', async () => {
    const a = await createPrivateTempDir();
    const b = await createPrivateTempDir();
    try {
      expect(a.path).not.toBe(b.path);
      expect(path.dirname(fs.realpathSync(a.path))).toBe(fs.realpathSync(os.tmpdir()));
      if (process.platform !== 'win32') {
        expect(mode(a.path)).toBe(0o700);
      }
    } finally {
      await a.dispose();
      await b.dispose();
    }
  });

  it('writes files that nobody but the owner can read', async () => {
    await withPrivateTempDir(async dir => {
      const file = await dir.writeFile('doc.html', '<p>secret</p>');
      expect(fs.readFileSync(file, 'utf8')).toBe('<p>secret</p>');
      if (process.platform !== 'win32') {
        expect(mode(file) & 0o077).toBe(0);
      }
    });
  });

  it('rejects file names that would escape the directory', async () => {
    await withPrivateTempDir(async dir => {
      await expect(dir.writeFile('../escape.html', 'x')).rejects.toThrow(/outside/i);
      await expect(dir.writeFile('sub/escape.html', 'x')).rejects.toThrow(/outside/i);
    });
  });

  it('removes the directory with its contents when the callback returns', async () => {
    let seen = '';
    await withPrivateTempDir(async dir => {
      seen = dir.path;
      await dir.writeFile('a.html', 'x');
    });
    expect(fs.existsSync(seen)).toBe(false);
  });

  it('removes the directory when the callback throws and rethrows the error', async () => {
    let seen = '';
    await expect(
      withPrivateTempDir(async dir => {
        seen = dir.path;
        await dir.writeFile('a.html', 'x');
        throw new Error('render failed');
      })
    ).rejects.toThrow('render failed');
    expect(fs.existsSync(seen)).toBe(false);
  });

  it('dispose is idempotent and stops tracking the directory', async () => {
    const before = liveTempDirCount();
    const dir = await createPrivateTempDir();
    expect(liveTempDirCount()).toBe(before + 1);
    await dir.dispose();
    await dir.dispose();
    expect(liveTempDirCount()).toBe(before);
  });

  it.skipIf(process.platform === 'win32')(
    'removes the directory when the process is terminated by a signal',
    () => {
      const modulePath = fileURLToPath(
        new URL('../../../src/utils/private-temp-dir.ts', import.meta.url)
      );
      const script = `
        import { createPrivateTempDir } from ${JSON.stringify(modulePath)};
        const dir = await createPrivateTempDir();
        await dir.writeFile('doc.html', 'secret');
        process.stdout.write(dir.path + '\\n');
        setInterval(() => {}, 1000);
        process.kill(process.pid, 'SIGTERM');
      `;
      // `node --import tsx` runs the script in this very process (the tsx launcher would relay the signal)
      const result = spawnSync(
        process.execPath,
        ['--import', 'tsx', '--input-type=module', '-e', script],
        {
          encoding: 'utf8',
          timeout: 30000,
        }
      );
      const printed = result.stdout.trim().split('\n')[0];
      expect(printed.startsWith(os.tmpdir())).toBe(true);
      expect(result.signal).toBe('SIGTERM');
      expect(fs.existsSync(printed)).toBe(false);
    }
  );
});
