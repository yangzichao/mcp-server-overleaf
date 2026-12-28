import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { BibliographyCursor } from "../../../../src/latex/bibliography/bibliographyCursor.js";

const NOT_IN_A_NAME = /[\s"#%'(),={}]/;

const braced = fc
  .array(fc.constantFrom("word", " ", "{x}", "{a{b}c}", '"', "\\", "#", "%", "北京", "𝔸", ","), {
    maxLength: 5,
  })
  .map((pieces) => pieces.join(""));
const quotedInside = fc
  .array(fc.constantFrom("word", " ", "{x}", '{"}', "\\", "#", "%", "北京", ","), { maxLength: 5 })
  .map((pieces) => pieces.join(""));
const macroName = fc.stringMatching(/^[a-zA-Z][a-zA-Z0-9_.:+-]{0,6}$/);

const valuePart = fc.oneof(
  braced.map((inside) => ({ written: `{${inside}}`, read: inside })),
  quotedInside.map((inside) => ({ written: `"${inside}"`, read: inside })),
  fc.stringMatching(/^[0-9]{1,4}$/).map((digits) => ({ written: digits, read: digits })),
  macroName.map((name) => ({ written: name, read: `<${name.toLowerCase()}>` })),
);
const space = fc.constantFrom("", " ", "\n", "\t ");
const writtenValue = fc
  .array(fc.tuple(valuePart, space, space), { minLength: 1, maxLength: 4 })
  .map((parts) => ({
    written: parts.map(([part, before, after]) => `${before}${part.written}${after}`).join("#"),
    read: parts.map(([part]) => part.read).join(""),
  }));
const valueEnd = fc.constantFrom(",", "}", ")", "", ",\n  title = {x}");

const expandMacro = (name: string) => `<${name.toLowerCase()}>`;

const anyGrammar = fc.constantFrom("BibTeX" as const, "biber" as const);

const anyBibText = fc
  .array(fc.constantFrom("{", "}", '"', "#", ",", " ", "\n", "a", "1", "%", "=", "(", ")", "@", "北"), {
    maxLength: 20,
  })
  .map((pieces) => pieces.join(""));

const anyRead = fc.constantFrom<(cursor: BibliographyCursor) => unknown>(
  (cursor) => cursor.readValue(expandMacro),
  (cursor) => cursor.readName(),
  (cursor) => cursor.readKey("{"),
  (cursor) => cursor.readKey("("),
  (cursor) => cursor.skipIgnored(),
  (cursor) => cursor.skipToNextAt(),
  (cursor) => cursor.skipBalanced("{", "}"),
);

describe("BibliographyCursor properties", () => {
  it("reads a value of braced, quoted, numeric and macro parts joined with #, stopping where it ends", () => {
    fc.assert(
      fc.property(
        fc.constantFrom("", "@misc{k, title ="),
        writtenValue,
        valueEnd,
        anyGrammar,
        (before, value, after, grammar) => {
          const text = `${before}${value.written}${after}`;
          const cursor = new BibliographyCursor(text, before.length, grammar);
          expect(cursor.readValue(expandMacro)).toBe(value.read);
          expect(text.slice(cursor.position)).toBe(after);
          expect(cursor.rejected).toBeUndefined();
        },
      ),
    );
  });

  it("never throws or moves backwards or past the end, whatever it is asked to read", () => {
    fc.assert(
      fc.property(anyBibText, fc.nat(), anyRead, anyGrammar, (text, startSeed, read, grammar) => {
        const start = text.length === 0 ? 0 : startSeed % (text.length + 1);
        const cursor = new BibliographyCursor(text, start, grammar);
        read(cursor);
        expect(cursor.position).toBeGreaterThanOrEqual(start);
        expect(cursor.position).toBeLessThanOrEqual(text.length);
      }),
    );
  });

  it("reads a name that does not start with a digit and holds none of the characters that end a name", () => {
    fc.assert(
      fc.property(anyBibText, anyGrammar, (text, grammar) => {
        const cursor = new BibliographyCursor(text, 0, grammar);
        const name = cursor.readName();
        expect(cursor.position).toBe(name.length);
        expect(text.startsWith(name)).toBe(true);
        if (name !== "") {
          expect(name[0]).not.toMatch(/[0-9]/);
          expect(name).not.toMatch(NOT_IN_A_NAME);
        }
      }),
    );
  });

  it("reads a BibTeX key up to a comma or white space, and up to a } only in an entry opened with {", () => {
    fc.assert(
      fc.property(anyBibText, fc.constantFrom("{", "("), (text, opener) => {
        const cursor = new BibliographyCursor(text, 0, "BibTeX");
        const key = cursor.readKey(opener);
        expect(key).not.toMatch(/[\s,]/);
        if (opener === "{") expect(key).not.toContain("}");
        const next = text[key.length];
        if (next !== undefined)
          expect(next === "," || /\s/.test(next) || (opener === "{" && next === "}")).toBe(true);
      }),
    );
  });
});
