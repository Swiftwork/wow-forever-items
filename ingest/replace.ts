// Swap a finished database file into place without anyone ever reading a half-written file.
// The app only holds items.db open while a query runs, so a refused rename is retried briefly.
// If it keeps failing, the old file is moved aside and the new one renamed in; it never falls back
// to overwriting the live file in place.
import fs from 'node:fs';

const BUSY = new Set(['EPERM', 'EBUSY', 'EEXIST', 'EACCES']);
const sleep = (ms: number) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const busy = (e: unknown) => BUSY.has((e as NodeJS.ErrnoException).code ?? '');

export function replaceFile(tmp: string, target: string): void {
  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      fs.renameSync(tmp, target);
      return;
    } catch (e) {
      if (!busy(e)) throw e;
      sleep(250 * 2 ** attempt);
    }
  }
  // Some SMB servers refuse to rename over an existing file: move it aside first. A reader that
  // looks in between finds no file and keeps what it already loaded.
  const old = `${target}.old`;
  fs.rmSync(old, { force: true });
  try {
    fs.renameSync(target, old);
  } catch (e) {
    throw new Error(`Could not replace ${target} (${(e as NodeJS.ErrnoException).code}); it is untouched and the new file is at ${tmp}.`);
  }
  try {
    fs.renameSync(tmp, target);
  } catch (e) {
    fs.renameSync(old, target);
    throw new Error(`Could not move ${tmp} into place (${(e as NodeJS.ErrnoException).code}); the previous file was restored.`);
  }
  try {
    fs.rmSync(old, { force: true });
  } catch {
    // still open somewhere: removed on the next run
  }
}
