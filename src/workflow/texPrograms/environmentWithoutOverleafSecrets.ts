/**
 * What a TeX program may see of this server's environment.
 *
 * A document can read environment variables: `\input|"kpsewhich -var-value=OVERLEAF_GIT_TOKEN"`
 * needs only the restricted shell escape every TeX distribution enables. The documents compiled
 * here are written by co-authors, so nothing that configures this server is passed on.
 */
export function environmentWithoutOverleafSecrets(
  environment: NodeJS.ProcessEnv = process.env,
): NodeJS.ProcessEnv {
  return Object.fromEntries(
    Object.entries(environment).filter(([name]) => !name.toUpperCase().startsWith("OVERLEAF_")),
  );
}
