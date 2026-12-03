/**
 * The marker that Word writes before each paragraph of a DOCX, worked out from
 * document.xml and numbering.xml: the levels of one abstract numbering count together, a
 * level starts again after one above it, and the first use of a `num` at a level that it
 * overrides starts at the override.
 */
import JSZip from 'jszip';

interface Level {
  start: number;
  format: string;
  text: string;
}

const attr = (xml: string, tag: string, name = 'w:val') =>
  new RegExp(`<${tag}(?: [^>]*?)? ${name}="([^"]*)"`).exec(xml)?.[1];

function roman(value: number): string {
  const digits: [number, string][] = [
    [10, 'x'],
    [9, 'ix'],
    [5, 'v'],
    [4, 'iv'],
    [1, 'i'],
  ];
  let rest = value;
  let out = '';
  for (const [size, text] of digits) for (; rest >= size; rest -= size) out += text;
  return out;
}

function printed(value: number, format: string): string {
  const letter = String.fromCharCode(96 + (((value - 1) % 26) + 1));
  if (format === 'lowerLetter') return letter;
  if (format === 'upperLetter') return letter.toUpperCase();
  if (format === 'lowerRoman') return roman(value);
  if (format === 'upperRoman') return roman(value).toUpperCase();
  return String(value);
}

/** The text of each paragraph of the body, with its marker. */
export async function docxLines(docx: Buffer | Uint8Array): Promise<string[]> {
  const zip = await JSZip.loadAsync(docx);
  const read = (name: string) => zip.file(`word/${name}.xml`)!.async('string');
  const [document, numbering] = [await read('document'), await read('numbering')];

  const abstracts = new Map<string, Map<number, Level>>();
  for (const [xml] of numbering.matchAll(/<w:abstractNum .*?<\/w:abstractNum>/gs)) {
    const levels = new Map<number, Level>();
    for (const [level] of xml.matchAll(/<w:lvl .*?<\/w:lvl>/gs)) {
      levels.set(Number(attr(level, 'w:lvl', 'w:ilvl')), {
        start: Number(attr(level, 'w:start') ?? 0),
        format: attr(level, 'w:numFmt') ?? '',
        text: attr(level, 'w:lvlText') ?? '',
      });
    }
    abstracts.set(attr(xml, 'w:abstractNum', 'w:abstractNumId')!, levels);
  }
  const nums = new Map<string, { abstract: string; overrides: Map<number, number> }>();
  for (const [xml] of numbering.matchAll(/<w:num .*?<\/w:num>/gs)) {
    const overrides = new Map<number, number>();
    for (const [o] of xml.matchAll(/<w:lvlOverride .*?<\/w:lvlOverride>/gs)) {
      overrides.set(Number(attr(o, 'w:lvlOverride', 'w:ilvl')), Number(attr(o, 'w:startOverride')));
    }
    nums.set(attr(xml, 'w:num', 'w:numId')!, {
      abstract: attr(xml, 'w:abstractNumId')!,
      overrides,
    });
  }

  const lines = (honorOverrides: boolean) => {
    const counters = new Map<string, (number | undefined)[]>();
    const used = new Set<string>();
    return [...document.matchAll(/<w:p>.*?<\/w:p>/gs)].map(([p]) => {
      const text = [...p.matchAll(/<w:t(?: [^>]*)?>([^<]*)</g)].map(m => m[1]).join('');
      const id = attr(p, 'w:numId');
      if (id === undefined) return text.trim();
      const level = Number(attr(p, 'w:ilvl'));
      const num = nums.get(id)!;
      const definition = abstracts.get(num.abstract)!.get(level)!;
      if (definition.format === 'bullet') return `${definition.text} ${text.trim()}`;
      const counter = counters.get(num.abstract) ?? [];
      counters.set(num.abstract, counter);
      const first = !used.has(`${id}/${level}`);
      used.add(`${id}/${level}`);
      const override = first && honorOverrides ? num.overrides.get(level) : undefined;
      const last = counter[level];
      counter[level] = override ?? (last === undefined ? definition.start : last + 1);
      counter.length = level + 1;
      const marker = definition.text.replace(/%\d/, printed(counter[level], definition.format));
      return `${marker} ${text.trim()}`;
    });
  };
  const word = lines(true);
  // Some readers (Quick Look) ignore the overrides: the numbers may not depend on them
  if (JSON.stringify(word) !== JSON.stringify(lines(false))) {
    throw new Error('The numbers depend on startOverride');
  }
  return word;
}
