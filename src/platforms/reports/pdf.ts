/** A page as plain lines: what the paper on screen shows, and what goes in the PDF. */
export interface SheetRow { name: string; more?: string; value?: string; strong?: boolean; head?: boolean }
export interface SheetPart { name: string; rows: SheetRow[] }
export interface Sheet { head: string[]; columns: SheetPart[][] }

const WIDE = 612, HIGH = 792, EDGE = 40, GAP = 28, SIZE = 9, STEP = 13;
const pen = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
const widthOf = (text: string, bold = false, size = SIZE) => { if (!pen) return text.length * size * 0.5; pen.font = `${bold ? 'bold ' : ''}100px Helvetica, Arial`; return (pen.measureText(text).width * size) / 100; };
/** Letters outside plain ASCII, as a PDF's own fonts number them. */
const CODES: Record<string, string> = { '−': '\\226', '–': '\\226', '—': '\\227', '‘': '\\221', '’': '\\222', '“': '\\223', '”': '\\224', '×': '\\327', 'é': '\\351' };
const quote = (text: string) => [...text].map((c) => ('()\\'.includes(c) ? `\\${c}` : c < '\x7f' ? c : CODES[c] ?? '?')).join('');
function wrap(text: string, room: number, bold = false): string[] {
  const lines: string[] = [];
  for (const word of text.split(/\s+/)) {
    const last = lines[lines.length - 1];
    if (last !== undefined && widthOf(`${last} ${word}`, bold) <= room) lines[lines.length - 1] = `${last} ${word}`; else lines.push(word);
  }
  return lines;
}

/** The sheet on Letter paper, in two columns. A column that runs long goes on to the next page. */
export function pdfOf(sheet: Sheet): string {
  const pages: string[][] = [[]];
  const text = (page: number, x: number, y: number, t: string, bold = false, size = SIZE) => { while (pages.length <= page) pages.push([]); pages[page].push(`BT /${bold ? 'B' : 'R'} ${size} Tf ${x.toFixed(2)} ${y.toFixed(2)} Td (${quote(t)}) Tj ET`); };
  const right = (page: number, x: number, y: number, t: string, bold = false, size = SIZE) => text(page, x - widthOf(t, bold, size), y, t, bold, size);
  text(0, EDGE, HIGH - EDGE - 10, sheet.head[0], true, 12);
  text(0, (WIDE - widthOf(sheet.head[1], true, 11)) / 2, HIGH - EDGE - 10, sheet.head[1], true, 11);
  right(0, WIDE - EDGE, HIGH - EDGE - 10, sheet.head[2], true, 10);
  const wide = (WIDE - EDGE * 2 - GAP) / 2;
  sheet.columns.forEach((parts, i) => {
    const x = EDGE + i * (wide + GAP);
    let page = 0, y = HIGH - EDGE - 38;
    const down = (by: number) => { y -= by; if (y < EDGE) { page += 1; y = HIGH - EDGE - 12; } };
    parts.forEach((part, n) => {
      if (n) down(8);
      text(page, x, y, part.name.toUpperCase(), true);
      down(STEP + 2);
      part.rows.forEach((row) => {
        const bold = !!(row.strong || row.head), end = x + wide;
        wrap(row.name, row.value === undefined ? wide : wide - (row.more ? 116 : 66), bold).forEach((line, k) => {
          text(page, x, y, line, bold);
          if (!k && row.more) right(page, end - 66, y, row.more, bold);
          if (!k && row.value !== undefined) right(page, end, y, row.value, bold);
          down(STEP);
        });
      });
    });
  });
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${5 + i * 2} 0 R`).join(' ')}] >>`,
    ...['Helvetica', 'Helvetica-Bold'].map((f) => `<< /Type /Font /Subtype /Type1 /BaseFont /${f} /Encoding /WinAnsiEncoding >>`)];
  pages.forEach((lines, i) => {
    const body = lines.join('\n');
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${WIDE} ${HIGH}] /Resources << /Font << /R 3 0 R /B 4 0 R >> >> /Contents ${6 + i * 2} 0 R >>`, `<< /Length ${body.length} >>\nstream\n${body}\nendstream`);
  });
  let file = '%PDF-1.4\n';
  const starts = objects.map((o, i) => { const at = file.length; file += `${i + 1} 0 obj\n${o}\nendobj\n`; return at; });
  const table = file.length;
  return `${file}xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${starts.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${table}\n%%EOF\n`;
}
export function savePdf(name: string, sheet: Sheet) {
  const url = URL.createObjectURL(new Blob([pdfOf(sheet)], { type: 'application/pdf' })), link = document.createElement('a');
  link.href = url;
  link.download = `${name.replace(/,/g, '')}.pdf`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
