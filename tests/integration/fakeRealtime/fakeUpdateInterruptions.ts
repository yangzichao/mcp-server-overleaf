import type { WebSocket as ServerWebSocket } from "ws";

import { encodeSocketIoEvent } from "../../../src/overleaf/realtime/socketIoZeroNineProtocol.js";

/** What can happen between this server's `applyOtUpdate` and the moment the document has changed. */
export type FakeUpdateInterruption =
  /** A co-author's update fails, and Overleaf disconnects everyone in the document. */
  | { readonly kind: "document-fails-before-the-answer"; readonly error: string }
  /**
   * `otUpdateApplied` goes out before `ShareJsUpdateManager` checks the size and `RangesManager`
   * the ranges; a failed check throws the update away. Without `error` its report got lost.
   */
  | { readonly kind: "applied-then-thrown-away"; readonly error?: string }
  /** The update is applied, but the socket dies before `otUpdateApplied` arrives. */
  | { readonly kind: "connection-lost-after-the-answer" }
  /** A co-author's insertion is applied first, so this update is transformed past it. */
  | {
      readonly kind: "collaborator-types-first";
      readonly position: number;
      readonly text: string;
      readonly thenFailsWith?: string;
    };

/** `_processErrorFromDocumentUpdater`: the error event, then a disconnect. */
export function sendUpdateError(webSocket: ServerWebSocket, error: string): void {
  webSocket.send(encodeSocketIoEvent("otUpdateError", [error, { error }]));
  webSocket.send("0::");
  webSocket.close();
}

/** `transformComponent` in `text.js`: later positions move, and rebuilt insertions lose their `u`. */
export function transformPastInsertion(
  operations: readonly unknown[],
  insertion: { readonly p: number; readonly i: string },
): unknown[] {
  return operations.map((raw) => {
    const { u: _undo, ...operation } = raw as { p: number; u?: unknown };
    return operation.p > insertion.p ? { ...operation, p: operation.p + insertion.i.length } : operation;
  });
}
