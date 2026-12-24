import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SubmittedUpdateWatch } from "../../../../src/overleaf/realtime/documentUpdates/submittedUpdateWatch.js";

const DOCUMENT_ID = "d0c000000000000000000001";

function connectionDouble() {
  const listeners = new Map<string, Set<(args: readonly unknown[]) => void>>();
  const closeListeners = new Set<(reason: Error) => void>();
  return {
    connection: {
      onEvent: (name: string, listener: (args: readonly unknown[]) => void) => {
        listeners.set(name, (listeners.get(name) ?? new Set()).add(listener));
      },
      offEvent: (name: string, listener: (args: readonly unknown[]) => void) => {
        listeners.get(name)?.delete(listener);
      },
      onClosed: (listener: (reason: Error) => void) => {
        closeListeners.add(listener);
      },
      offClosed: (listener: (reason: Error) => void) => {
        closeListeners.delete(listener);
      },
      callRemote: () => Promise.resolve([]),
    },
    deliver: (name: string, ...args: unknown[]) => {
      for (const listener of [...(listeners.get(name) ?? [])]) listener(args);
    },
    drop: (reason: Error) => {
      for (const listener of [...closeListeners]) listener(reason);
    },
    listenerCount: () =>
      closeListeners.size + [...listeners.values()].reduce((count, group) => count + group.size, 0),
  };
}

describe("SubmittedUpdateWatch", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("answers with the version the update was applied at", async () => {
    const { connection, deliver } = connectionDouble();
    const watch = new SubmittedUpdateWatch(connection, DOCUMENT_ID, 7);
    deliver("otUpdateApplied", { v: 9, doc: DOCUMENT_ID });
    await expect(watch.appliedAtVersion).resolves.toBe(9);
  });

  it("ignores a co-author's update, another document and an older version", async () => {
    const { connection, deliver } = connectionDouble();
    const watch = new SubmittedUpdateWatch(connection, DOCUMENT_ID, 7);
    deliver("otUpdateApplied", { v: 7, doc: DOCUMENT_ID, op: [{ p: 0, i: "x" }] });
    deliver("otUpdateApplied", { v: 7, doc: "another" });
    deliver("otUpdateApplied", { v: 6, doc: DOCUMENT_ID });
    deliver("otUpdateApplied", { v: 8, doc: DOCUMENT_ID });
    await expect(watch.appliedAtVersion).resolves.toBe(8);
  });

  it("fails as soon as the connection ends instead of waiting for the time limit", async () => {
    const { connection, drop } = connectionDouble();
    const watch = new SubmittedUpdateWatch(connection, DOCUMENT_ID, 7);
    drop(new Error("The connection closed."));
    await expect(watch.appliedAtVersion).rejects.toThrow("The connection closed.");
  });

  it("remembers an error that arrives after the update was called applied", async () => {
    const { connection, deliver } = connectionDouble();
    const watch = new SubmittedUpdateWatch(connection, DOCUMENT_ID, 7);
    deliver("otUpdateApplied", { v: 7, doc: DOCUMENT_ID });
    await watch.appliedAtVersion;
    expect(watch.reportedError).toBeUndefined();
    deliver("otUpdateError", "too many comments or tracked changes");
    expect(watch.reportedError).toBe("too many comments or tracked changes");
  });

  it("leaves no listener and no timer behind when it is stopped", () => {
    const { connection, listenerCount } = connectionDouble();
    const watch = new SubmittedUpdateWatch(connection, DOCUMENT_ID, 7);
    expect(listenerCount()).toBe(3);
    watch.stop();
    expect(listenerCount()).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });
});
