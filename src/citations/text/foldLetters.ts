/** Letters Unicode does not decompose into a base letter and an accent. */
const UNDECOMPOSABLE_LETTERS: Record<string, string> = {
  ø: "o",
  ß: "ss",
  æ: "ae",
  œ: "oe",
  ł: "l",
  đ: "d",
  ð: "d",
  þ: "th",
  ı: "i",
  ȷ: "j",
  ŋ: "n",
};

const DIACRITICS = /[\u0300-\u036f]/g;

/** Lower case, with accents dropped, so `Kočiský` and `KOCISKY` read the same. Other scripts keep their marks. */
export function foldLetters(text: string): string {
  return text
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[øßæœłđðþıȷŋ]/g, (letter) => UNDECOMPOSABLE_LETTERS[letter] ?? letter)
    .normalize("NFKD")
    .replace(DIACRITICS, "")
    .normalize("NFC");
}
