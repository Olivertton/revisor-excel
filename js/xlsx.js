// Lee y modifica .xlsx/.xlsm tocando sólo la hoja elegida: el resto del archivo (gráficos, fórmulas,
// formatos, tablas dinámicas, macros) se copia byte a byte dentro del ZIP.
/* global JSZip */
const hijos = (n, nombre) => [...n.childNodes].filter((x) => x.nodeType === 1 && x.localName === nombre);
const hijo = (n, nombre) => hijos(n, nombre)[0];
const todos = (n, nombre) => [...n.getElementsByTagNameNS('*', nombre)];
const xml = (t) => {
  const d = new DOMParser().parseFromString(t, 'application/xml');
  if (d.getElementsByTagName('parsererror').length) throw new Error('El archivo contiene datos dañados.');
  return d;
};
export const letraCol = (n) => { let s = ''; while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = (n - 1 - r) / 26; } return s; };
const numCol = (s) => [...s].reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0);
const attr = (n, local) => [...n.attributes].find((a) => a.localName === local)?.value;
// _x000D_ y similares son caracteres de control escapados por Excel
const desescapar = (s) => s.replace(/_x([0-9A-Fa-f]{4})_/g, (m, h) => { const c = parseInt(h, 16); return c === 13 ? '' : String.fromCharCode(c); });
const conCabecera = (d) => { const s = new XMLSerializer().serializeToString(d); return s.startsWith('<?xml') ? s : '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' + s; };
const textoRico = (n) => {
  const t = hijo(n, 't'); if (t) return desescapar(t.textContent);
  return hijos(n, 'r').map((r) => desescapar(hijo(r, 't')?.textContent ?? '')).join('');
};

export class Libro {
  static async abrir(archivo) {
    const buf = await archivo.arrayBuffer(); const b = new Uint8Array(buf.slice(0, 8));
    if (b[0] === 0xd0 && b[1] === 0xcf) {
      throw new Error(/\.xls$/i.test(archivo.name)
        ? 'Es un Excel antiguo (.xls). Ábrelo en Excel, guárdalo como .xlsx y vuelve a cargarlo.'
        : 'El archivo tiene contraseña o cifrado. Quítale la protección en Excel y vuelve a cargarlo.');
    }
    if (b[0] !== 0x50 || b[1] !== 0x4b) throw new Error('No parece un archivo de Excel. Usa un .xlsx o .xlsm.');
    let zip;
    try { zip = await JSZip.loadAsync(buf); } catch { throw new Error('No se pudo abrir: el archivo está dañado o incompleto.'); }
    if (!zip.file('xl/workbook.xml')) throw new Error('No parece un libro de Excel (.xlsx o .xlsm).');
    const l = new Libro(); l.nombre = archivo.name; l.buf = buf; l.zip = zip; l.cache = new Map();
    const wb = xml(await zip.file('xl/workbook.xml').async('string'));
    const rels = xml(await zip.file('xl/_rels/workbook.xml.rels').async('string'));
    const destino = {};
    for (const r of todos(rels, 'Relationship')) if (/\/worksheet$/.test(r.getAttribute('Type'))) { const t = r.getAttribute('Target'); destino[r.getAttribute('Id')] = t[0] === '/' ? t.slice(1) : 'xl/' + t.replace(/^\.\//, ''); }
    const ss = zip.file('xl/sharedStrings.xml');
    l.cadenas = ss ? hijos(xml(await ss.async('string')).documentElement, 'si').map(textoRico) : [];
    l.hojas = todos(wb, 'sheet').map((s) => ({ nombre: s.getAttribute('name'), ruta: destino[attr(s, 'id')], oculta: (s.getAttribute('state') ?? 'visible') !== 'visible' })).filter((s) => s.ruta && zip.file(s.ruta));
    if (!l.hojas.length) throw new Error('El libro no tiene hojas con datos.');
    return l;
  }

  /** {filas: Map(numFila → Map(numCol → texto)), maxCol, maxFila, vacia} — sólo celdas de texto (y números para reconocer encabezados) */
  async leer(i) {
    if (this.cache.has(i)) return this.cache.get(i);
    const doc = xml(await this.zip.file(this.hojas[i].ruta).async('string'));
    const filas = new Map(); let maxCol = 0; let maxFila = 0; let nf = 0;
    for (const row of hijos(hijo(doc.documentElement, 'sheetData'), 'row')) {
      nf = Number(row.getAttribute('r')) || nf + 1; let nc = 0; const m = new Map();
      for (const c of hijos(row, 'c')) {
        const ref = c.getAttribute('r'); nc = ref ? numCol(ref.replace(/\d+$/, '')) : nc + 1; maxCol = Math.max(maxCol, nc);
        const tipo = c.getAttribute('t'); const v = hijo(c, 'v')?.textContent; let t = null;
        if (tipo === 's') t = this.cadenas[Number(v)]; else if (tipo === 'inlineStr') t = hijo(c, 'is') && textoRico(hijo(c, 'is')); else if (tipo === 'str') t = v;
        if (t != null && t !== '') m.set(nc, { t, texto: true }); else if (v != null && tipo !== 'e') m.set(nc, { t: v, texto: false });
      }
      if (m.size) { filas.set(nf, m); maxFila = nf; }
    }
    const r = { filas, maxCol, maxFila }; this.cache.set(i, r); return r;
  }

  /** Fila de encabezados más probable: la primera con más celdas de texto entre las 30 primeras con datos. */
  static filaEncabezado(hoja) {
    let mejor = 1; let max = 0; let n = 0;
    for (const [f, m] of hoja.filas) { if (++n > 30) break; const c = [...m.values()].filter((x) => x.texto && x.t.length < 60).length; const p = c * (c === m.size ? 1.15 : 1); if (p > max + 0.01) { max = p; mejor = f; } }
    return mejor;
  }

  static columnas(hoja, enc) {
    const out = new Map();
    for (const [f, m] of hoja.filas) if (f > enc) for (const [c, x] of m) if (x.texto && /\p{L}/u.test(x.t)) {
      const o = out.get(c) ?? { col: c, n: 0, largo: 0, muestra: [] }; o.n++; o.largo += x.t.length; if (o.muestra.length < 4) o.muestra.push({ fila: f, t: x.t }); out.set(c, o);
    }
    return [...out.values()].sort((a, b) => a.col - b.col).map((o) => ({ ...o, letra: letraCol(o.col), titulo: hoja.filas.get(enc)?.get(o.col)?.t.trim() || '', media: o.largo / o.n }));
  }

  /** resultados: Map(numFila → {corregido, errores}). Devuelve un Blob con el libro completo. */
  async exportar(i, enc, col, resultados) {
    const zip = await JSZip.loadAsync(this.buf); const ruta = this.hojas[i].ruta;
    const doc = xml(await zip.file(ruta).async('string')); const raiz = doc.documentElement; const ns = raiz.namespaceURI; const pre = raiz.prefix ? raiz.prefix + ':' : '';
    const el = (n) => doc.createElementNS(ns, pre + n);
    const datos = hijo(raiz, 'sheetData'); const hoja = await this.leer(i); const c1 = hoja.maxCol + 1; const c2 = c1 + 1;
    if (c2 > 16384) throw new Error('La hoja no tiene columnas libres al final.');
    const usados = new Set([...(hoja.filas.get(enc)?.values() ?? [])].map((x) => x.t.trim()));
    const titulo = (t) => { let s = t; let n = 2; while (usados.has(s)) s = `${t} (${n++})`; return s; };
    const celda = (row, f, c, t, estilo) => {
      const x = el('c'); x.setAttribute('r', letraCol(c) + f); if (estilo) x.setAttribute('s', estilo); 
      if (t) {
        x.setAttribute('t', 'inlineStr'); const is = el('is'); const te = el('t'); te.setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:space', 'preserve');
        te.textContent = t.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').slice(0, 32767); is.appendChild(te); x.appendChild(is);
      }
      const ext = hijo(row, 'extLst'); row.insertBefore(x, ext ?? null);
    };
    let nf = 0; let hayEnc = false; let ultima = 0; let siguiente = null;
    for (const row of hijos(datos, 'row')) {
      nf = Number(row.getAttribute('r')) || nf + 1; ultima = nf; if (nf > enc && !siguiente) siguiente = row;
      const r = resultados.get(nf); if (nf !== enc && !r) continue;
      let nc = 0; let s = null;
      for (const c of hijos(row, 'c')) { const ref = c.getAttribute('r'); nc = ref ? numCol(ref.replace(/\d+$/, '')) : nc + 1; if (nc === col) s = c.getAttribute('s'); }
      row.removeAttribute('spans');
      if (nf === enc) { hayEnc = true; celda(row, nf, c1, titulo('Corregido'), s); celda(row, nf, c2, titulo('Errores'), s); } else { celda(row, nf, c1, r.corregido, s); celda(row, nf, c2, r.errores, s); }
    }
    if (!hayEnc && enc > 0) { const row = el('row'); row.setAttribute('r', enc); datos.insertBefore(row, siguiente); celda(row, enc, c1, 'Corregido'); celda(row, enc, c2, 'Errores'); }
    const dim = hijo(raiz, 'dimension'); if (dim) { const a = dim.getAttribute('ref').split(':')[0]; dim.setAttribute('ref', `${a}:${letraCol(c2)}${Math.max(ultima, enc)}`); }
    // el filtro de la hoja pasa a cubrir también las dos columnas nuevas
    const af = hijo(raiz, 'autoFilter'); const ma = af && /^([A-Z]+)(\d+):([A-Z]+)(\d+)$/.exec(af.getAttribute('ref'));
    if (ma && Number(ma[2]) === enc && numCol(ma[3]) === c1 - 1) {
      af.setAttribute('ref', `${ma[1]}${ma[2]}:${letraCol(c2)}${ma[4]}`);
      const wb = await zip.file('xl/workbook.xml').async('string'); const d = xml(wb); const pos = todos(d, 'sheet').findIndex((s) => s.getAttribute('name') === this.hojas[i].nombre);
      const nom = todos(d, 'definedName').find((x) => x.getAttribute('name') === '_xlnm._FilterDatabase' && Number(x.getAttribute('localSheetId')) === pos);
      if (nom) { nom.textContent = nom.textContent.replace(/\$[A-Z]+(\$\d+)$/, `$${letraCol(c2)}$1`); zip.file('xl/workbook.xml', conCabecera(d)); }
    }
    // ancho de las columnas nuevas
    let cols = hijo(raiz, 'cols'); const lista = cols ? hijos(cols, 'col') : [];
    let ancho = 40; for (const c of lista) if (Number(c.getAttribute('min')) <= col && Number(c.getAttribute('max')) >= col) ancho = Math.max(30, Number(c.getAttribute('width')) || 0);
    for (const c of lista) { // un tramo que llega hasta el final de la hoja se recorta para dejar sitio
      const a = Number(c.getAttribute('min')); const b = Number(c.getAttribute('max'));
      if (b >= c1) { if (a >= c1) { if (b <= c2) c.remove(); else c.setAttribute('min', Math.max(a, c2 + 1)); } else { if (b > c2) { const d = c.cloneNode(false); d.setAttribute('min', c2 + 1); c.after(d); } c.setAttribute('max', c1 - 1); } }
    }
    if (!cols) { cols = el('cols'); raiz.insertBefore(cols, datos); }
    const nueva = el('col'); nueva.setAttribute('min', c1); nueva.setAttribute('max', c2); nueva.setAttribute('width', ancho); nueva.setAttribute('customWidth', '1');
    cols.insertBefore(nueva, hijos(cols, 'col').find((c) => Number(c.getAttribute('min')) > c2) ?? null);
    zip.file(ruta, conCabecera(doc));
    const macro = /\.xlsm$/i.test(this.nombre);
    return zip.generateAsync({ type: 'blob', compression: 'DEFLATE', mimeType: macro ? 'application/vnd.ms-excel.sheet.macroEnabled.12' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }
}
