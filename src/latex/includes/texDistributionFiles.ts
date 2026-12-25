/**
 * Files a document names without having them, because every TeX distribution ships them. They are
 * not missing, and no static check needs to read them.
 */
const TEX_FILES: ReadonlySet<string> = new Set([
  "glyphtounicode",
  "epsf",
  "xy",
  "random",
  "binhex",
  "supp-pdf.mkii",
  "supp-mis",
  "pdfmsym",
]);
/** Both hold journal abbreviations and no entries. */
const BIBLIOGRAPHY_FILES: ReadonlySet<string> = new Set(["ieeeabrv.bib", "ieeefull.bib"]);
/** The pictures of the mwe package, such as example-image-a and example-grid-100x100pt. */
const GRAPHICS = /^example-(?:image|grid)(?:-[A-Za-z0-9]+)*(?:\.[A-Za-z]+)?$/;

export function isTexFileOfTheDistribution(fileName: string): boolean {
  return TEX_FILES.has(fileName.replace(/\.tex$/i, ""));
}

export function isBibliographyFileOfTheDistribution(fileName: string): boolean {
  return BIBLIOGRAPHY_FILES.has(fileName.toLowerCase());
}

export function isGraphicOfTheDistribution(fileName: string): boolean {
  return GRAPHICS.test(fileName);
}
