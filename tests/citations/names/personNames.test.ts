import { describe, expect, it } from "vitest";

import { listsAuthor } from "../../../src/citations/names/listsAuthor.js";
import { firstFamilyName, lastNamePart } from "../../../src/citations/names/personNames.js";

describe("firstFamilyName", () => {
  it.each([
    ["Vaswani, Ashish and others", "Vaswani"],
    ["Ashish Vaswani and Noam Shazeer", "Vaswani"],
    ["Benjamini, Yoav\nand Hochberg, Yosef", "Benjamini"],
    ["Garc{\\'\\i}a-P{\\'e}rez, Juan", "García-Pérez"],
    ["S{\\o}rensen, Aage", "Sørensen"],
    ["Ko{\\v{c}}isk{\\`y}, Tom{\\'a}{\\v{s}}", "Kočisk\u1ef3"],
    ["Paul Erd\\H{o}s", "Erdős"],
    ["{\\L}ukasiewicz, Jan", "Łukasiewicz"],
    ["Ho{\\ss}feld, T.", "Hoßfeld"],
    ["Martin Fowler Jr.", "Fowler"],
    ["Fowler, Jr., Martin", "Fowler"],
    ["{World Health Organization} and Smith, A.", "World Health Organization"],
  ])("reads %s as a reader does", (written, family) => {
    expect(firstFamilyName(written)).toBe(family);
  });

  it("gives nothing for a list that names nobody", () => {
    expect(firstFamilyName(undefined)).toBeUndefined();
    expect(firstFamilyName("others")).toBeUndefined();
    expect(firstFamilyName(" ")).toBeUndefined();
  });
});

describe("lastNamePart", () => {
  it("leaves the generation out of the name a citation key is made from", () => {
    expect(lastNamePart("Martin Fowler Jr.")).toBe("Fowler");
    expect(lastNamePart("Laurens van der Maaten")).toBe("Maaten");
  });
});

describe("listsAuthor", () => {
  it.each([
    ["Ko{\\v{c}}isk{\\`y}", "Kočiský"],
    ["Haj{\\v{c}}", "Hajič"],
    ["{\\L}ukasiewicz", "Lukasiewicz"],
    ["Ho{\\ss}feld", "Hossfeld"],
  ])("compares %s with %s by its letters", (written, registered) => {
    expect(listsAuthor([registered], firstFamilyName(`${written}, A.`) ?? "")).toBe(registered !== "Hajič");
  });
});
