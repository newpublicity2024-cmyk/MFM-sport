// src/lib/seo/ogText.ts
//
// Arabic text for share images rendered by `next/og` (Satori).
//
// Satori shapes Arabic (joined letters) once it has a font whose tables it can
// read, but it has no bidirectional layout: words are placed left to right.
// So a title is broken into lines here, and each line's words are reversed,
// which puts the first word at the right edge where an Arabic reader starts.
// Numbers and Latin words keep their own order inside each word.

/**
 * At most `max` characters, counted by code point, with no lone surrogate.
 *
 * `String.slice` counts UTF-16 units, so cutting a title that holds an emoji
 * could keep half of it; Satori then fails with "Cannot read properties of
 * undefined (reading 'codePointAt')" (seen once on 23 December 2026).
 */
export function clip(text: string, max: number): string {
  return Array.from(text.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, ""))
    .slice(0, max)
    .join("");
}

/** Break `text` into lines of at most `maxChars` (a word longer than that gets its own line). */
export function wrapWords(text: string, maxChars: number): string[][] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[][] = [];
  let current: string[] = [];
  for (const word of words) {
    const candidate = [...current, word].join(" ");
    if (current.length > 0 && candidate.length > maxChars) {
      lines.push(current);
      current = [word];
    } else {
      current.push(word);
    }
  }
  if (current.length > 0) lines.push(current);
  return lines;
}

/** True when the text holds any Arabic letter. */
export function hasArabic(text: string): boolean {
  return /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/.test(text);
}

/**
 * Lines ready for Satori: Arabic lines with their word order reversed, other
 * lines as they are. At most `maxLines`; the last kept line ends in "…" when
 * the title was longer.
 */
export function ogLines(text: string, maxChars: number, maxLines: number): string[] {
  const lines = wrapWords(text, maxChars);
  const kept = lines.slice(0, maxLines);
  if (lines.length > maxLines && kept.length > 0) {
    const last = kept[kept.length - 1];
    kept[kept.length - 1] = [...last.slice(0, -1), `${last[last.length - 1]}…`];
  }
  return kept.map(rtlLine);
}

/**
 * One line in visual (left-to-right) order. Arabic words are reversed, but a
 * run of non-Arabic words ("Real Madrid", "3-1") keeps its own order.
 */
function rtlLine(words: string[]): string {
  if (!hasArabic(words.join(" "))) return words.join(" ");
  const runs: string[][] = [];
  for (const word of words) {
    const last = runs[runs.length - 1];
    if (!hasArabic(word) && last && !hasArabic(last[0])) last.push(word);
    else runs.push([word]);
  }
  return runs.reverse().map((run) => run.join(" ")).join(" ");
}
