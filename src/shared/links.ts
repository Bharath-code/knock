// Shared with the inbox, so the owner sees what the sender will actually read.
const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();
// ponytail: regex, so a bare "Node.js" is also masked; the booking link is the only link channel in a Yes
const LINK =
  /(?<![\p{L}\p{N}_-])[a-z][a-z0-9+.-]*:\/\/\S+|(?<![\p{L}\p{N}_-])(?:mailto|javascript|data|tel):\S+|(?<![\p{L}\p{N}_-])www\.\S+|(?<!\d)\d{1,3}(?:\.\d{1,3}){3}(?::\d+)?(?:\/\S*)?|(?<![\p{L}\p{N}_-])[\p{L}\p{N}_-]+(?:\.[\p{L}\p{N}_-]+)*\.\p{L}{2,}(?:\/\S*)?/giu;
// NFKC folds fullwidth dots and letters; the ideographic stops are not folded, so map them too.
export const stripLinks = (s: string) => oneLine(s.normalize("NFKC").replace(/[。｡]/g, ".").replace(LINK, "[link removed]"));
