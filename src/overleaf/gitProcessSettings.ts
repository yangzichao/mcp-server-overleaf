/**
 * Feeds the Overleaf token to git through a credential helper that reads it from
 * the child process environment. The token therefore never appears in argv (visible
 * to every process on the machine via `ps`) and is never written into `.git/config`.
 */
const CREDENTIAL_HELPER_SHELL_SNIPPET =
  '!f() { test "$1" = get && echo username=git && echo "password=$OVERLEAF_GIT_TOKEN"; }; f';

/**
 * Configuration this server must own rather than inherit.
 *
 * `GIT_CONFIG_NOSYSTEM` below only silences `/etc/gitconfig`; the user's own
 * `~/.gitconfig` still applies to every command we run. `commit.gpgsign=true` makes the
 * commit inside push_changes fail with "gpg failed to sign the data", or block on a
 * passphrase prompt no MCP client can answer, and `push.gpgSign=true` makes the push fail,
 * since Overleaf takes no signed pushes. A global `core.hooksPath` runs someone's hooks
 * against a clone they have never seen, and a non-zero hook refuses the commit. A global
 * ignore file with `*.pdf` in it, common among people who write LaTeX, leaves a figure out
 * of the push without a word.
 *
 * The rest of the user's global configuration is deliberately left alone, because an
 * `http.proxy` or `url.*.insteadOf` they need to reach Overleaf at all also lives there.
 */
const OVERRIDDEN_GIT_CONFIGURATION = [
  "credential.helper=",
  `credential.helper=${CREDENTIAL_HELPER_SHELL_SNIPPET}`,
  "core.askPass=",
  "commit.gpgsign=false",
  "push.gpgSign=false",
  "core.hooksPath=",
  "core.excludesFile=",
  "core.attributesFile=",
  "status.showUntrackedFiles=normal",
  "color.ui=false",
  "color.diff=false",
  // Names with accents or in Chinese are shown as they are, not as \303\251.
  "core.quotePath=false",
] as const;

/**
 * Variables that point Git at another repository, or change what a command means. Git sets the
 * first group for its hooks and aliases, and a client started from one passes them on; with
 * GIT_DIR inherited, every command here would edit and push that repository instead of the clone.
 */
const VARIABLES_NOT_INHERITED = [
  "GIT_ALTERNATE_OBJECT_DIRECTORIES",
  "GIT_COMMON_DIR",
  "GIT_DIR",
  "GIT_GRAFT_FILE",
  "GIT_IMPLICIT_WORK_TREE",
  "GIT_INDEX_FILE",
  "GIT_NAMESPACE",
  "GIT_OBJECT_DIRECTORY",
  "GIT_PREFIX",
  "GIT_SHALLOW_FILE",
  "GIT_WORK_TREE",
  "GIT_EXTERNAL_DIFF",
  "GIT_GLOB_PATHSPECS",
  "GIT_ICASE_PATHSPECS",
  "GIT_LITERAL_PATHSPECS",
  "GIT_NOGLOB_PATHSPECS",
] as const;

export function withOverriddenConfiguration(args: readonly string[]): string[] {
  return [...OVERRIDDEN_GIT_CONFIGURATION.flatMap((setting) => ["-c", setting]), ...args];
}

export function gitEnvironment(overleafGitToken: string): NodeJS.ProcessEnv {
  const inherited = { ...process.env };
  for (const variable of VARIABLES_NOT_INHERITED) delete inherited[variable];
  return {
    ...inherited,
    OVERLEAF_GIT_TOKEN: overleafGitToken,
    GIT_TERMINAL_PROMPT: "0",
    GIT_ASKPASS: "",
    GIT_CONFIG_NOSYSTEM: "1",
    LC_ALL: "C",
  };
}
