const MAX_CHARS = 1200;
const OVERLAP_CHARS = 150;

/**
 * Splits a document into chunks for embedding. Breaks at a paragraph, sentence
 * or word boundary where possible; neighbours overlap so that a rule split
 * across two chunks stays findable.
 */
export function splitIntoKnowledgeChunks(content: string): string[] {
  const text = content
    .replace(/\r\n?/g, "\n")
    .replace(/[^\S\n]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  const chunks: string[] = [];
  let start = 0;
  while (start < text.length) {
    let end = Math.min(start + MAX_CHARS, text.length);
    if (end < text.length) {
      const window = text.slice(start, end);
      const boundary = ["\n\n", "\n", ". ", " "]
        .map((separator) => window.lastIndexOf(separator) + separator.length)
        .find((position) => position > MAX_CHARS / 2);
      if (boundary != null) end = start + boundary;
    }
    const chunk = text.slice(start, end).trim();
    if (chunk !== "") chunks.push(chunk);
    if (end === text.length) break;
    start = end - OVERLAP_CHARS;
  }
  return chunks;
}
