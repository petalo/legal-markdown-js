/**
 * DOCX generation must finish when a remote asset never answers (F33).
 *
 * The DOCX generator downloads the logo named by `--logo-filename` in the CSS
 * and every remote `<img>`. Those downloads had no timeout, so a server (or
 * proxy) that accepts the connection and never replies left the CLI hanging
 * with no output. The compiled binary hit this with the default stylesheet,
 * whose logo is a remote URL, because Bun sends `fetch` through
 * `HTTPS_PROXY`. Here both the logo and an image point at a local server
 * that accepts connections and never responds, so the test is offline and
 * deterministic for every target.
 */
import { exec } from 'child_process';
import * as fs from 'fs';
import * as net from 'net';
import * as os from 'os';
import * as path from 'path';
import { promisify } from 'util';
import { NODE_CLI, resolveBinaryCommand } from './cli-target-command.js';

const execAsync = promisify(exec);

/** Generous upper bound: the remote-asset timeout plus process start-up. */
const MAX_RUN_MS = 30_000;
/** Kill the child well after MAX_RUN_MS, so a hang reads as a hang. */
const KILL_AFTER_MS = 45_000;

const BINARY_CMD = resolveBinaryCommand();
const TARGETS = [
  { name: 'node', cmd: `node "${NODE_CLI}"` },
  ...(BINARY_CMD ? [{ name: 'binary', cmd: BINARY_CMD }] : []),
];

let server: net.Server;
let sockets: net.Socket[] = [];
let blackholeUrl: string;
let tmpDir: string;

beforeAll(async () => {
  // Accepts every connection, reads the request and never writes back.
  server = net.createServer(socket => {
    sockets.push(socket);
    socket.on('data', () => {});
    socket.on('error', () => {});
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as net.AddressInfo;
  blackholeUrl = `http://127.0.0.1:${port}`;
});

afterAll(async () => {
  for (const socket of sockets) socket.destroy();
  sockets = [];
  await new Promise<void>(resolve => server.close(() => resolve()));
});

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'legal-md-docx-remote-'));
});

afterEach(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe('DOCX with an unresponsive remote asset', () => {
  for (const target of TARGETS) {
    it(
      `[${target.name}] writes the DOCX instead of hanging`,
      async () => {
        const css = path.join(tmpDir, 'remote-logo.css');
        fs.writeFileSync(css, `:root {\n  --logo-filename: ${blackholeUrl}/logo.png;\n}\n`);
        const input = path.join(tmpDir, 'contract.md');
        fs.writeFileSync(
          input,
          `---\ntitle: Remote assets\n---\n\nl. Clause\n\n![seal](${blackholeUrl}/seal.png)\n`
        );
        const out = path.join(tmpDir, 'contract.docx');

        const started = Date.now();
        let failure: unknown;
        try {
          await execAsync(`${target.cmd} --docx --css "${css}" "${input}" "${out}" </dev/null`, {
            cwd: tmpDir,
            timeout: KILL_AFTER_MS,
          });
        } catch (error) {
          failure = error;
        }
        const elapsed = Date.now() - started;

        expect(failure, `command failed after ${elapsed} ms`).toBeUndefined();
        expect(elapsed).toBeLessThan(MAX_RUN_MS);
        expect(fs.statSync(out).size).toBeGreaterThan(0);
      },
      KILL_AFTER_MS + 15_000
    );
  }
});
