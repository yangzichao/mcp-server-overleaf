import { describe, expect, it } from "vitest";

import { toEditorSafeText } from "../../../src/overleaf/realtime/editorSafeText.js";

describe("toEditorSafeText", () => {
  it("accepts text in the Basic Multilingual Plane, Chinese, accents and LaTeX included", () => {
    expect(() => toEditorSafeText("中文 ünïcode $$x$$ \\mathbb{A} — “quoted”", "replaceWith")).not.toThrow();
  });

  it("refuses an emoji, naming it and its code point", () => {
    expect(() => toEditorSafeText("done 😀", "replaceWith")).toThrow(/"😀" \(U\+1F600\)/);
  });

  it("refuses a mathematical alphanumeric and suggests the LaTeX command", () => {
    expect(() => toEditorSafeText("𝔸", "replaceWith")).toThrow(/\\mathbb\{A\}/);
  });

  it("turns every kind of line end into the one Overleaf stores", () => {
    expect(toEditorSafeText("one\r\ntwo\rthree\nfour", "content")).toBe("one\ntwo\nthree\nfour");
  });

  it("refuses a NUL", () => {
    expect(() => toEditorSafeText("a\0b", "replaceWith")).toThrow(/contains NUL/);
  });
});
