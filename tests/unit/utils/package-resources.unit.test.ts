/**
 * The package resolver and the public wrappers do not depend on the cwd (F21, F53, F74).
 */
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { generateHtml } from '../../../src/index.js';
import {
  getDefaultCss,
  getHighlightCss,
  getPackageVersion,
} from '../../../src/utils/package-resources.js';

const root = path.resolve(__dirname, '..', '..', '..');

describe('package-resources', () => {
  it('embeds the stylesheets shipped in src/styles', () => {
    expect(getDefaultCss()).toBe(
      fs.readFileSync(path.join(root, 'src/styles/default.css'), 'utf8')
    );
    expect(getHighlightCss()).toBe(
      fs.readFileSync(path.join(root, 'src/styles/highlight.css'), 'utf8')
    );
  });

  it('default.css names no remote logo', () => {
    expect(getDefaultCss()).not.toMatch(/https?:\/\//);
    expect(getDefaultCss()).not.toContain('--logo-filename');
  });

  it('reports the version of package.json', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    expect(getPackageVersion()).toBe(pkg.version);
  });
});

describe('generateHtml from another working directory', () => {
  let tmpDir: string;
  let cwd: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'legal-md-pkg-res-'));
    cwd = vi.spyOn(process, 'cwd').mockReturnValue(tmpDir);
  });

  afterEach(() => {
    cwd.mockRestore();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('embeds the default and highlight stylesheets', async () => {
    const html = await generateHtml('Hello {{missing}}\n', { includeHighlighting: true });
    expect(html).toContain('font-family');
    expect(html).toContain('.missing-value');
  });
});
