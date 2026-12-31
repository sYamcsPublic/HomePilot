import { test, before, after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { EventEmitter } from 'node:events';

let runner;
let root;
before(async () => {
  root = await mkdtemp(join(tmpdir(), 'homepilot-bat-test-'));
  process.env.HOMEPILOT_ROOT = root;
  runner = await import('../src/batRunner.js');
});
after(async () => { await rm(root, { recursive: true, force: true }); });

function fakeSpawn(exitCode = 0) {
  return (command, args, options) => {
    assert.match(command, /cmd\.exe$/i);
    assert.equal(args[0], '/d');
    assert.equal(args[1], '/c');
    assert.equal(options.shell, false);
    assert.equal(options.windowsHide, true);
    const child = new EventEmitter();
    child.stdout = new EventEmitter();
    child.stderr = new EventEmitter();
    child.kill = () => child.emit('close', null);
    queueMicrotask(() => {
      child.stdout.emit('data', Buffer.from('hello\n'));
      child.emit('close', exitCode);
    });
    return child;
  };
}

describe('runBatFile', () => {
  it('runs only the selected bat file and returns output', async () => {
    const path = join(root, 'run-job.bat');
    await writeFile(path, '@echo off\r\n');
    const result = await runner.runBatFile(path, { spawnFn: fakeSpawn(0) });
    assert.equal(result.status, 200);
    assert.equal(result.data.ok, true);
    assert.equal(result.data.exitCode, 0);
    assert.equal(result.data.stdout, 'hello\n');
  });
  it('rejects non-bat files', async () => {
    const path = join(root, 'note.txt');
    await writeFile(path, 'x');
    assert.equal((await runner.runBatFile(path)).status, 400);
  });
  it('rejects paths outside the root', async () => {
    assert.equal((await runner.runBatFile(resolve(root, '..', 'outside.bat'))).status, 403);
  });
});
