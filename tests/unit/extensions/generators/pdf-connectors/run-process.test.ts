import { runRenderProcess } from '../../../../../src/extensions/generators/pdf-connectors/run-process';

describe.skipIf(process.platform === 'win32')('runRenderProcess', () => {
  it('resolves when the process exits with 0', async () => {
    await expect(runRenderProcess('true', [], { label: 'fake renderer' })).resolves.toBeUndefined();
  });

  it('rejects with the exit code when the process fails', async () => {
    await expect(runRenderProcess('false', [], { label: 'fake renderer' })).rejects.toThrow(
      'fake renderer exited with code 1'
    );
  });

  it('rejects when the executable cannot be started', async () => {
    await expect(
      runRenderProcess('/nonexistent/renderer', [], { label: 'fake renderer' })
    ).rejects.toThrow(/ENOENT/);
  });

  it('kills a renderer that outlives the timeout and says so', async () => {
    const started = Date.now();
    await expect(
      runRenderProcess('sleep', ['30'], { label: 'fake renderer', timeoutMs: 100 })
    ).rejects.toThrow('fake renderer did not finish within');
    expect(Date.now() - started).toBeLessThan(5000);
  });

  it('kills the helper processes the renderer started as well', async () => {
    // a duration no other process uses, so the helper can be found by its command line
    const duration = `30.${process.pid}${Date.now() % 1000}`;
    await expect(
      // the shell starts a helper and waits for it
      runRenderProcess('sh', ['-c', `sleep ${duration} & wait`], {
        label: 'fake renderer',
        timeoutMs: 100,
      })
    ).rejects.toThrow('did not finish');
    await new Promise(resolve => setTimeout(resolve, 200));

    const { spawnSync } = await import('child_process');
    const found = spawnSync('pgrep', ['-f', `sleep ${duration}`], { encoding: 'utf8' });
    expect(found.stdout.trim()).toBe('');
  });
});
