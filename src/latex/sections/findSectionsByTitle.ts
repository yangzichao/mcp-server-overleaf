import type { LatexSection } from "../parseLatexSections.js";

const PATH_SEPARATOR = " > ";

/** The titles of the sections around one and its own, outermost first: `Study 2 > Results`. */
export function describeSectionPath(sections: readonly LatexSection[], section: LatexSection): string {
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

/**
 * The sections a requested title can mean, ignoring case. The whole title decides, then the end of
 * a path such as `Study 2 > Results`, then a part of the title. More than one is for the caller to
 * refuse: an edit of the first would silently change the wrong section.
 */
export function findSectionsByTitle(
  sections: readonly LatexSection[],
  requestedTitle: string,
): LatexSection[] {
  const requested = requestedTitle.replace(/\s+/g, " ").trim().toLowerCase();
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
