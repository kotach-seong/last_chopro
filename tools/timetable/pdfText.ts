/**
 * [Adapter] pdfjs가 주는 글자 조각(TextItem)을 이 변환기가 쓰는 "줄 → 단어" 구조로 바꿉니다.
 *
 * 수강편람 PDF는 글자가 한 글자씩 따로 놓여 있어서, 그대로는 칸 구분이 안 됩니다.
 * 좌표(y)가 같은 글자를 한 줄로, 간격이 가까운 글자를 한 단어로 묶습니다.
 * 나머지 변환 코드는 pdfjs를 모르고 TextLine만 다룹니다.
 */
import fs from 'node:fs';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

export interface Word {
  x: number;
  text: string;
}

export interface TextLine {
  page: number;
  /** PDF 좌표: 위로 갈수록 큼 */
  y: number;
  words: Word[];
}

export interface TextPage {
  page: number;
  lines: TextLine[];
}

/** 같은 줄로 볼 y 차이 */
const SAME_LINE = 1.5;
/** 같은 단어로 볼 글자 사이 간격 */
const SAME_WORD_GAP = 1.5;

interface Glyph {
  x: number;
  y: number;
  width: number;
  text: string;
}

/** 글자 조각들을 줄·단어로 묶습니다. (pdfjs와 무관한 순수 함수라 테스트 가능) */
export function groupGlyphs(page: number, glyphs: readonly Glyph[]): TextLine[] {
  const sorted = [...glyphs].sort((a, b) => b.y - a.y || a.x - b.x);
  const rows: { y: number; glyphs: Glyph[] }[] = [];
  for (const glyph of sorted) {
    let row = rows.find((r) => Math.abs(r.y - glyph.y) <= SAME_LINE);
    if (!row) {
      row = { y: glyph.y, glyphs: [] };
      rows.push(row);
    }
    row.glyphs.push(glyph);
  }

  return rows.map((row) => {
    const words: (Word & { end: number })[] = [];
    for (const glyph of row.glyphs.sort((a, b) => a.x - b.x)) {
      const last = words[words.length - 1];
      if (last && glyph.x - last.end < SAME_WORD_GAP) {
        last.text += glyph.text;
        last.end = glyph.x + glyph.width;
      } else {
        words.push({ x: glyph.x, text: glyph.text, end: glyph.x + glyph.width });
      }
    }
    return { page, y: row.y, words: words.map(({ x, text }) => ({ x, text })) };
  });
}

export async function readPdfPages(file: string): Promise<TextPage[]> {
  const task = getDocument({ data: new Uint8Array(fs.readFileSync(file)), useSystemFonts: true });
  const doc = await task.promise;
  const pages: TextPage[] = [];
  for (let page = 1; page <= doc.numPages; page++) {
    const content = await (await doc.getPage(page)).getTextContent();
    const glyphs: Glyph[] = [];
    for (const item of content.items) {
      if (!('str' in item) || !item.str.trim()) continue;
      glyphs.push({ x: item.transform[4], y: item.transform[5], width: item.width, text: item.str.trim() });
    }
    pages.push({ page, lines: groupGlyphs(page, glyphs) });
  }
  await task.destroy();
  return pages;
}

/** 줄에서 x가 [from, to) 범위인 단어만 공백으로 이어 붙입니다. */
export function textIn(line: TextLine, from: number, to: number): string {
  return line.words
    .filter((w) => w.x >= from && w.x < to)
    .map((w) => w.text)
    .join(' ');
}
