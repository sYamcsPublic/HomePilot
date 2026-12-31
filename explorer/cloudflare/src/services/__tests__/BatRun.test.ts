import { describe, expect, it } from 'vitest';
import { formatBatRunResult, isBatFilePath } from '../BatRun';

describe('BatRun', () => {
  it('detects bat files case-insensitively', () => {
    expect(isBatFilePath('C:\\hp1\\run-job.bat')).toBe(true);
    expect(isBatFilePath('C:\\hp1\\RUN-JOB.BAT')).toBe(true);
    expect(isBatFilePath('C:\\hp1\\note.txt')).toBe(false);
    expect(isBatFilePath(null)).toBe(false);
  });
  it('formats exit code and output', () => {
    expect(formatBatRunResult({
      ok: true, path: 'x.bat', exitCode: 0, timedOut: false,
      durationMs: 10, stdout: 'hello', stderr: '',
    })).toContain('hello');
  });
});
