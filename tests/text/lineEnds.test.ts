import { describe, expect, it } from "vitest";
import { withLineEndsOf } from "../../src/text/lineEnds.js";

describe("line ends of text going into a file", () => {
  it.each([
    ["a file of CRLF lines", "a\r\nb\r\n", "x\ny\r\nz", "x\r\ny\r\nz"],
    ["a file of LF lines", "a\nb\n", "x\ny", "x\ny"],
    ["a file with both", "a\r\nb\n", "x\ny", "x\ny"],
    ["a file that starts with an empty LF line", "\na\r\n", "x\ny", "x\ny"],
    ["a file of one line", "a", "x\ny", "x\ny"],
  ])("match %s", (_name, fileContent, text, expected) => {
    expect(withLineEndsOf(fileContent, text)).toBe(expected);
  });
});
