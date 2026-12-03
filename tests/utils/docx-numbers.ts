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
  indent: number;
}

const attr = (xml: string, tag: string, name = 'w:val') =>
  new RegExp(`<${tag}(?: [^>]*?)? ${name}="([^"]*)"`).exec(xml)?.[1];

export function roman(value: number): string {
  const digits: [number, string][] = [
    [1000, 'm'],
    [900, 'cm'],
    [500, 'd'],
    [400, 'cd'],
    [100, 'c'],
    [90, 'xc'],
    [50, 'l'],
    [40, 'xl'],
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
  // Word goes on with aa, bb, cc
  const letter = String.fromCharCode(97 + ((value - 1) % 26)).repeat(Math.ceil(value / 26));
  if (format === 'lowerLetter') return letter;
  if (format === 'upperLetter') return letter.toUpperCase();
  if (format === 'lowerRoman') return roman(value);
  if (format === 'upperRoman') return roman(value).toUpperCase();
  return String(value);
}

/**
 * Reads the markers of the paragraphs of a document, in order. Some readers (Quick Look)
 * ignore the overrides, so the numbers may not depend on them.
 */
export function markerReader(numbering: string) {
  const abstracts = new Map<string, Map<number, Level>>();
  for (const [xml] of numbering.matchAll(/<w:abstractNum .*?<\/w:abstractNum>/gs)) {
    const levels = new Map<number, Level>();
    for (const [level] of xml.matchAll(/<w:lvl .*?<\/w:lvl>/gs)) {
      levels.set(Number(attr(level, 'w:lvl', 'w:ilvl')), {
        start: Number(attr(level, 'w:start') ?? 0),
        format: attr(level, 'w:numFmt') ?? '',
        text: attr(level, 'w:lvlText') ?? '',
        indent: Number(attr(level, 'w:ind', 'w:left') ?? 0),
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

  const reader = (honorOverrides: boolean) => {
    const counters = new Map<string, (number | undefined)[]>();
    const used = new Set<string>();
    return (id: string, level: number): string => {
      const num = nums.get(id)!;
      const definition = abstracts.get(num.abstract)!.get(level)!;
      if (definition.format === 'bullet') return definition.text;
      const counter = counters.get(num.abstract) ?? [];
      counters.set(num.abstract, counter);
      const first = !used.has(`${id}/${level}`);
      used.add(`${id}/${level}`);
      const override = first && honorOverrides ? num.overrides.get(level) : undefined;
      const last = counter[level];
      counter[level] = override ?? (last === undefined ? definition.start : last + 1);
      counter.length = level + 1;
      return definition.text.replace(/%\d/, printed(counter[level], definition.format));
    };
  };
  const [word, others] = [reader(true), reader(false)];
  const read = (id: string | undefined, level: number): string | undefined => {
    if (id === undefined) return undefined;
    const marker = word(id, level);
    if (marker !== others(id, level)) throw new Error('The numbers depend on startOverride');
    return marker;
  };
  const indent = (id: string, level: number) =>
    abstracts.get(nums.get(id)!.abstract)!.get(level)!.indent;
  return Object.assign(read, { indent });
}

/** The text of each paragraph of the body, with its marker. */
export async function docxLines(docx: Buffer | Uint8Array): Promise<string[]> {
  const zip = await JSZip.loadAsync(docx);
  const read = (name: string) => zip.file(`word/${name}.xml`)!.async('string');
  const marker = markerReader(await read('numbering'));
  return [...(await read('document')).matchAll(/<w:p>.*?<\/w:p>/gs)].map(([p]) => {
    const text = [...p.matchAll(/<w:t(?: [^>]*)?>([^<]*)</g)].map(m => m[1]).join('');
    const before = marker(attr(p, 'w:numId'), Number(attr(p, 'w:ilvl')));
    return before === undefined ? text.trim() : `${before} ${text.trim()}`;
  });
}
