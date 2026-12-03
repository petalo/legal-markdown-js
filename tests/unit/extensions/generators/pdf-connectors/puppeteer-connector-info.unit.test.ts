/**
 * The puppeteer connector reports the installed puppeteer-core version (T02 note:
 * the JSON import lacked its import attribute, so it was always 'unknown').
 */
import * as fs from 'fs';
import * as path from 'path';
import { PuppeteerConnector } from '../../../../../src/extensions/generators/pdf-connectors/puppeteer-connector.js';

describe('PuppeteerConnector.getInfo', () => {
  it('reports the installed puppeteer version', async () => {
    const pkg = JSON.parse(
      fs.readFileSync(
        path.join(process.cwd(), 'node_modules', 'puppeteer-core', 'package.json'),
        'utf8'
      )
    );
    const info = await new PuppeteerConnector().getInfo();
    expect(info.version).toBe(pkg.version);
  });
});
