// Links back to where a word was found.
import { wordPattern } from "./practice.js";

const NEARBY_WORDS = 3;
const encode = (text) => encodeURIComponent(text).replace(/-/g, "%2D");

export const siteName = (url) => new URL(url).hostname.replace(/^www\./, "");

/**
 * The page address plus a text fragment, which makes the browser scroll to the
 * word and highlight it. The words on either side pick out the right one when
 * it appears several times. If the page has changed, it just opens at the top.
 */
export function linkToWord({ url, word, seenAs = word, context }) {
  const match = wordPattern(seenAs).exec(context ?? "");
  let target = encode(seenAs);
  if (match) {
    const nearby = (text) =>
      text
        .replace(/^…\S*|\S*…$/g, "")
        .trim()
        .split(/\s+/)
        .filter(Boolean);
    const before = nearby(context.slice(0, match.index))
      .slice(-NEARBY_WORDS)
      .join(" ");
    const after = nearby(context.slice(match.index + match[0].length))
      .slice(0, NEARBY_WORDS)
      .join(" ");
    target = `${before && `${encode(before)}-,`}${encode(match[0])}${after && `,-${encode(after)}`}`;
  }
  return `${url}${url.includes("#") ? "" : "#"}:~:text=${target}`;
}
