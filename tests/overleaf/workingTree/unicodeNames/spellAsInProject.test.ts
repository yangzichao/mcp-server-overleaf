import { describe, expect, it } from "vitest";
import { spellAsInProject } from "../../../../src/overleaf/workingTree/unicodeNames/spellAsInProject.js";

const composed = (name: string) => name.normalize("NFC");
const decomposed = (name: string) => name.normalize("NFD");

describe("spelling a path as the project does", () => {
  it("uses the project's spelling of a file and of the folders above it", () => {
    const projectPath = `${decomposed("Résumé")}/${composed("été")}.tex`;
    expect(spellAsInProject(composed("Résumé/été.tex"), [projectPath])).toBe(projectPath);
    expect(spellAsInProject(decomposed("Résumé/été.tex"), [projectPath])).toBe(projectPath);
  });

  it("puts a new file into the folder that is there, under the name it was given", () => {
    const folder = decomposed("Résumé");
    expect(spellAsInProject(composed("Résumé/né.tex"), [`${folder}/a.tex`])).toBe(
      `${folder}/${composed("né.tex")}`,
    );
  });

  it("prefers the exact spelling when the project has both", () => {
    const both = [decomposed("é.tex"), composed("é.tex")];
    expect(spellAsInProject(composed("é.tex"), both)).toBe(composed("é.tex"));
    expect(spellAsInProject(decomposed("é.tex"), both)).toBe(decomposed("é.tex"));
  });

  it("leaves a name the project does not have as it is", () => {
    expect(spellAsInProject("图/结果.csv", ["main.tex"])).toBe("图/结果.csv");
  });
});
