import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { hostname } from "node:os";
import { dirname, join } from "node:path";

interface LockOwner {
  readonly processId: number;
  readonly host: string;
  readonly acquiredAtEpochMs: number;
  /** Absent in a lock taken by a version that did not write one. */
  readonly holderId?: string;
}

/** Long enough to outlast a slow clone or a full latexmk run, short enough to self-heal. */
const STALE_LOCK_AGE_MS = 15 * 60 * 1000;
const ACQUIRE_TIMEOUT_MS = 2 * 60 * 1000;
const RETRY_INTERVAL_MS = 100;
/** Removing an abandoned lock takes milliseconds, so a claim this old was left by a crash. */
const STALE_REMOVAL_CLAIM_MS = 30 * 1000;

const wait = (milliseconds: number) => new Promise((done) => setTimeout(done, milliseconds));

function isProcessAlive(processId: number): boolean {
  try {
    // Signal 0 checks for the process without touching it.
    process.kill(processId, 0);
    return true;
  } catch (error) {
    // EPERM means it exists but belongs to another user, which still counts as alive.
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}

async function readOwner(lockDirectory: string): Promise<LockOwner | null> {
  try {
    return JSON.parse(await readFile(join(lockDirectory, "owner.json"), "utf8")) as LockOwner;
  } catch {
    return null;
  }
}

/** False for a directory that is not there; the next mkdir decides what that means. */
async function isOlderThan(directory: string, ageMs: number): Promise<boolean> {
  return await stat(directory).then(
    ({ mtimeMs }) => Date.now() - mtimeMs > ageMs,
    () => false,
  );
}

/** True if the holder is gone or has held the lock implausibly long. */
async function lockLooksAbandoned(lockDirectory: string): Promise<boolean> {
  const owner = await readOwner(lockDirectory);

  // No readable owner means the directory was just created and not yet stamped, or its
  // holder died in between. Fall back to the directory's own age, or a crash in that
  // window would wedge the project forever.
  if (!owner) return await isOlderThan(lockDirectory, STALE_LOCK_AGE_MS);

  if (Date.now() - owner.acquiredAtEpochMs > STALE_LOCK_AGE_MS) return true;
  return owner.host === hostname() && !isProcessAlive(owner.processId);
}

/** mkdir is atomic, so of all the processes that ask at once exactly one gets true. */
async function createDirectoryIfAbsent(directory: string): Promise<boolean> {
  try {
    await mkdir(directory, { recursive: false });
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    return false;
  }
}

/**
 * Two servers that start after a crash find the same abandoned lock. Were each to remove what it
 * saw, the slower one would remove the lock the faster one had just taken. So removing takes a
 * claim of its own, and the lock is looked at again once the claim is held. True if it is gone.
 */
async function removeAbandonedLock(lockDirectory: string): Promise<boolean> {
  const claimDirectory = `${lockDirectory}.removing`;
  if (!(await createDirectoryIfAbsent(claimDirectory))) {
    if (await isOlderThan(claimDirectory, STALE_REMOVAL_CLAIM_MS)) {
      await rm(claimDirectory, { recursive: true, force: true });
    }
    return false;
  }
  try {
    if (!(await lockLooksAbandoned(lockDirectory))) return false;
    await rm(lockDirectory, { recursive: true, force: true });
    return true;
  } finally {
    await rm(claimDirectory, { recursive: true, force: true });
  }
}

/**
 * Mutual exclusion between server processes sharing one workspace.
 *
 * The in-process queue in OverleafProjectRegistry only orders this process's own tool
 * calls. A user who registers the server in two clients gets two processes cloning,
 * rebasing and writing in the same directory, where the same read-modify-write race
 * loses an edit. `mkdir` is atomic on every platform, so the directory is the lock.
 *
 * A crashed holder is detected and its lock broken, or a stale lock file would leave the
 * project permanently unusable.
 */
export async function withProjectDirectoryLock<T>(
  lockDirectory: string,
  action: () => Promise<T>,
): Promise<T> {
  // The lock itself must be created non-recursively to stay atomic, so its parent has to
  // exist first.
  await mkdir(dirname(lockDirectory), { recursive: true });
  const deadline = Date.now() + ACQUIRE_TIMEOUT_MS;

  while (!(await createDirectoryIfAbsent(lockDirectory))) {
    if (await lockLooksAbandoned(lockDirectory)) {
      if (await removeAbandonedLock(lockDirectory)) continue;
    }
    if (Date.now() > deadline) {
      throw new Error(
        `Timed out waiting for another mcp-server-overleaf process to finish with this project. ` +
          `If no other client is running, remove ${lockDirectory}.`,
      );
    }
    await wait(RETRY_INTERVAL_MS);
  }

  const holderId = randomUUID();
  try {
    const owner: LockOwner = {
      processId: process.pid,
      host: hostname(),
      acquiredAtEpochMs: Date.now(),
      holderId,
    };
    await writeFile(join(lockDirectory, "owner.json"), JSON.stringify(owner), "utf8");
    return await action();
  } finally {
    // Another server takes a lock over after 15 minutes, and then it is not ours to remove.
    const owner = await readOwner(lockDirectory);
    if (!owner || owner.holderId === holderId) await rm(lockDirectory, { recursive: true, force: true });
  }
}
