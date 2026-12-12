/** Minimal RFC 4180 CSV parser: quoted fields, escaped quotes, embedded newlines. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let i = 0;
  let quoted = false;
  if (text.charCodeAt(0) === 0xfeff) i = 1;
  for (; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
      continue;
    }
    if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  if (field !== '' || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

export type Row = Record<string, string>;

export function csvToObjects(text: string): { header: string[]; rows: Row[] } {
  const [header = [], ...body] = parseCsv(text);
  const rows = body
    .filter((r) => r.length > 1 || r[0] !== '')
    .map((r) => {
      const o: Row = {};
      for (let k = 0; k < header.length; k++) o[header[k]] = r[k] ?? '';
      return o;
    });
  return { header, rows };
}
