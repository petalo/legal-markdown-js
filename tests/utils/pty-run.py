"""Drives a command in a pseudo-terminal, with the Python standard library only.

stdin and stderr are the terminal; stdout is a pipe, so what a program writes
there is kept apart. Input (JSON on argv[1]):
  {"cmd": [...], "cwd": "...", "env": {...}, "cols": 100, "timeout": 60,
   "script": [["text to wait for", "keys to send", {"write": [file, text]}?], ...]}
Each step waits for its text to appear after the previous one, writes the file
if it has one, then types.
Output (JSON on stdout): {"code", "screen", "stdout", "missing"}.
"""
import fcntl, json, os, re, select, signal, struct, subprocess, sys, termios, time

spec = json.loads(sys.argv[1])
master, slave = os.openpty()
fcntl.ioctl(slave, termios.TIOCSWINSZ, struct.pack('HHHH', 30, spec.get('cols', 100), 0, 0))
env = dict(os.environ, **spec.get('env', {}))


def controlling_terminal():
    os.setsid()
    fcntl.ioctl(0, termios.TIOCSCTTY, 0)


proc = subprocess.Popen(spec['cmd'], cwd=spec.get('cwd'), env=env, stdin=slave, stderr=slave,
                        stdout=subprocess.PIPE, preexec_fn=controlling_terminal)
os.close(slave)
ansi = re.compile(r'\x1b\[[0-9;?]*[A-Za-z]|\x1b[()][A-Z0-9]|\r')
screen, out = b'', b''
deadline = time.time() + spec.get('timeout', 60)


def pump(wait):
    global screen, out
    fds = [master] + ([proc.stdout] if not proc.stdout.closed else [])
    ready, _, _ = select.select(fds, [], [], wait)
    for fd in ready:
        if fd is master:
            try:
                data = os.read(master, 65536)
            except OSError:
                data = b''
            screen += data
        else:
            data = os.read(proc.stdout.fileno(), 65536)
            if data:
                out += data
            else:
                proc.stdout.close()


def text():
    return ansi.sub('', screen.decode('utf8', 'replace'))


missing, pos = None, 0
for want, keys, *action in spec.get('script', []):
    while want not in text()[pos:]:
        if time.time() > deadline or proc.poll() is not None:
            pump(0.2)
            if want not in text()[pos:]:
                missing = want
                break
        pump(0.1)
    if missing:
        break
    pos = text().index(want, pos) + len(want)
    time.sleep(0.2)
    for file, content in [a['write'] for a in action if 'write' in a]:
        with open(file, 'w') as handle:
            handle.write(content)
    os.write(master, keys.encode())

while proc.poll() is None and time.time() < deadline:
    pump(0.1)
if proc.poll() is None:
    proc.send_signal(signal.SIGKILL)
    proc.wait()
    code = None
else:
    code = proc.returncode if proc.returncode >= 0 else 128 - proc.returncode
for _ in range(20):
    pump(0.05)
if not proc.stdout.closed:
    out += proc.stdout.read()
print(json.dumps({'code': code, 'screen': text(), 'stdout': out.decode('utf8', 'replace'),
                  'missing': missing}))
