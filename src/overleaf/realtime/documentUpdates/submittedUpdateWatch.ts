import { RealtimeAnswerTimeoutError, type SocketIoZeroNineClient } from "../socketIoZeroNineClient.js";

const UPDATE_APPLIED_TIMEOUT_MS = 30_000;

type WatchedConnection = Pick<
  SocketIoZeroNineClient,
  "onEvent" | "offEvent" | "onClosed" | "offClosed" | "callRemote"
>;

/**
 * Listens for what Overleaf says about one update after it was sent.
 *
 * `DocumentUpdaterController` sends `otUpdateApplied` to everyone in the document. The sender gets
 * `{ v, doc }`; everyone else gets the whole update with its `op`, so an event that carries `op`
 * is a co-author's and says nothing about this update. `otUpdateError` goes to everyone as well,
 * whoever caused it, and each of them is disconnected right after it.
 */
export class SubmittedUpdateWatch {
  /** The document version the update was applied at, so the document is one version later. */
  readonly appliedAtVersion: Promise<number>;
  private overleafError: string | undefined;
  private stopListening: () => void = () => undefined;

  constructor(connection: WatchedConnection, documentId: string, submittedVersion: number) {
    this.appliedAtVersion = new Promise((resolve, reject) => {
      const onApplied = ([update]: readonly unknown[]) => {
        if (!update || typeof update !== "object") return;
        const applied = update as { doc?: unknown; v?: unknown; op?: unknown };
        if (applied.doc !== documentId || applied.op !== undefined) return;
        if (typeof applied.v === "number" && applied.v >= submittedVersion) resolve(applied.v);
      };
      const onError = ([message]: readonly unknown[]) => {
        this.overleafError = typeof message === "string" ? message : "unspecified error";
        reject(new Error(this.overleafError));
      };
      const timer = setTimeout(() => {
        reject(
          new RealtimeAnswerTimeoutError(
            "Overleaf accepted the update but never confirmed it was applied.",
            "applyOtUpdate",
          ),
        );
      }, UPDATE_APPLIED_TIMEOUT_MS);
      connection.onEvent("otUpdateApplied", onApplied);
      connection.onEvent("otUpdateError", onError);
      connection.onClosed(reject);
      this.stopListening = () => {
        clearTimeout(timer);
        connection.offEvent("otUpdateApplied", onApplied);
        connection.offEvent("otUpdateError", onError);
        connection.offClosed(reject);
      };
    });
  }

  /** What `otUpdateError` said, if it has arrived; it can follow `otUpdateApplied`. */
  get reportedError(): string | undefined {
    return this.overleafError;
  }

  stop(): void {
    this.stopListening();
  }
}
