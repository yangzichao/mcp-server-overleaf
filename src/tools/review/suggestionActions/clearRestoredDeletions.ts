import type {
  JoinedDocument,
  OverleafRealtimeSession,
} from "../../../overleaf/realtime/overleafRealtimeSession.js";
import { acceptTrackedChanges } from "../../../overleaf/realtime/trackedChangeDecisions.js";
import type { OverleafWebClient } from "../../../overleaf/web/overleafWebClient.js";
import { findUndecidedChanges, type SelectedChanges } from "./selectTrackedChanges.js";

/**
 * Takes away rejected deletions that are still listed although their text is back.
 *
 * When a co-author's edit reaches Overleaf between this server's read and its rejection,
 * document-updater transforms the rejection to the newer version, and `text.js` rebuilds the
 * insertion without its undo flag. ranges-tracker then puts the text back as an ordinary insertion
 * and keeps the suggested deletion, so rejecting it again would insert the text twice. Accepting
 * a suggested deletion only takes it off the list, which is all that is left to do.
 */
export async function clearRestoredDeletions(
  session: OverleafRealtimeSession,
  webClient: OverleafWebClient,
  after: JoinedDocument,
  selected: SelectedChanges,
): Promise<JoinedDocument> {
  const restoredDeletions = findUndecidedChanges(after, selected).filter(
    (change) => change.kind === "deletion",
  );
  if (restoredDeletions.length === 0) return after;
  await acceptTrackedChanges(
    webClient,
    session.project.projectId,
    after.documentId,
    restoredDeletions.map((change) => change.changeId),
  );
  return session.joinDocument(after.documentId);
}
