import { describe, expect, it } from "vitest";

import type { JoinedDocument } from "../../../src/overleaf/realtime/overleafRealtimeSession.js";
import type { TrackedChange } from "../../../src/overleaf/realtime/trackedChangeRanges.js";
import {
  describeDecidedChanges,
  requireChangesGone,
  type SelectedChanges,
} from "../../../src/tools/review/suggestionActions/selectTrackedChanges.js";

function deletion(changeId: string, text: string, position: number): TrackedChange {
  return { changeId, kind: "deletion", text, position, authorId: undefined, madeAt: undefined };
}

function documentWith(line: string, changes: readonly TrackedChange[]): JoinedDocument {
  return { documentId: "doc", lines: [line], version: 2, ranges: { changes, comments: [] } };
}

/** ranges-tracker joined "quick " to the rejected deletion of "the " and kept the latter's id. */
const selected: SelectedChanges = {
  document: { path: "main.tex", documentId: "doc" },
  lines: ["We use brown fox"],
  version: 1,
  changes: [deletion("b1", "the ", 7)],
};

describe("checking that decided suggestions are gone", () => {
  it("accepts another suggestion under the same id and says it is still pending", () => {
    const after = documentWith("We use the brown fox", [deletion("b1", "quick ", 11)]);
    expect(() => requireChangesGone(after, selected)).not.toThrow();
    expect(describeDecidedChanges("Rejected", selected, after)).toBe(
      [
        "Rejected 1 suggestion in main.tex:",
        '- [b1] line 1: delete "the "',
        "Overleaf keeps a neighbouring suggestion under the same id. It is still pending and was not decided:",
        '- [b1] line 1: delete "quick "',
      ].join("\n"),
    );
  });

  it("fails while the decided suggestion itself is still listed", () => {
    const after = documentWith("We use brown fox", [deletion("b1", "the ", 7)]);
    expect(() => requireChangesGone(after, selected)).toThrow(/1 of the suggestions are still pending/);
  });
});
