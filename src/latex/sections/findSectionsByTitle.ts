import type { LatexSection } from "../parseLatexSections.js";

const PATH_SEPARATOR = " > ";
const TITLE_AND_LINES = /^(.*) \(lines (\d+)-\d+\)$/;

/** The titles of the sections around one and its own, outermost first: `Study 2 > Results`. */
function describeSectionPath(sections: readonly LatexSection[], section: LatexSection): string {
  const titles = [section.title];
  let { depth } = section;
  for (let index = sections.indexOf(section) - 1; index >= 0 && depth > 0; index -= 1) {
    const earlier = sections[index];
    if (!earlier || earlier.depth >= depth) continue;
    titles.unshift(earlier.title);
    depth = earlier.depth;
  }
  return titles.join(PATH_SEPARATOR);
}

/** A name no other section has, `Study 2 > Results (lines 40-52)`, which findSectionsByTitle accepts. */
export function describeSectionPlace(sections: readonly LatexSection[], section: LatexSection): string {
  return `${describeSectionPath(sections, section)} (lines ${section.startLine}-${section.endLine})`;
}

function findSectionsByWords(sections: readonly LatexSection[], requested: string): LatexSection[] {
  const sameTitle = sections.filter((section) => section.title.toLowerCase() === requested);
  if (sameTitle.length > 0) return sameTitle;
  if (requested.includes(PATH_SEPARATOR)) {
    const samePath = sections.filter((section) =>
      `${PATH_SEPARATOR}${describeSectionPath(sections, section).toLowerCase()}`.endsWith(
        `${PATH_SEPARATOR}${requested}`,
      ),
    );
    if (samePath.length > 0) return samePath;
  }
  return sections.filter((section) => section.title.toLowerCase().includes(requested));
}

/**
 * The sections a requested title can mean, ignoring case. The whole title decides, then the end of
 * a path such as `Study 2 > Results`, then a part of the title. More than one is for the caller to
 * refuse: an edit of the first would silently change the wrong section. Lines after the title
 * choose between them; the title has to match too, because lines move when a document is edited.
 */
export function findSectionsByTitle(
  sections: readonly LatexSection[],
  requestedTitle: string,
): LatexSection[] {
  const requested = requestedTitle.replace(/\s+/g, " ").trim().toLowerCase();
  const found = findSectionsByWords(sections, requested);
  const [, title, startLine] = TITLE_AND_LINES.exec(requested) ?? [];
  if (found.length > 0 || title === undefined) return found;
  return sections.filter(
    (section) =>
      section.startLine === Number(startLine) &&
      describeSectionPath(sections, section).toLowerCase().includes(title),
  );
}
