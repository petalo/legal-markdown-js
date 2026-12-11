/** The blanks before a text, the text and the blanks after it. */
export function splitBlanks(text: string): [string, string, string] {
  const content = text.trim();
  const start = text.length - text.trimStart().length;
  return content
    ? [text.slice(0, start), content, text.slice(start + content.length)]
    : [text, '', ''];
}
