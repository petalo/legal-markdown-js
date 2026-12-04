/**
 * Package resources resolve from the package, not from the working directory
 * (F21, F53, F74 highlight path).
 *
 * Each command runs from an empty directory outside the repository, as an
 * installed copy does: the default and highlight stylesheets must be embedded
 * in the output and `--version` must print the package version. The compiled
 * binary target runs when `LEGAL_MD_BINARY` is set.
 */
import { exec } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { promisify } from 'util';
import { NODE_CLI, ROOT, resolveBinaryCommand } from './cli-target-command.js';

const execAsync = promisify(exec);

const BINARY_CMD = resolveBinaryCommand();
const TARGETS = [
  { name: 'node', cmd: `node "${NODE_CLI}"` },
  ...(BINARY_CMD ? [{ name: 'binary', cmd: BINARY_CMD }] : []),
];

const PACKAGE_VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'))
  .version as string;

let tmpDir: string;

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'legal-md-package-assets-'));
});

afterEach(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

function styleBlock(html: string): string {
  return html.match(/<style>([\s\S]*?)<\/style>/)?.[1] ?? '';
}

describe('package resources from an empty directory', () => {
  for (const target of TARGETS) {
    it(`[${target.name}] --html embeds default.css and --highlight embeds highlight.css`, async () => {
      fs.writeFileSync(
        path.join(tmpDir, 'contract.md'),
        '---\nparty: Acme\n---\nl. Clause\n\nHello {{party}} and {{missing}}\n'
      );

      await execAsync(`${target.cmd} contract.md --html --highlight </dev/null`, {
        cwd: tmpDir,
        timeout: 60_000,
      });

      const plain = fs.readFileSync(path.join(tmpDir, 'contract.html'), 'utf8');
      const highlighted = fs.readFileSync(path.join(tmpDir, 'contract.HIGHLIGHT.html'), 'utf8');

      // C17, D24: default stylesheet present in both variants
      expect(styleBlock(plain)).toContain('font-family');
      expect(plain).toContain('legal-header-level-1');
      // P7, U2: highlight stylesheet only in the highlighted variant
      expect(styleBlock(highlighted)).toContain('.imported-value');
      expect(styleBlock(highlighted)).toContain('.missing-value');
      expect(styleBlock(plain)).not.toContain('.imported-value');
      expect(highlighted.length).toBeGreaterThan(plain.length);
      // No default logo, so no external request
      expect(plain).not.toContain('placehold.co');
    });

    it(`[${target.name}] --version prints the package version, whatever package.json is in the cwd`, async () => {
      const empty = await execAsync(`${target.cmd} --version </dev/null`, { cwd: tmpDir });
      expect(empty.stdout.trim()).toBe(PACKAGE_VERSION);

      fs.writeFileSync(path.join(tmpDir, 'package.json'), JSON.stringify({ name: 'other' }));
      const noVersion = await execAsync(`${target.cmd} --version </dev/null`, { cwd: tmpDir });
      expect(noVersion.stdout.trim()).toBe(PACKAGE_VERSION);

      fs.writeFileSync(
        path.join(tmpDir, 'package.json'),
        JSON.stringify({ name: 'other', version: '9.9.9' })
      );
      const other = await execAsync(`${target.cmd} --version </dev/null`, { cwd: tmpDir });
      expect(other.stdout.trim()).toBe(PACKAGE_VERSION);
    });
  }
});
