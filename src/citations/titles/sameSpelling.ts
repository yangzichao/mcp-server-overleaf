const MINIMUM_LETTERS = 5;

/**
 * Whether two words are one word spelled two ways: a single letter added, left out, changed or
 * swapped with its neighbour, as in `modelling` and `modeling`. The first letter has to agree, so
 * `typical` and `atypical` stay apart, and a short word has to agree in full.
 */
export function isSameWordSpelledDifferently(left: string, right: string): boolean {
  const [shorter, longer] = left.length <= right.length ? [left, right] : [right, left];
  if (shorter.length < MINIMUM_LETTERS || longer.length - shorter.length > 1) return false;
  if (shorter[0] !== longer[0] || /\d/.test(shorter + longer)) return false;
  let start = 0;
  while (start < shorter.length && shorter[start] === longer[start]) start += 1;
  let end = 0;
  while (end < shorter.length - start && shorter.at(-1 - end) === longer.at(-1 - end)) end += 1;
  const changedInShorter = shorter.slice(start, shorter.length - end);
  const changedInLonger = longer.slice(start, longer.length - end);
  if (changedInLonger.length <= 1) return true;
  return changedInShorter.length === 2 && changedInShorter === [...changedInLonger].reverse().join("");
}
