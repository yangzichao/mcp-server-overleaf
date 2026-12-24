/**
 * Overleaf's editor cannot hold characters outside the Basic Multilingual Plane, such as emoji or
 * the mathematical alphanumerics (𝔸, 𝒞), nor a NUL. The web editor's `filter-characters.ts`
 * replaces all of them with U+FFFD as they are typed, and document-updater's `_sanitizeUpdate`
 * replaces every surrogate in an insertion it receives, so an emoji sent here would arrive as "��". Refusing it says so
 * before the paper is changed; LaTeX has a command for each of them.
 */
const UNSUPPORTED_CHARACTER_PATTERN = /[\0\uD800-\uDFFF]/;

/**
 * document-updater splits what it stores at `\r\n`, `\n` and `\r`, so a document only ever holds
 * `\n`. Positions of suggestions and comments are counted in the text it received, so a `\r` sent
 * to it makes them miss the stored text and it throws the whole update away.
 */
export function withEditorLineEnds(text: string): string {
  return text.replace(/\r\n?/g, "\n");
}

/** `text` as it can be sent to the editor, or an error naming the character it cannot hold. */
export function toEditorSafeText(text: string, argumentName: string): string {
  const match = UNSUPPORTED_CHARACTER_PATTERN.exec(text);
  if (!match) return withEditorLineEnds(text);
  const character = text.codePointAt(match.index) ?? 0;
  const shown =
    character === 0
      ? "NUL"
      : `"${String.fromCodePoint(character)}" (U+${character.toString(16).toUpperCase()})`;
  throw new Error(
    `${argumentName} contains ${shown}, which Overleaf's editor stores as the replacement character "�", so nothing was changed. ` +
      "Write it as a LaTeX command instead, for example \\mathbb{A} for 𝔸, or remove it.",
  );
}
