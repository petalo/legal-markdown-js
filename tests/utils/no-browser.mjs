/**
 * Stops a process from starting a browser, and writes it down.
 *
 * The time zone runs of CI load it in every process of the tests, the CLIs they start
 * included (`NODE_OPTIONS=--import`), so that a test that starts a browser and has not the
 * tag `browser` fails there. Every attempt goes to the file of `NO_BROWSER_LOG`, for the
 * tests that do not notice the failure.
 */
import childProcess from 'node:child_process';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import path from 'node:path';

const BROWSER =
  /^((google-)?chrome(-stable|-headless-shell)?|chromium(-browser)?|msedge|microsoft-edge(-stable)?|brave(-browser)?|Google Chrome.*|Chromium|Microsoft Edge|Brave Browser|Arc)(\.exe)?$/;

for (const name of ['spawn', 'spawnSync', 'execFile', 'execFileSync']) {
  const original = childProcess[name];
  childProcess[name] = function (file, ...rest) {
    if (BROWSER.test(path.basename(String(file)))) {
      if (process.env.NO_BROWSER_LOG) {
        fs.appendFileSync(process.env.NO_BROWSER_LOG, `${file} from ${process.argv.slice(1)}\n`);
      }
      throw new Error(`This run starts no browser (tag the test with "browser"): ${file}`);
    }
    return original.call(this, file, ...rest);
  };
}
syncBuiltinESMExports();
