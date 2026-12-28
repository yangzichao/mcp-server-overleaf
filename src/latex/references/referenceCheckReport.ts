import type { BibliographyGrammar } from "../bibliography/bibliographyReadingRules.js";
import type { BibliographySyntaxError } from "../bibliography/bibliographySyntaxError.js";
import type { MissingProjectFile } from "../includes/walkIncludedFiles.js";
import type { SourceLocation } from "../source/scannedSource.js";

/** What `check_references` found. Problems first, then things worth a look that are not errors. */

export interface UndefinedKey {
  readonly key: string;
  /** The command at the first use, e.g. eqref or citep. */
  readonly command: string;
  readonly locations: SourceLocation[];
  /** A defined key that matches this one except for letter case, which is the usual typo. */
  readonly differsOnlyInCaseFrom: string | undefined;
}

export interface DuplicateKey {
  readonly key: string;
  readonly locations: SourceLocation[];
}

/** The part of the report about the bibliography and what the document cites from it. */
export interface CitationReport {
  readonly bibliographyFiles: string[];
  /** The program that reads the bibliography files. */
  readonly bibliographyProgram: BibliographyGrammar;
  readonly hasThebibliography: boolean;
  readonly undefinedCitations: UndefinedKey[];
  readonly duplicateBibliographyKeys: DuplicateKey[];
  readonly bibliographySyntaxErrors: BibliographySyntaxError[];
  readonly unusedBibliographyEntries: string[];
  readonly citesEveryEntry: boolean;
  /** Set when a named bibliography file is missing, so no citation could be checked against it. */
  readonly citationsNotCheckedBecause: string | undefined;
}

export interface ReferenceCheckReport extends CitationReport {
  readonly mainTexFile: string;
  /** Every .tex file read, in document order, the main file first. */
  readonly checkedFiles: string[];

  readonly undefinedReferences: UndefinedKey[];
  readonly duplicateLabels: DuplicateKey[];
  readonly missingFiles: MissingProjectFile[];

  readonly unusedLabels: string[];
  readonly pathsBuiltFromMacros: number;
  readonly texFilesNotIncluded: string[];
}

export function countReferenceProblems(report: ReferenceCheckReport): number {
  return (
    report.undefinedReferences.length +
    report.undefinedCitations.length +
    report.duplicateLabels.length +
    report.duplicateBibliographyKeys.length +
    report.bibliographySyntaxErrors.length +
    report.missingFiles.length
  );
}
