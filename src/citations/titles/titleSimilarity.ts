import { isSameWordSpelledDifferently } from "./sameSpelling.js";
import { comparableWords, readableTitle } from "./titleWords.js";

/**
 * Whether a title in a .bib file and a title a registry holds name the same work. One word can
 * make it another work: "Attention is not all you need" is a reply to "Attention is all you need",
 * and "Deep learning for speech recognition" is not "Deep learning for image recognition".
 */

const WORDS_THAT_SAY_LITTLE = new Set(
  "a an and as at by for from in into of on or over the to towards toward under using via with".split(" "),
);

/** With one word in seven or fewer different the titles name two works; in a longer title it is a slip. */
const COST_OF_A_DIFFERENT_WORD = 1.5;

/** At or above this, the titles are taken to name the same work. */
export const SAME_WORK_THRESHOLD = 0.8;

/** Fewer words than this could be the opening of too many titles. */
const MINIMUM_WORDS_WITHOUT_SUBTITLE = 4;
const SUBTITLE_SEPARATOR = /[:;?!.()–—]|\s-{1,3}(?=\s)|--/g;

/** `pre training` becomes `pretraining` when the other title writes it as one word. */
function joinWordsWrittenAsOne(words: readonly string[], otherWords: ReadonlySet<string>): string[] {
  const joined: string[] = [];
  for (let index = 0; index < words.length; index += 1) {
    const word = words[index] ?? "";
    const withNext = `${word}${words[index + 1] ?? ""}`;
    if (index + 1 < words.length && !otherWords.has(word) && otherWords.has(withNext)) {
      joined.push(withNext);
      index += 1;
    } else joined.push(word);
  }
  return joined;
}

/** What is left of both lists once every pair `isSame` accepts has been taken out. */
function removePairs(
  left: readonly string[],
  right: readonly string[],
  isSame: (leftWord: string, rightWord: string) => boolean,
): { left: string[]; right: string[] } {
  const remainingRight = [...right];
  const remainingLeft = left.filter((leftWord) => {
    const partner = remainingRight.findIndex((rightWord) => isSame(leftWord, rightWord));
    if (partner !== -1) remainingRight.splice(partner, 1);
    return partner === -1;
  });
  return { left: remainingLeft, right: remainingRight };
}

function saysSomething(word: string): boolean {
  return !WORDS_THAT_SAY_LITTLE.has(word);
}

function compareWords(leftWords: readonly string[], rightWords: readonly string[]): number {
  const left = joinWordsWrittenAsOne(leftWords, new Set(rightWords));
  const right = joinWordsWrittenAsOne(rightWords, new Set(leftWords));
  const exact = removePairs(left, right, (leftWord, rightWord) => leftWord === rightWord);
  const different = removePairs(exact.left, exact.right, isSameWordSpelledDifferently);
  const isAllDifferent = different.left.length === left.length && different.right.length === right.length;
  if (isAllDifferent) return 0;
  const count = Math.max(left.filter(saysSomething).length, right.filter(saysSomething).length);
  const differences = Math.max(
    different.left.filter(saysSomething).length,
    different.right.filter(saysSomething).length,
  );
  if (differences === 0) return 1;
  return Math.max(0, 1 - (COST_OF_A_DIFFERENT_WORD * differences) / count);
}

/** The title without its subtitle, and, when an acronym opens it as in `BERT: ...`, without the acronym. */
function partsAroundSubtitle(readable: string): string[] {
  const parts: string[] = [];
  for (const separator of readable.matchAll(SUBTITLE_SEPARATOR)) {
    const opening = readable.slice(0, separator.index);
    if (parts.length === 0 && comparableWords(opening).length === 1) {
      parts.push(readable.slice(separator.index + separator[0].length));
    }
    parts.push(opening);
  }
  return parts;
}

function isTitleWithoutSubtitle(words: readonly string[], fullTitle: string): boolean {
  if (words.length < MINIMUM_WORDS_WITHOUT_SUBTITLE) return false;
  const written = words.join(" ");
  return partsAroundSubtitle(fullTitle).some((part) => comparableWords(part).join(" ") === written);
}

/** Between 0 and 1, whichever title comes first. */
export function titleSimilarity(oneTitle: string, otherTitle: string): number {
  const [left, right] = [readableTitle(oneTitle), readableTitle(otherTitle)].sort() as [string, string];
  const leftWords = comparableWords(left);
  const rightWords = comparableWords(right);
  if (leftWords.length === 0 || rightWords.length === 0) return 0;
  if (leftWords.join("") === rightWords.join("")) return 1;
  if (isTitleWithoutSubtitle(leftWords, right) || isTitleWithoutSubtitle(rightWords, left)) return 1;
  return compareWords(leftWords, rightWords);
}
