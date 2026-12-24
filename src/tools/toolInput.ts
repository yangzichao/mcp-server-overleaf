import * as z from "zod/v4";

/**
 * The arguments of one tool, refusing any it does not have.
 *
 * A plain `z.object` drops names it does not know. A call that says `projectName` instead of
 * `project` would then edit and publish the default project, and a misspelled `expectedRevision`
 * would lose the protection it asked for, both without a word to the model.
 */
export function toolInput<Shape extends z.ZodRawShape>(shape: Shape) {
  const argumentNames = Object.keys(shape).join(", ");
  return z.strictObject(shape, {
    error: (issue) =>
      issue.code === "unrecognized_keys"
        ? `This tool has no argument called ${(issue.keys as string[]).join(" or ")}. Its arguments are ${argumentNames}. Nothing was done.`
        : undefined,
  });
}
