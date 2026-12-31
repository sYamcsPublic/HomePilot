import { describe, expect, it } from 'vitest';
import { batRunDisplayName, formatBatRunResult, isBatFilePath } from '../BatRun';

describe('BatRun', () => {
  it('detects bat files case-insensitively', () => {
    expect(isBatFilePath('C:\\hp1\\run-job.bat')).toBe(true);
    expect(isBatFilePath('C:\\hp1\\RUN-JOB.BAT')).toBe(true);
    expect(isBatFilePath('C:\\hp1\\note.txt')).toBe(false);
    expect(isBatFilePath(null)).toBe(false);
  });
  it('shows Run... next to the file name only while running', () => {
    expect(batRunDisplayName('run-job.bat', true)).toBe('run-job.bat Run...');
    expect(batRunDisplayName('run-job.bat', false)).toBe('run-job.bat');
  });
  it('formats exit code and output', () => {
    expect(formatBatRunResult({
      ok: true, path: 'x.bat', exitCode: 0, timedOut: false,
      durationMs: 10, stdout: 'hello', stderr: '',
    })).toContain('hello');
  });
});
