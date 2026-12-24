import { extractSectionText, type LatexSection, parseLatexSections } from "../../latex/parseLatexSections.js";
import { describeSectionPath, findSectionsByTitle } from "../../latex/sections/findSectionsByTitle.js";
import { truncateForModel } from "../toolContext.js";

export function requireSectionByTitle(path: string, content: string, sectionTitle: string): LatexSection {
  const sections = parseLatexSections(content);
  const [section, ...others] = findSectionsByTitle(sections, sectionTitle);
  if (section && others.length === 0) return section;
  if (section) {
    const candidates = [section, ...others].map(
      (entry) => `${describeSectionPath(sections, entry)} (lines ${entry.startLine}-${entry.endLine})`,
    );
    throw new Error(
      `"${sectionTitle}" matches ${candidates.length} sections in ${path}, so none was chosen: ${candidates.join("; ")}. ` +
        "Pass the whole title, with the titles of the sections around it when it repeats, as in Study 2 > Results.",
    );
  }
  const titles = sections.map((entry) => entry.title);
  throw new Error(
    titles.length === 0
      ? `No section matching "${sectionTitle}" in ${path}, which has no section headings.`
      : `No section matching "${sectionTitle}" in ${path}. Available: ${titles.join(", ")}`,
  );
}

/** One section's source, from its heading to the next heading at the same or a shallower level. */
export function readSectionByTitle(path: string, content: string, sectionTitle: string): string {
  return truncateForModel(extractSectionText(content, requireSectionByTitle(path, content, sectionTitle)));
}
