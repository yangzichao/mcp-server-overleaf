import { toEditorSafeText, withEditorLineEnds } from "../../../overleaf/realtime/editorSafeText.js";
import { generateTrackedChangeIdSeed } from "../../../overleaf/realtime/overleafRealtimeSession.js";
import { buildSnippetChangeOperations } from "../../../overleaf/realtime/replacementOperations.js";
import { type ToolContext, type ToolTextResult, textResult } from "../../toolContext.js";
import { findTextOffset } from "../describeTrackedChanges.js";
import { requireDocument, requireReviewCapableProject, withReviewSession } from "../openReviewSession.js";

export interface SuggestedEdit {
  readonly project: string | undefined;
  readonly path: string;
  readonly findText: string;
  readonly replaceWith: string;
}

/**
 * Sends the replacement the way the web editor does with track changes on, so it arrives in the
 * review panel as a suggestion rather than as finished text.
 */
export function suggestEdit(context: ToolContext, edit: SuggestedEdit): Promise<ToolTextResult> {
  const replaceWith = toEditorSafeText(edit.replaceWith, "replaceWith");
  const findText = withEditorLineEnds(edit.findText);
  return withReviewSession(context, edit.project, async (session) => {
    requireReviewCapableProject(session);
    const document = requireDocument(session, edit.path);
    const joined = await session.joinDocument(document.documentId);
    const position = findTextOffset(joined.lines, findText, "Nothing was suggested.");

    const operations = buildSnippetChangeOperations(position, findText, replaceWith);
    if (operations.length === 0) {
      return textResult("replaceWith is the same text as findText, so there is nothing to suggest.");
    }

    await session.applyOperations(
      document.documentId,
      joined.version,
      operations,
      generateTrackedChangeIdSeed(),
    );
    return textResult(
      `Suggested in ${document.path}: replace "${findText}" with "${replaceWith}".\n` +
        "It is in Overleaf now, in the review panel, waiting to be accepted or rejected.",
    );
  });
}
