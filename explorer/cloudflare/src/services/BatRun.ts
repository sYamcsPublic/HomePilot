export interface BatRunResult {
  ok: boolean;
  path: string;
  exitCode: number | null;
  timedOut: boolean;
  durationMs: number;
  stdout: string;
  stderr: string;
  stdoutTruncated?: boolean;
  stderrTruncated?: boolean;
}

export function isBatFilePath(path: string | null | undefined): boolean {
  return typeof path === 'string' && /\.bat$/i.test(path);
}

/** File-name label while a .bat runs, matching the glasses header (" Run..."). */
export function batRunDisplayName(name: string, isRunning: boolean): string {
  return isRunning ? `${name} Run...` : name;
}

export function formatBatRunResult(result: BatRunResult): string {
  const lines = [
    result.timedOut
      ? '実行がタイムアウトしました'
      : result.ok
        ? '実行が完了しました'
        : `実行が終了コード ${result.exitCode ?? '不明'} で終わりました`,
  ];
  const output = [result.stdout.trim(), result.stderr.trim()].filter(Boolean).join('\n');
  if (output) lines.push(output.slice(0, 4000));
  return lines.join('\n');
}
