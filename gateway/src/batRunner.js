import { spawn } from 'node:child_process';
import { stat } from 'node:fs/promises';
import { dirname, extname } from 'node:path';
import { CONFIG } from './config.js';
import { validatePath } from './pathValidator.js';

export const BAT_RUN_TIMEOUT_MS = 120_000;
export const BAT_RUN_OUTPUT_LIMIT = 64 * 1024;

let running = false;

export function isBatFilePath(filePath) {
  return typeof filePath === 'string' && extname(filePath).toLowerCase() === '.bat';
}

function decodeOutput(buffer) {
  const utf8 = buffer.toString('utf-8');
  if (!utf8.includes('\uFFFD')) return utf8;
  try {
    return new TextDecoder('shift-jis').decode(buffer);
  } catch {
    return utf8;
  }
}

function appendCapped(chunks, chunk, state) {
  if (state.bytes >= BAT_RUN_OUTPUT_LIMIT) {
    state.truncated = true;
    return;
  }
  const room = BAT_RUN_OUTPUT_LIMIT - state.bytes;
  chunks.push(chunk.subarray(0, room));
  state.bytes += Math.min(chunk.length, room);
  if (chunk.length > room) state.truncated = true;
}

export async function runBatFile(filePath, options = {}) {
  if (!isBatFilePath(filePath)) {
    return { status: 400, code: 'INVALID_REQUEST', message: 'Only .bat files can be run.' };
  }
  const validation = validatePath(filePath, CONFIG.ROOT_PATH);
  if (!validation.valid) {
    return validation.error === 'FORBIDDEN'
      ? { status: 403, code: 'FORBIDDEN', message: 'Path is outside the allowed root.' }
      : { status: 400, code: 'INVALID_REQUEST', message: 'Invalid path.' };
  }
  const resolved = validation.resolvedPath;
  let stats;
  try { stats = await stat(resolved); } catch {
    return { status: 404, code: 'NOT_FOUND', message: 'File not found.' };
  }
  if (!stats.isFile()) {
    return { status: 400, code: 'INVALID_REQUEST', message: 'The specified path is not a file.' };
  }
  if (running) {
    return { status: 409, code: 'ALREADY_RUNNING', message: 'Another bat file is already running.' };
  }

  running = true;
  const started = Date.now();
  const timeoutMs = options.timeoutMs ?? BAT_RUN_TIMEOUT_MS;
  const spawnFn = options.spawnFn ?? spawn;
  try {
    return await new Promise((resolvePromise) => {
      const command = process.env.ComSpec || 'cmd.exe';
      const child = spawnFn(command, ['/d', '/c', resolved], {
        cwd: dirname(resolved),
        shell: false,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      const stdoutChunks = [], stderrChunks = [];
      const stdoutState = { bytes: 0, truncated: false };
      const stderrState = { bytes: 0, truncated: false };
      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        child.kill();
      }, timeoutMs);
      child.stdout?.on('data', (chunk) => appendCapped(stdoutChunks, chunk, stdoutState));
      child.stderr?.on('data', (chunk) => appendCapped(stderrChunks, chunk, stderrState));
      child.on('error', (error) => {
        clearTimeout(timer);
        resolvePromise({ status: 500, code: 'RUN_FAILED', message: error.message });
      });
      child.on('close', (exitCode) => {
        clearTimeout(timer);
        resolvePromise({
          status: 200,
          data: {
            ok: !timedOut && exitCode === 0,
            path: resolved,
            exitCode,
            timedOut,
            durationMs: Date.now() - started,
            stdout: decodeOutput(Buffer.concat(stdoutChunks)),
            stderr: decodeOutput(Buffer.concat(stderrChunks)),
            stdoutTruncated: stdoutState.truncated,
            stderrTruncated: stderrState.truncated,
          },
        });
      });
    });
  } finally {
    running = false;
  }
}
