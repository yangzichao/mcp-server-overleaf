import { isUtf8 } from "node:buffer";
import { mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { dirname, relative, sep } from "node:path";
import { assertRealPathInsideRepository } from "./assertRealPathInsideRepository.js";
import {
  type CheckoutMode,
  configureSparseCheckout,
  materializeFullCheckout,
} from "./checkout/sparseCheckout.js";
import { cloneProject } from "./clone/cloneProject.js";
import { keepCloneSettings } from "./clone/cloneSettings.js";
import { isRebaseInProgress, runMarkedRebase, undoInterruptedRebase } from "./clone/interruptedRebase.js";
import { writeLocalExcludes } from "./clone/neverPublishedFiles.js";
import { removeCloneWithoutCommits } from "./clone/removeCloneWithoutCommits.js";
import { type GitCommandResult, runGitCommand, runGitCommandForBytes } from "./gitCommandRunner.js";
import { ProjectHistory } from "./history/projectHistory.js";
import { pendingProjectDiff } from "./pendingProjectDiff.js";
import { resolvePathInsideRepository, UnsafeRepositoryPathError } from "./repositoryPaths.js";
import { bringBackFilesLostToReset } from "./workingTree/diskSpelling/bringBackFilesLostToReset.js";
import {
  NameSpelledOtherwiseOnDiskError,
  refuseNameSpelledOtherwiseOnDisk,
} from "./workingTree/diskSpelling/refuseNameSpelledOtherwiseOnDisk.js";
import { refuseNamesTheDiskMerges } from "./workingTree/diskSpelling/refuseNamesTheDiskMerges.js";
import { isNothingAtPathError } from "./workingTree/isNothingAtPathError.js";
import { ProjectDirectories } from "./workingTree/projectDirectories.js";
import { findIgnoredPaths, refuseIgnoredPath } from "./workingTree/refuseIgnoredPath.js";
import { requireFileShapedPath } from "./workingTree/requireFileShapedPath.js";
import { matchNamesOnDisk } from "./workingTree/unicodeNames/matchNamesOnDisk.js";
import { hasOneSpelling, spellAsInProject } from "./workingTree/unicodeNames/spellAsInProject.js";

export interface OverleafGitRepositoryOptions {
  readonly overleafProjectId: string;
  readonly repositoryDirectory: string;
  readonly overleafGitBaseUrl: string;
  readonly overleafGitToken: string;
  readonly commitAuthorName: string;
  readonly commitAuthorEmail: string;
  readonly checkoutMode?: CheckoutMode;
}

class DetachedHeadError extends Error {}

export class BinaryFileError extends Error {}

class NotUtf8Error extends Error {}

/** Enough of a file to catch a NUL byte in any real binary format. */
const BINARY_SNIFF_BYTES = 8192;

export type PushResult = {
  /** "unconfirmed" when the push failed and Overleaf could not be asked what it holds now. */
  readonly outcome: "pushed" | "rejected" | "unconfirmed";
  readonly report: string;
};

export interface RemoteDivergence {
  readonly branchName: string;
  readonly commitsOnlyOnRemote: number;
  readonly commitsOnlyOnLocal: number;
}

/**
 * A single Overleaf project clone.
 *
 * Overleaf's git bridge is not a general git remote: every project has exactly one
 * branch with one linear history, force pushes are refused, and there are no tags or
 * LFS. Everything here stays inside that envelope - fast-forward pulls, rebase onto
 * the remote branch, and ordinary pushes.
 */
export class OverleafGitRepository {
  constructor(private readonly options: OverleafGitRepositoryOptions) {}

  get repositoryDirectory(): string {
    return this.options.repositoryDirectory;
  }

  private get remoteUrl(): string {
    return `${this.options.overleafGitBaseUrl}/${this.options.overleafProjectId}`;
  }

  private git(
    args: readonly string[],
    options: { tolerateFailure?: boolean; timeoutMs?: number; standardInput?: string } = {},
  ): Promise<GitCommandResult> {
    return runGitCommand({
      workingDirectory: this.options.repositoryDirectory,
      args,
      overleafGitToken: this.options.overleafGitToken,
      ...options,
    });
  }

  private async directoryExists(path: string): Promise<boolean> {
    try {
      const entry = await stat(path);
      return entry.isDirectory();
    } catch {
      return false;
    }
  }

  /** Clones the project on first use; afterwards this only brings the clone's settings up to date. */
  async ensureCloned(): Promise<void> {
    const { repositoryDirectory } = this.options;
    await removeCloneWithoutCommits(repositoryDirectory, (args, options) => this.git(args, options));
    if (!(await this.directoryExists(`${repositoryDirectory}/.git`))) {
      await cloneProject({
        remoteUrl: this.remoteUrl,
        repositoryDirectory,
        overleafGitToken: this.options.overleafGitToken,
        textOnly: this.options.checkoutMode === "text-only",
      });
    }
    await keepCloneSettings((args) => this.git(args), {
      "remote.origin.url": this.remoteUrl,
      "user.name": this.options.commitAuthorName,
      "user.email": this.options.commitAuthorEmail,
    });
    await undoInterruptedRebase(repositoryDirectory, (args, options) => this.git(args, options));
    await writeLocalExcludes(repositoryDirectory);
    await this.matchNamesOnDisk();
    await this.configureCheckout();
  }

  private async matchNamesOnDisk(): Promise<void> {
    await matchNamesOnDisk(this.options.repositoryDirectory, (args) => this.git(args));
  }

  /** Overleaf hard-codes one branch: `main` for recent clones, `master` for older ones. */
  async getBranchName(): Promise<string> {
    const { stdout } = await this.git(["rev-parse", "--abbrev-ref", "HEAD"]);
    const branchName = stdout.trim();

    // Detached HEAD reports the literal "HEAD". Left alone, every later command would
    // compare against a nonexistent `origin/HEAD` and quietly misreport the divergence,
    // which is the number the push decision rests on. Say so instead.
    if (branchName === "HEAD" || branchName === "") {
      const { repositoryDirectory } = this.options;
      throw new DetachedHeadError(
        (await isRebaseInProgress(repositoryDirectory))
          ? `The clone at ${repositoryDirectory} is in the middle of a rebase. ` +
              "Finish it there with git rebase --continue, or undo it with git rebase --abort, which keeps every local commit. Then call this tool again."
          : `The clone at ${repositoryDirectory} is not on a branch, so it was changed outside this server. ` +
              "Switch it back there with git switch main (master in an older project). " +
              "If that fails, move the directory away and the project is cloned again; edits that were never pushed are only in that directory.",
      );
    }
    return branchName;
  }

  async getHeadCommitHash(): Promise<string> {
    const { stdout } = await this.git(["rev-parse", "HEAD"]);
    return stdout.trim();
  }

  async fetchRemote(): Promise<void> {
    await this.git(["fetch", "origin"], { timeoutMs: 180_000 });
  }

  /** How far the local clone and Overleaf have drifted apart, in commits. */
  async describeRemoteDivergence(): Promise<RemoteDivergence> {
    const branchName = await this.getBranchName();
    const { stdout } = await this.git(["rev-list", "--left-right", "--count", `origin/${branchName}...HEAD`]);
    const [remoteOnly = "0", localOnly = "0"] = stdout.trim().split(/\s+/);
    return {
      branchName,
      commitsOnlyOnRemote: Number.parseInt(remoteOnly, 10) || 0,
      commitsOnlyOnLocal: Number.parseInt(localOnly, 10) || 0,
    };
  }

  /** Replays local commits on top of whatever collaborators pushed. Aborts cleanly on conflict. */
  async rebaseOntoRemote(): Promise<{ succeeded: boolean; conflictReport: string }> {
    const branchName = await this.getBranchName();
    const settings = [
      // Never let a user's global autoStash setting move unpublished edits into a stash.
      "rebase.autoStash=false",
      // The hint says to run git rebase --continue, and the rebase is undone below.
      "advice.mergeConflict=false",
    ].flatMap((setting) => ["-c", setting]);
    const result = await runMarkedRebase(this.options.repositoryDirectory, async () => {
      const rebase = await this.git([...settings, "rebase", `origin/${branchName}`], {
        tolerateFailure: true,
      });
      if (!(await isRebaseInProgress(this.options.repositoryDirectory))) return rebase;
      await this.git(["rebase", "--abort"]);
      return { ...rebase, exitCode: rebase.exitCode || 1 };
    });
    if (result.exitCode !== 0) {
      const conflictReport = `${result.stdout}\n${result.stderr}`.trim() || "Git rebase failed.";
      return { succeeded: false, conflictReport };
    }
    await this.matchNamesOnDisk();
    return { succeeded: true, conflictReport: "" };
  }

  async listTrackedFiles(): Promise<string[]> {
    const { stdout } = await this.git(["ls-files", "-z"]);
    return stdout.split("\0").filter(Boolean);
  }

  async listUntrackedFiles(): Promise<string[]> {
    const { stdout } = await this.git(["ls-files", "--others", "--exclude-standard", "-z"]);
    return stdout.split("\0").filter(Boolean);
  }

  async getPendingDiffStatistics(): Promise<string> {
    const branchName = await this.getBranchName();
    const { stdout } = await this.git(["diff", "--stat", `origin/${branchName}`, "--"]);
    return stdout.trim();
  }

  private async configureCheckout(): Promise<void> {
    await configureSparseCheckout(
      (args, options) => this.git(args, options),
      this.options.checkoutMode ?? "full",
    );
  }

  async materializeAllFiles(): Promise<void> {
    await materializeFullCheckout((args, options) => this.git(args, options));
  }

  /** True while sparse checkout keeps binary files such as figures off disk. */
  async hasTextOnlyCheckout(): Promise<boolean> {
    const { stdout } = await this.git(["config", "--bool", "core.sparseCheckout"], { tolerateFailure: true });
    return stdout.trim() === "true";
  }

  /**
   * True when Git has this path in the index, whatever the working tree looks like. A
   * sparse checkout leaves skipped files tracked, so this is what separates "hidden by
   * sparse checkout" from "does not exist".
   *
   * `:(literal)` stops a name containing `*` or `[` from being read as a glob, and any
   * output at all means the pathspec matched, which also covers a tracked directory whose
   * files are all skipped.
   */
  private async isTrackedInIndex(absolutePath: string): Promise<boolean> {
    const { stdout } = await this.git(["ls-files", "-z", "--", `:(literal)${this.gitPathOf(absolutePath)}`]);
    return stdout.split("\0").some((entry) => entry !== "");
  }

  private async isTrackedUnderThatSpelling(gitPathPrefix: string): Promise<boolean> {
    const { stdout } = await this.git(["ls-files", "-z", "--", `:(literal)${gitPathPrefix}`]);
    return stdout
      .split("\0")
      .some((entry) => entry === gitPathPrefix || entry.startsWith(`${gitPathPrefix}/`));
  }

  private async materializePathIfNeeded(relativePath: string): Promise<void> {
    const absolutePath = await this.resolveClientPath(relativePath);
    try {
      await stat(absolutePath);
      return;
    } catch (error) {
      if (!isNothingAtPathError(error)) throw error;
    }

    // Absent from the working tree means one of two different things, and expanding for
    // the wrong one is a silent, permanent change to the whole project: expansion is
    // sticky, so a mistyped path or a brand-new file would turn text-only checkout off
    // for good and materialize every figure in the project. Expand only for a file Git is
    // actually tracking, which is the case sparse checkout created.
    if (!(await this.isTrackedInIndex(absolutePath))) return;
    // Expansion lets Git restore skipped files without overwriting local edits.
    await this.materializeAllFiles();
  }

  private async resolveClientPath(relativePath: string): Promise<string> {
    const absolutePath = await this.resolveContainedPathInAnySpelling(relativePath);
    await refuseNameSpelledOtherwiseOnDisk(
      this.options.repositoryDirectory,
      this.gitPathOf(absolutePath),
      (gitPathPrefix) => this.isTrackedUnderThatSpelling(gitPathPrefix),
    );
    return absolutePath;
  }

  private async resolveContainedPathInAnySpelling(relativePath: string): Promise<string> {
    const { repositoryDirectory } = this.options;
    const absolutePath = resolvePathInsideRepository(repositoryDirectory, relativePath);
    await assertRealPathInsideRepository(repositoryDirectory, absolutePath);
    const gitPath = this.gitPathOf(absolutePath);
    if (hasOneSpelling(gitPath)) return absolutePath;
    const projectPaths = [...(await this.listTrackedFiles()), ...(await this.listUntrackedFiles())];
    return resolvePathInsideRepository(repositoryDirectory, spellAsInProject(gitPath, projectPaths));
  }

  private gitPathOf(absolutePath: string): string {
    return relative(this.options.repositoryDirectory, absolutePath).split(sep).join("/");
  }

  private async toGitPath(relativePath: string): Promise<string> {
    return this.gitPathOf(await this.resolveClientPath(relativePath));
  }

  async readTextFile(relativePath: string): Promise<string> {
    return (await this.readTextFileBytes(relativePath)).toString("utf8");
  }

  /**
   * Text that an edit writes back. A file in an older encoding such as Latin-1 can be read well
   * enough to look at, but each byte that is not UTF-8 decodes to the same replacement character,
   * so writing the text back would lose every accented letter outside the edit as well.
   */
  async readTextFileToEdit(relativePath: string): Promise<string> {
    const contents = await this.readTextFileBytes(relativePath);
    if (!isUtf8(contents)) {
      throw new NotUtf8Error(
        `${relativePath} is not UTF-8 text; it is probably in an older encoding such as Latin-1. ` +
          "Editing it here would destroy its accented letters, so nothing was changed. " +
          "Convert the file to UTF-8 first, or replace it whole with edit_file (action write).",
      );
    }
    return contents.toString("utf8");
  }

  private async readTextFileBytes(relativePath: string): Promise<Buffer> {
    await this.materializePathIfNeeded(relativePath);
    const absolutePath = await this.resolveClientPath(relativePath);
    await requireFileShapedPath(this.options.repositoryDirectory, relativePath, absolutePath);
    let contents: Buffer;
    try {
      contents = await readFile(absolutePath);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      throw await this.missingFileError(relativePath, absolutePath);
    }

    // Figures and PDFs decode to pages of mojibake that would go straight into the
    // model's context and tell it nothing. A NUL byte early on is the usual tell.
    if (contents.subarray(0, BINARY_SNIFF_BYTES).includes(0)) {
      throw new BinaryFileError(
        `${relativePath} is a binary file, not text, so there is nothing readable to return.`,
      );
    }
    return contents;
  }

  /**
   * A file's bytes, for figures. A file sparse checkout keeps off disk is read from Git's index
   * rather than materialized, because expansion is permanent and looking at a figure should not
   * turn a text-only checkout into a full one.
   */
  async readFileBytes(relativePath: string): Promise<Buffer> {
    const absolutePath = await this.resolveClientPath(relativePath);
    await requireFileShapedPath(this.options.repositoryDirectory, relativePath, absolutePath);
    try {
      return await readFile(absolutePath);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
    if ((await this.describeIndexEntry(absolutePath)) !== "skipped") {
      throw await this.missingFileError(relativePath, absolutePath);
    }
    return await runGitCommandForBytes({
      workingDirectory: this.options.repositoryDirectory,
      args: ["cat-file", "blob", `:${await this.toGitPath(relativePath)}`],
      overleafGitToken: this.options.overleafGitToken,
    });
  }

  private async missingFileError(relativePath: string, absolutePath: string): Promise<Error> {
    return (await this.describeIndexEntry(absolutePath)) === "tracked"
      ? new Error(`${relativePath} is deleted in the clone, and the deletion is not pushed yet.`)
      : new Error(`No file ${relativePath} in the project.`);
  }

  /**
   * Whether Git tracks a path absent from disk, and why it is absent: `ls-files -t` marks a file
   * sparse checkout skipped with S, while one deleted in the clone keeps the plain H.
   */
  private async describeIndexEntry(absolutePath: string): Promise<"untracked" | "tracked" | "skipped"> {
    const gitPath = this.gitPathOf(absolutePath);
    const { stdout } = await this.git(["ls-files", "-t", "-z", "--", `:(literal)${gitPath}`]);
    const entries = stdout.split("\0").filter((entry) => entry !== "");
    if (entries.length === 0) return "untracked";
    return entries.includes(`S ${gitPath}`) ? "skipped" : "tracked";
  }

  /** Bytes as they are, for figures and other binary files. */
  async writeFileBytes(relativePath: string, content: Buffer | string): Promise<void> {
    await this.materializePathIfNeeded(relativePath);
    const absolutePath = await this.resolvePublishablePath(relativePath, "Nothing was written.");
    await mkdir(dirname(absolutePath), { recursive: true });
    await writeFile(absolutePath, content);
  }

  /** Where a file can be put so that the next push carries it. */
  private async resolvePublishablePath(relativePath: string, outcome: string): Promise<string> {
    const absolutePath = await this.resolveClientPath(relativePath);
    await requireFileShapedPath(this.options.repositoryDirectory, relativePath, absolutePath);
    await refuseIgnoredPath(
      (args, options) => this.git(args, options),
      this.gitPathOf(absolutePath),
      outcome,
    );
    return absolutePath;
  }

  /** Which of these paths a push would leave out, in the spelling they were given in. */
  async findIgnoredPaths(relativePaths: readonly string[]): Promise<Set<string>> {
    return await findIgnoredPaths((args, options) => this.git(args, options), relativePaths);
  }

  /**
   * Puts one file back to its content at an earlier commit, in the working tree only, so the
   * restore is pushed like any other edit. Git writes the bytes itself, which keeps binary
   * files intact.
   */
  async restoreFileFromCommit(commitHash: string, relativePath: string): Promise<void> {
    const gitPath = this.gitPathOf(await this.resolvePublishablePath(relativePath, "Nothing was restored."));
    await this.git(["restore", `--source=${commitHash}`, "--worktree", "--", `:(literal)${gitPath}`]);
  }

  /** Deleting and moving whole directories, behind the same path guards as single files. */
  directories(): ProjectDirectories {
    return new ProjectDirectories({
      repositoryDirectory: this.options.repositoryDirectory,
      git: (args) => this.git(args),
      resolveClientPath: (relativePath) => this.resolveClientPath(relativePath),
      materializePathIfNeeded: (relativePath) => this.materializePathIfNeeded(relativePath),
      materializeAllFiles: () => this.materializeAllFiles(),
    });
  }

  /** History queries, kept in src/overleaf/history so this class stays about the working copy. */
  history(): ProjectHistory {
    return new ProjectHistory({
      git: (args, options) => this.git(args, options),
      toGitPath: async (relativePath) =>
        this.gitPathOf(await this.resolveContainedPathInAnySpelling(relativePath)),
      latestOverleafRevision: async () => `origin/${await this.getBranchName()}`,
    });
  }

  async writeTextFile(relativePath: string, content: string): Promise<void> {
    await this.writeFileBytes(relativePath, content);
  }

  /**
   * Removes a file from the working tree. `stageAllAndCommit` runs `git add --all`, which
   * records the deletion, so nothing else is needed for a push to carry it.
   *
   * Sparse checkout is the reason this materializes first: a tracked file can be absent
   * from disk while still being part of the project, and deleting only what is on disk
   * would silently succeed without removing anything.
   */
  async deleteFile(relativePath: string): Promise<void> {
    await this.materializePathIfNeeded(relativePath);
    const absolutePath = await this.resolveClientPath(relativePath);
    const entry = await stat(absolutePath);
    if (!entry.isFile()) {
      throw new Error(`${relativePath} is a directory, not a file. Only files can be deleted.`);
    }
    await rm(absolutePath);
  }

  /** Moves or renames a file inside the project. Both ends are contained the same way. */
  async moveFile(fromRelativePath: string, toRelativePath: string): Promise<void> {
    await this.materializePathIfNeeded(fromRelativePath);
    const fromAbsolutePath = await this.resolveClientPath(fromRelativePath);
    const entry = await stat(fromAbsolutePath);
    if (!entry.isFile()) {
      throw new Error(`${fromRelativePath} is a directory, not a file. Only files can be moved.`);
    }

    // resolveClientPath contains a path that does not exist yet by checking its nearest
    // existing ancestor, so a symlinked directory cannot be used to move a file out.
    const toAbsolutePath = await this.resolvePublishablePath(toRelativePath, "Nothing was moved.");
    await mkdir(dirname(toAbsolutePath), { recursive: true });
    await rename(fromAbsolutePath, toAbsolutePath);
  }

  async fileExists(relativePath: string): Promise<boolean> {
    try {
      await this.materializePathIfNeeded(relativePath);
      const entry = await stat(await this.resolveClientPath(relativePath));
      return entry.isFile();
    } catch (error) {
      if (
        error instanceof UnsafeRepositoryPathError ||
        error instanceof NameSpelledOtherwiseOnDiskError ||
        isNothingAtPathError(error)
      ) {
        return false;
      }
      throw error;
    }
  }

  /** One line for each changed file; a new folder is one line unless its files are asked for. */
  async getWorkingTreeStatus(options: { filesInNewFolders?: boolean } = {}): Promise<string[]> {
    const { stdout } = await this.git([
      "status",
      "--porcelain",
      ...(options.filesInNewFolders ? ["--untracked-files=all"] : []),
    ]);
    return stdout
      .split("\n")
      .map((line) => line.trimEnd())
      .filter((line) => line !== "");
  }

  async getPendingDiff(relativePath?: string): Promise<string> {
    const branchName = await this.getBranchName();
    const gitPath = relativePath ? await this.toGitPath(relativePath) : undefined;
    return pendingProjectDiff(
      (args, options) => this.git(args, options),
      `origin/${branchName}`,
      (path) => this.resolveClientPath(path),
      gitPath,
    );
  }

  async getRemoteCommitHash(): Promise<string> {
    const branchName = await this.getBranchName();
    const { stdout } = await this.git(["rev-parse", `origin/${branchName}`]);
    return stdout.trim();
  }

  async getDiffBetweenCommits(fromCommit: string, toCommit: string): Promise<string> {
    const { stdout } = await this.git([
      "diff",
      "--no-ext-diff",
      "--no-textconv",
      `${fromCommit}..${toCommit}`,
      "--",
    ]);
    return stdout;
  }

  /** The files among these paths, and inside them, that Overleaf held when last fetched. */
  async listFilesInOverleaf(relativePath: string): Promise<string[]> {
    const { stdout } = await this.git([
      "ls-tree",
      "-r",
      "-z",
      "--name-only",
      `origin/${await this.getBranchName()}`,
      "--",
      await this.toGitPath(relativePath),
    ]);
    return stdout.split("\0").filter(Boolean);
  }

  /** Before anything is changed or published, since after it one of the two files is already gone. */
  async requireDistinctNamesOnDisk(outcome: string): Promise<void> {
    await refuseNamesTheDiskMerges(this.options.repositoryDirectory, await this.listTrackedFiles(), outcome);
  }

  async stageAllAndCommit(commitMessage: string): Promise<{ committed: boolean; commitHash: string }> {
    // Without --sparse, Git refuses a new file whose extension text-only checkout does not cover.
    await this.git(["add", "--all", ...((await this.hasTextOnlyCheckout()) ? ["--sparse"] : [])]);
    const stagedChanges = await this.git(["diff", "--cached", "--name-only"]);
    if (stagedChanges.stdout.trim() === "") {
      return { committed: false, commitHash: await this.getHeadCommitHash() };
    }
    await this.git(["commit", "-m", commitMessage]);
    return { committed: true, commitHash: await this.getHeadCommitHash() };
  }

  /**
   * Returns the clone to what Overleaf currently holds, dropping unpushed commits as well
   * as uncommitted edits.
   *
   * Resetting to HEAD would not be enough. A refused push leaves its commit behind, so the
   * clone sits ahead of and behind Overleaf at once, and a later rebase conflicts on the
   * same lines forever. That is a dead end with no way out but deleting the directory.
   */
  async discardAllLocalChanges(): Promise<{ discardedCommits: number }> {
    await this.fetchRemote();
    const { commitsOnlyOnLocal } = await this.describeRemoteDivergence();
    const branchName = await this.getBranchName();

    await this.git(["reset", "--hard", `origin/${branchName}`]);
    await this.matchNamesOnDisk();
    await bringBackFilesLostToReset((args) => this.git(args));
    await this.git(["clean", "-fd"]);
    return { discardedCommits: commitsOnlyOnLocal };
  }

  /**
   * Git exits with 0 once Overleaf has taken the commits, and moves origin's branch itself. After
   * any other exit Overleaf is asked, because a connection can drop once the commits are in.
   */
  async pushToOverleaf(): Promise<PushResult> {
    const branchName = await this.getBranchName();
    const result = await this.git(["push", "origin", `${branchName}:${branchName}`], {
      tolerateFailure: true,
      timeoutMs: 300_000,
    });
    const report = `${result.stdout}\n${result.stderr}`.trim();
    if (result.exitCode === 0) return { outcome: "pushed", report };
    try {
      await this.fetchRemote();
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      return { outcome: "unconfirmed", report: `${report}\n${reason}`.trim() };
    }
    const { commitsOnlyOnLocal } = await this.describeRemoteDivergence();
    return { outcome: commitsOnlyOnLocal === 0 ? "pushed" : "rejected", report };
  }

  async getRecentCommitLog(maxEntries: number): Promise<string> {
    const { stdout } = await this.git([
      "log",
      `--max-count=${maxEntries}`,
      "--date=iso",
      "--pretty=format:%h  %ad  %an  %s",
    ]);
    return stdout;
  }
}
