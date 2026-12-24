import { RealtimeAnswerTimeoutError, RealtimeCallError } from "../socketIoZeroNineClient.js";

const READ_BEFORE_RETRYING =
  "Read the document before trying again, because sending the same edit twice can duplicate it.";

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Overleaf turned the update down in its answer, so it never reached the document. */
function wasRefused(error: unknown): boolean {
  return error instanceof RealtimeCallError && !(error instanceof RealtimeAnswerTimeoutError);
}

/**
 * Overleaf disconnects everyone in a document when any update to it fails, so the report can be
 * about a co-author's update instead of this one, and only reading the document tells.
 */
export function describeReportedUpdateError(reason: string): RealtimeCallError {
  return new RealtimeCallError(
    `Overleaf reported "${reason}" for this document and closed the connection, so the edit was most likely not saved. ${READ_BEFORE_RETRYING}`,
    "applyOtUpdate",
  );
}

export function describeUnconfirmedUpdate(error: unknown): unknown {
  if (wasRefused(error)) return error;
  return new RealtimeCallError(
    `${messageOf(error)} The edit had already been sent, so it may be in the document. ${READ_BEFORE_RETRYING}`,
    "applyOtUpdate",
  );
}

export function describeUpdateNotKept(): RealtimeCallError {
  return new RealtimeCallError(
    "Overleaf received the edit but did not save it, so the document is unchanged.",
    "applyOtUpdate",
  );
}
