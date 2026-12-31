// Motor de revisión ortográfica. No depende del navegador: se usa igual en el worker y en las pruebas.
const TILDE = { a: 'á', e: 'é', i: 'í', o: 'ó', u: 'ú' };
const sinTilde = (w) => w.replace(/[áéíóú]/g, (c) => 'aeiou'['áéíóú'.indexOf(c)]);
const LETRAS = 'abcdefghijlmnñopqrstuvxyz';
const conj = (s) => new Set(s.trim().split(/\s+/));

const DET = conj('el la los las un una unos unas al del este esta estos estas ese esa esos esas aquel aquella su sus mi mis tu tus nuestro nuestra nuestros nuestras cada otro otra otros otras cualquier algún alguna algunos algunas ningún ninguna varios varias muchos muchas pocos pocas dos tres cuatro cinco seis siete ocho nueve diez primer primera tercer tercera mismo misma ambos ambas');
const PREP = conj('de en con por para sin sobre entre hacia hasta desde bajo tras según durante mediante a');
const PRON = conj('me te le les nos lo la los las');
const DET_NUM = conj('un una unos unas dos tres cuatro cinco seis siete ocho nueve diez muchos muchas varios varias algunos algunas pocos pocas demasiados demasiadas bastantes tantos tantas más diferentes');
const UNIDADES = conj('min mins hr hrs seg segs kg kgs gr grs mg mcg ml lt lts cm mm km pza pzas pz pzs cja cjas aprox núm num tel ext etc vs máx mín max prom ref cant obs lts rpm psi vol dept depto ing lic dr dra sr sra srta av col');
const NO_INFINITIVO = conj('lugar mujer taller ayer bar mar par hogar azúcar collar celular militar pilar solar polar singular particular similar familiar popular regular auxiliar escolar ejemplar titular circular placer poder ser deber');
const SUST_ADO = conj('mercado lado estado pedido partido sonido sentido grado resultado cuidado contenido empleado encargado abogado soldado diputado senador lavado llenado secado sellado etiquetado acabado cableado teclado tejado significado ruido líquido sólido vestido apellido marido fluido oído nado juzgado certificado comunicado listado apartado puñado modo');
const PARTICIPIO = /(?:[aií]d[oa]s?|hecho|puesto|dicho|visto|escrito|roto|abierto|vuelto|sido|cubierto|muerto|resuelto|impreso)$/;
const INTERROG = Object.assign(Object.create(null), { que: 'qué', como: 'cómo', cuando: 'cuándo', donde: 'dónde', quien: 'quién', quienes: 'quiénes', cual: 'cuál', cuales: 'cuáles', cuanto: 'cuánto', cuanta: 'cuánta', cuantos: 'cuántos', cuantas: 'cuántas' });
// Formas sin tilde que en la práctica siempre son un descuido.
const SIEMPRE_TILDE = Object.assign(Object.create(null), { mas: 'más', sera: 'será', seran: 'serán', ademas: 'además', jamas: 'jamás', ojala: 'ojalá', tenia: 'tenía', tenian: 'tenían', venia: 'venía', serian: 'serían' });
// Palabras cuyo par sin tilde es normal y frecuente: no se señalan por sí solas.
const NO_PAR = conj('aun esta estas este esa ese solo si se el tu mi de te que como cuando donde quien cual cuanto porque marques colon ingles sabias varia lastima bebe bebes celebre celebres comisaria lucia cesar uso caso paso peso cargo cuento');
const PEGADAS = Object.assign(Object.create(null), { ase: 'hace', asen: 'hacen', asia: 'hacia', asiendo: 'haciendo', porfavor: 'por favor', aveces: 'a veces', osea: 'o sea', almenos: 'al menos', enserio: 'en serio', derrepente: 'de repente', apesar: 'a pesar', atravez: 'a través', atraves: 'a través', talvez: 'tal vez', alomejor: 'a lo mejor', asique: 'así que', amedida: 'a medida', encambio: 'en cambio', envez: 'en vez', sinembargo: 'sin embargo', nose: 'no sé', nisiquiera: 'ni siquiera', deacuerdo: 'de acuerdo' });
const REPETIBLES = conj('muy no sí ja je bla casi poco');
const DIAS_MESES = conj('lunes martes miércoles jueves viernes sábado domingo enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre');

const mayus1 = (s) => s.replace(/\p{L}/u, (c) => c.toLocaleUpperCase('es'));

/** Copia la forma de mayúsculas del original a la corrección. */
export const ajustarCaja = (orig, nuevo) => (orig.length > 1 && orig === orig.toUpperCase() && orig !== orig.toLowerCase()
  ? nuevo.toUpperCase() : /^\p{Lu}/u.test(orig) ? mayus1(nuevo) : nuevo);

export const TIPOS = {
  ortografia: 'Ortografía', tilde: 'Acento', confusion: 'Confusión', contraccion: 'Contracción',
  repetida: 'Palabra repetida', falta: 'Falta una palabra', puntuacion: 'Puntuación', espacio: 'Espacios',
  mayuscula: 'Mayúscula', desconocida: 'Palabra desconocida',
};

export class Motor {
  /** @param speller instancia de nspell; frec texto "nivel:palabras"; vocab lista de palabras extra */
  constructor(speller, frec, vocab = [], propias = []) {
    this.sp = speller;
    this.frec = new Map();
    for (const linea of frec.split('\n')) {
      const i = linea.indexOf(':');
      if (i < 0) continue;
      const z = Number(linea.slice(0, i)) / 10;
      for (const w of linea.slice(i + 1).trim().split(' ')) this.frec.set(w, z);
    }
    this.vocab = new Set(vocab.map((w) => w.toLowerCase()));
    this.fijarPropias(propias);
  }

  fijarPropias(lista) {
    this.propias = new Set(lista.map((w) => w.trim().toLowerCase()).filter(Boolean));
    this.cache = new Map();
  }

  z(w) { return this.frec.get(w) ?? 1.5; }
  valida(w) { return this.propias.has(w) || this.vocab.has(w) || this.sp.correct(w); }
  /** Palabras bien formadas que el diccionario no lista: estáticamente, recompilar, subensamble. */
  derivada(w) {
    if (w.length < 8) return false;
    if (w.endsWith('mente') && this.valida(w.slice(0, -5))) return true;
    const m = /^(?:re|des|pre|sub|inter|auto|multi|anti|micro|super|pos|post|semi|contra)(.{5,})$/.exec(w);
    return !!m && (this.valida(m[1]) && this.frec.has(m[1])) && !/^[rs]/.test(m[1]);
  }

  // --- Sugerencias ---------------------------------------------------------
  variantesTilde(w) {
    const base = sinTilde(w); const out = new Set([base]);
    for (let i = 0; i < base.length; i++) {
      const c = base[i];
      if (TILDE[c]) out.add(base.slice(0, i) + TILDE[c] + base.slice(i + 1));
      if (c === 'n') {
        const e = base.slice(0, i) + 'ñ' + base.slice(i + 1); out.add(e);
      }
      if (c === 'u' && base[i - 1] === 'g' && 'ei'.includes(base[i + 1] ?? '-')) out.add(base.slice(0, i) + 'ü' + base.slice(i + 1));
    }
    out.delete(w);
    return out;
  }

  fonetica(w) {
    const out = new Set(); const rep = (i, n, s) => out.add(w.slice(0, i) + s + w.slice(i + n));
    for (let i = 0; i < w.length; i++) {
      const c = w[i]; const s = w[i + 1] ?? ''; const ei = /[eiéí]/.test(s);
      if (c === 'b') rep(i, 1, 'v'); if (c === 'v') rep(i, 1, 'b');
      if (c === 's') { rep(i, 1, 'z'); if (ei) rep(i, 1, 'c'); rep(i, 1, 'x'); if (s === 'c') rep(i, 2, 'c'); }
      if (c === 'z') { rep(i, 1, 's'); if (ei) rep(i, 1, 'c'); }
      if (c === 'c') {
        if (ei) { rep(i, 1, 's'); rep(i, 1, 'z'); rep(i, 1, 'cc'); rep(i, 1, 'sc'); }
        if (s === 'c') rep(i, 2, 'c'); if (s === 'k') rep(i, 2, 'c');
      }
      if (c === 'x') { rep(i, 1, 's'); rep(i, 1, 'cc'); if (s !== 'c') rep(i, 1, 'xc'); }
      if (c === 'l' && s === 'l') rep(i, 2, 'y'); if (c === 'y') rep(i, 1, 'll');
      if (c === 'g' && ei) rep(i, 1, 'j'); if (c === 'j') rep(i, 1, 'g');
      if (c === 'h' && w[i - 1] !== 'c') rep(i, 1, '');
      if (/[aeiouáéíóú]/.test(c) && (i === 0 || /[aeiounlrsd]/.test(w[i - 1]))) rep(i, 0, 'h');
      if (c === 'k') { rep(i, 1, ei ? 'qu' : 'c'); }
      if (c === 'q' && s !== 'u') rep(i, 1, 'qu');
      if (c === 'n' && 'pbv'.includes(s || '-')) rep(i, 1, 'm'); if (c === 'm' && 'v'.includes(s || '-')) rep(i, 1, 'n');
      if (c === s) rep(i, 2, c); if (c === 'r' && s !== 'r' && i > 0) rep(i, 1, 'rr');
      if (c === 'w') rep(i, 1, 'gu');
    }
    out.delete(w); return out;
  }

  edicion(w) {
    const out = new Set();
    for (let i = 0; i <= w.length; i++) {
      const a = w.slice(0, i); const b = w.slice(i);
      if (b) out.add(a + b.slice(1));
      for (const l of LETRAS) { if (b) out.add(a + l + b.slice(1)); out.add(a + l + b); }
    }
    out.delete(w); return out;
  }

  /** Devuelve [{palabra, costo}] ordenadas; seguro=true si la primera destaca con claridad. */
  sugerir(w) {
    if (this.cache.has(w)) return this.cache.get(w);
    const c = new Map();
    const add = (p, costo) => {
      if (p === w || p.length < 1 || (p.length < 2 && !'aeouy'.includes(p))) return;
      let forma = null;
      if (this.valida(p)) forma = p; else { const t = mayus1(p); if (p.length > 3 && this.sp.correct(t)) { forma = t; costo += 0.4; } }
      if (forma && (!c.has(forma) || c.get(forma) > costo)) c.set(forma, costo);
    };
    if (PEGADAS[w]) c.set(PEGADAS[w], 0);
    const conTildes = (p, costo) => { add(p, costo); for (const v of this.variantesTilde(p)) add(v, costo + (/[ñü]/.test(v) && !/[ñü]/.test(p) ? 0.5 : 0.25)); };
    conTildes(w, 0);
    if (/ava(?:n|s|mos)?$/.test(w)) conTildes(w.replace(/ava(n|s|mos)?$/, (m) => m.replace('v', 'b')).replace(/abamos$/, 'ábamos'), 0.1);
    const f1 = this.fonetica(w);
    for (const p of f1) { conTildes(p, 0.5); for (const q of this.fonetica(p)) conTildes(q, 1); }
    for (let i = 0; i < w.length - 1; i++) { const p = w.slice(0, i) + w[i + 1] + w[i] + w.slice(i + 2); add(p, 1.15); for (const v of this.variantesTilde(p)) add(v, 1.3); }
    for (const p of this.edicion(w)) add(p, 1.4);
    if (c.size < 2) for (const p of this.edicion(w)) for (const v of this.variantesTilde(p)) add(v, 1.6);
    if (w.length > 4) {
      for (let i = 1; i < w.length - 1; i++) {
        const a = w.slice(0, i); const b = w.slice(i);
        if ((a.length > 1 || 'ay'.includes(a)) && this.z(a) > 5.6 && this.z(b) > 3.9 && b.length > 1 && this.valida(a) && this.valida(b)) c.set(a + ' ' + b, 1.5);
      }
    }
    if (!c.size && w.length > 4) for (const p of this.sp.suggest(w).slice(0, 4)) if (/^\p{L}+$/u.test(p) && !/^\p{Lu}+$/u.test(p)) c.set(p, 2.2);
    const punt = (p, k) => k * 2.1 - (p.includes(' ') ? 2.6 : this.z(p.toLowerCase()));
    const l = [...c].map(([palabra, costo]) => ({ palabra, costo, p: punt(palabra, costo) })).sort((a, b) => a.p - b.p);
    let seguro = false;
    if (l.length) {
      const margen = l.length > 1 ? l[1].p - l[0].p : 9;
      const m = l[0].costo;
      seguro = PEGADAS[w] ? true : m < 0.5 ? margen > 0.5 : m <= 1.25 ? margen > 0.8 && w.length > 2 : m <= 1.4 && margen > 2 && w.length > 6;
      if (this.z(l[0].palabra.toLowerCase()) < 2.2 && m > 0.5) seguro = false;
    }
    const r = { lista: l.slice(0, 6).map((x) => x.palabra), costo: l[0]?.costo ?? 9, seguro };
    this.cache.set(w, r); return r;
  }

  // --- Análisis de un texto -------------------------------------------------
  tokens(texto) {
    const out = []; const vetados = [];
    for (const m of texto.matchAll(/(?:https?:\/\/|www\.)\S+|\S+@\S+\.\S+|[\w\\/.-]+\.(?:xlsx?|pdf|docx?|csv|jpe?g|png|com|mx|es|net|org)\b/gi)) vetados.push([m.index, m.index + m[0].length]);
    for (const m of texto.matchAll(/[\p{L}\p{M}\d_]+/gu)) {
      const i = m.index; const f = i + m[0].length;
      const antes = texto[i - 1] ?? ''; const desp = texto[f] ?? '';
      let codigo = /[\d_]/.test(m[0]) || vetados.some(([a, b]) => i >= a && f <= b);
      // EQ-104, 3-A, LOTE/22
      if (/[-/#]/.test(desp) && /\d/.test(texto[f + 1] ?? '') && m[0] === m[0].toUpperCase()) codigo = true;
      if (/[-/#]/.test(antes) && /[\d]/.test(texto[i - 2] ?? '') && m[0].length < 4) codigo = true;
      out.push({ t: m[0], l: m[0].toLowerCase(), i, f, codigo });
    }
    // separación limpia: sólo espacios entre un token y el siguiente
    for (let k = 0; k < out.length; k++) {
      out[k].junto = k > 0 && /^\s+$/.test(texto.slice(out[k - 1].f, out[k].i));
      const entre = texto.slice(k ? out[k - 1].f : 0, out[k].i);
      out[k].inicio = k === 0 || /[.!?…]["»”)]*\s+["«“(¿¡]*$/.test(entre) || /[\n\r]/.test(entre);
    }
    return out;
  }

  /** Lista de avisos: {i, f, de, a, tipo, seguro, op:[alternativas], nota} */
  revisar(texto, op = {}) {
    const { mayusculaInicial = true, ignorarNombres = true, ignorarSiglas = true } = op;
    if (!texto || !/\p{L}/u.test(texto)) return [];
    if (texto.normalize('NFC') !== texto) texto = texto.normalize('NFC');
    const T = this.tokens(texto); const av = []; const usado = new Set();
    const letras = texto.replace(/[^\p{L}]/gu, '');
    const todoMayus = letras.length > 7 && letras.replace(/[^\p{Lu}]/gu, '').length / letras.length > 0.75;
    const caja = (orig, nuevo) => {
      if (orig.length > 1 && orig === orig.toUpperCase() && orig !== orig.toLowerCase()) return nuevo.toUpperCase();
      if (todoMayus) return nuevo.toUpperCase();
      return /^\p{Lu}/u.test(orig) ? mayus1(nuevo) : nuevo;
    };
    const L = (k) => (T[k] && !T[k].codigo ? T[k].l : '');
    const sig = (k) => (T[k + 1]?.junto ? L(k + 1) : '');
    const ant = (k) => (T[k]?.junto ? L(k - 1) : '');
    const finFrase = (k) => /^\s*(?:$|[.,;:!?)])/.test(texto.slice(T[k].f));
    const poner = (k1, k2, nuevo, tipo, seguro, nota, alt = []) => {
      for (let k = k1; k <= k2; k++) if (usado.has(k)) return false;
      const i = T[k1].i; const f = T[k2].f; const de = texto.slice(i, f); const a = caja(de, nuevo);
      if (de === a) return false;
      for (let k = k1; k <= k2; k++) usado.add(k);
      av.push({ i, f, de, a, tipo, seguro, nota, op: [a, ...alt.map((x) => caja(de, x))].filter((x, n, s) => s.indexOf(x) === n) });
      return true;
    };
    const inf = (w) => /[aeií]r(?:se|lo|la|los|las|le|les|me|nos)?$/.test(w) && w.length > 2 && !NO_INFINITIVO.has(w) && this.valida(w);
    const preterito = (w) => { const p = w.slice(0, -1) + 'ó'; return w.length > 3 && w.endsWith('o') && this.valida(p) && this.valida(w) ? p : null; };

    for (let k = 0; k < T.length; k++) {
      if (T[k].codigo || usado.has(k)) continue;
      const w = L(k); const s1 = sig(k); const s2 = s1 ? sig(k + 1) : ''; const a1 = ant(k); const a2 = a1 ? ant(k - 1) : '';
      if (this.propias.has(w)) continue;

      if (s1 && s1 === w && !REPETIBLES.has(w)) { poner(k, k + 1, w, 'repetida', !/^(?:la|lo|se|que|nos)$/.test(w) || w === 'la', 'Palabra escrita dos veces'); continue; }
      if (w === 'haber' && s1 === 'si' && !PREP.has(a1) && a1 !== 'el') { poner(k, k, 'a ver', 'confusion', true, '«Haber» es verbo; aquí va «a ver»'); continue; }
      if (w === 'si' && s1 === 'no' && s2 === 'que') { poner(k, k + 1, 'sino', 'confusion', true, '«Sino que» se escribe junto'); continue; }
      if (w === 'de' && PRON.has(a1) && a2 === 'que' && !/^(?:la|los|las|lo)$/.test(a1)) { poner(k, k, 'dé', 'tilde', true, 'Verbo «dar»'); continue; }
      if ((w === 'de' || w === 'a') && s1 === 'el' && !/^El$/.test(T[k + 1].t)) {
        if (finFrase(k + 1)) poner(k + 1, k + 1, 'él', 'tilde', false, 'Pronombre «él»'); else poner(k, k + 1, w === 'de' ? 'del' : 'al', 'contraccion', true, 'Contracción obligatoria');
        continue;
      }
      if (/^(?:va|van|voy|vamos|iba|iban|vas)$/.test(w) && inf(s1)) { poner(k, k + 1, `${w} a ${s1}`, 'falta', true, 'Falta la preposición «a»'); continue; }
      if (/^(?:ha|he)$/.test(w) && inf(s1)) { poner(k, k, 'a', 'confusion', true, 'Aquí es preposición, no verbo'); continue; }
      if (w === 'a' && PARTICIPIO.test(s1) && this.valida(s1) && !SUST_ADO.has(s1) && /[oó]$/.test(s1)) {
        const firme = /^(?:se|no|ya|lo|la|le|les|me|nos|que)$/.test(a1) || (DET.has(s2) && !!a1);
        poner(k, k, 'ha', 'confusion', firme, 'Verbo «haber»: ha + participio'); continue;
      }
      if (w === 'ay' && !finFrase(k)) { poner(k, k, 'hay', 'confusion', s1 === 'que' || DET_NUM.has(s1), 'Verbo «haber»', ['ahí']); continue; }
      if (w === 'echo' && /^(?:ha|han|he|hemos|había|habían|fue|está|estaba|sido|bien|mal)$/.test(a1)) { poner(k, k, 'hecho', 'confusion', true, 'Participio de «hacer»'); continue; }
      if (w === 'hecho' && a1 === 'se') { poner(k, k, 'echó', 'confusion', false, 'Verbo «echar»', ['hizo']); continue; }
      if (w === 'hecho' && DET.has(a2) && s1 && !PREP.has(s1) && !/^(?:es|está|fue|que|ha|y|bien|mal|un|había)$/.test(a1 + '')) { poner(k, k, 'echó', 'confusion', false, 'Si es «echar», va sin h', ['ha hecho']); continue; }
      if (w === 'valla' && (a1 === 'que' || a1 === 'no' || a1 === 'se' || s1 === 'a')) { poner(k, k, 'vaya', 'confusion', true, 'Verbo «ir»'); continue; }
      if (w === 'tubo' && !DET.has(a1) && !PREP.has(a1) && (s1 === 'que' || a1 === 'se' || a1 === 'no' || DET.has(s1))) { poner(k, k, 'tuvo', 'confusion', a1 === 'se' || a1 === 'no' || s1 === 'que', 'Verbo «tener»'); continue; }
      if (w === 'ves' && /^(?:una|otra|cada|tal|la|esta|alguna|primera|última)$/.test(a1)) { poner(k, k, 'vez', 'confusion', true, 'Ocasión: «vez»'); continue; }
      if (w === 'asta' && !DET.has(a1)) { poner(k, k, 'hasta', 'confusion', true, 'Preposición «hasta»'); continue; }
      if (/^sierran?$/.test(w) && /^(?:no|se)$/.test(a1)) { poner(k, k, w.replace('s', 'c'), 'confusion', true, 'Verbo «cerrar»'); continue; }
      if (/^(?:hubieron|habían|habrán|hayan|hubieran|habrían)$/.test(w) && s1 && !PARTICIPIO.test(s1)) {
        const n = { hubieron: 'hubo', habían: 'había', habrán: 'habrá', hayan: 'haya', hubieran: 'hubiera', habrían: 'habría' }[w];
        poner(k, k, n, 'confusion', w === 'hubieron' || DET_NUM.has(s1), '«Haber» impersonal va en singular'); continue;
      }
      if (w === 'cuenta' && s1 === 'que' && /^(?:di|dio|dimos|dieron|dieran|damos|da|dan|doy)$/.test(a1)) { poner(k, k + 1, 'cuenta de que', 'falta', true, '«Darse cuenta de que»'); continue; }
      if (w === 'pesar' && s1 === 'que' && a1 === 'a') { poner(k, k + 1, 'pesar de que', 'falta', true, '«A pesar de que»'); continue; }
      if (w === 'y' && /^h?[ií]/.test(s1) && !/^h?i[eao]/.test(s1) && this.valida(s1) && !todoMayus) { poner(k, k, 'e', 'confusion', true, '«Y» cambia a «e» ante el sonido i'); continue; }
      if (w === 'o' && /^h?[oó]/.test(s1) && this.valida(s1) && s1.length > 1) { poner(k, k, 'u', 'confusion', true, '«O» cambia a «u» ante el sonido o'); continue; }

      if (w === 'aun' && !/^(?:así|cuando|con|si|sin|en)$/.test(s1)) { poner(k, k, 'aún', 'tilde', s1 === 'no' || a1 === 'no' || finFrase(k), '«Aún» = todavía'); continue; }
      if (/^est[ao]s?$/.test(w) && w !== 'esto' && w !== 'estos') {
        const ger = /(?:ando|iendo|yendo)(?:se|lo|la|le)?$/.test(s1);
        const ver = !DET.has(a1) && !PREP.has(a1) && /^(?:en|bien|mal|listo|lista|fuera|dentro|sin|por|a|muy|disponible|pendiente|completo|completa)$/.test(s1);
        const part = PARTICIPIO.test(s1) && (finFrase(k + 1) || PREP.has(s2)) && !PREP.has(a1);
        if (w === 'esta' && (ger || ver || part)) { poner(k, k, 'está', 'tilde', ger || a1 === 'no' || a1 === 'se' || (!!a1 && (ver || part)), 'Verbo «estar»'); continue; }
      }
      if (w === 'se' && a1 === 'no' && (INTERROG[s1] || s1 === 'si')) {
        poner(k, k, 'sé', 'tilde', true, 'Verbo «saber»'); if (INTERROG[s1]) poner(k + 1, k + 1, INTERROG[s1], 'tilde', true, 'Pregunta indirecta'); continue;
      }
      if (/^(?:sabe|saben|sabemos|sabía|desconoce|desconocen|ignora|preguntar|investigar|averiguar|sé)$/.test(w)) {
        if (s1 === 'porque') poner(k + 1, k + 1, 'por qué', 'tilde', false, 'Pregunta indirecta');
        else if (s1 !== 'que' && INTERROG[s1]) poner(k + 1, k + 1, INTERROG[s1], 'tilde', s1 !== 'cuando', 'Pregunta indirecta');
      }
      if (SIEMPRE_TILDE[w]) { poner(k, k, SIEMPRE_TILDE[w], 'tilde', !(w === 'mas' && !a1 && k > 0), 'Falta el acento'); continue; }

      // se reviso, se le olvido → revisó, olvidó
      const trasSe = a1 === 'se' || (PRON.has(a1) && a2 === 'se');
      const pret = !NO_PAR.has(w) || trasSe ? preterito(w) : null;
      if (w === 'callo' && trasSe) { poner(k, k, 'cayó', 'confusion', false, '«Cayó» es de caer; «calló», de callar', ['calló']); continue; }
      if (pret && trasSe && w !== 'como' && w !== 'solo') { poner(k, k, pret, 'tilde', true, 'Pasado: lleva acento'); continue; }
      if (trasSe && /[aeií]ran?$/.test(w)) {
        const fut = w.replace(/ra(n?)$/, 'rá$1');
        if (this.valida(fut) && !T.slice(0, k).some((x) => /^(?:que|si|cuando|para|ojalá|como)$/.test(x.l))) { poner(k, k, fut, 'tilde', false, 'Si es futuro, lleva acento'); continue; }
      }

      if (PEGADAS[w] && T[k].t !== 'Asia') { const j = PEGADAS[w].includes(' '); poner(k, k, PEGADAS[w], 'ortografia', w !== 'nose', j ? 'Se escribe separado' : 'Va con h'); continue; }
      if ((w === 'izo' || w === 'iso') && T[k].t !== 'ISO' && !T[k + 1]?.codigo) { poner(k, k, 'hizo', 'ortografia', true, 'Verbo «hacer»'); continue; }
      if (this.valida(w)) {
        if (/[áéíóú]/.test(w) || NO_PAR.has(w) || w.length < 4) continue;
        // línea/linea, máquina/maquina: gana la forma con acento si es mucho más usada
        let mejor = null;
        for (const v of this.variantesTilde(w)) if (/[áéíóú]/.test(v) && !/[óé]$|á[ns]?$/.test(v) && this.frec.has(v) && this.valida(v) && (!mejor || this.z(v) > this.z(mejor))) mejor = v;
        const dif = mejor ? this.z(mejor) - this.z(w) : 0;
        const trasNombre = DET.has(a1) || PREP.has(a1) || (T[k].junto && T[k - 1]?.codigo) || /[ao]s?$/.test(a1) && this.z(a1) > 5 && DET.has(a2);
        const verbal = /^(?:yo|no|que|me|quien)$/.test(a1);
        if (mejor && !verbal && ((trasNombre && dif >= 0.25) || dif >= 0.95 || (!a1 && dif >= 0.6))) { poner(k, k, mejor, 'tilde', trasNombre || dif >= 0.95 || !a1, 'Falta el acento', pret ? [pret] : []); continue; }
        if (mejor && !verbal && dif >= 0.5) { poner(k, k, mejor, 'tilde', false, 'Quizá falta el acento'); continue; }
        // el equipo quedo, el operador reporto
        // «reviso» no tiene plural, así que sólo puede ser verbo; «completo» o «cambio» sí lo tienen
        const soloVerbo = pret && !this.valida(w + 's'); const dz = pret ? this.z(pret) - this.z(w) : 0;
        const conSujeto = a1 && !DET.has(a1) && !PREP.has(a1) && !/^(?:yo|me|te|muy|más|lo|le|les|que|y|no|o|ya)$/.test(a1);
        if (pret && conSujeto && (soloVerbo || dz >= 0.25)) poner(k, k, pret, 'tilde', DET.has(a2) && (soloVerbo || dz >= 0.29), 'Si es pasado, lleva acento');
        else if (pret && conSujeto && (DET.has(a2) || !a2) && DET.has(s1)) poner(k, k, pret, 'tilde', false, 'Si es pasado, lleva acento');
        else if (pret && /^(?:y|e|pero)$/.test(a1) && (soloVerbo || dz >= 0.25 || DET.has(s1)) && T.slice(0, k).some((x, n) => /(?:ó|aron|ieron)$/.test(x.l) || (usado.has(n) && /o$/.test(x.l)))) poner(k, k, pret, 'tilde', true, 'Pasado: lleva acento');
        else if (pret && soloVerbo && dz > -1.2 && !/^(?:yo|me|te|lo|le|les)$/.test(a1) && !/^(?:solicito|adjunto|reporto|informo|confirmo|comparto|envío|agrego|anexo|requiero)$/.test(w) || (pret && w === 'quedo' && !a1)) poner(k, k, pret, 'tilde', false, 'Si es pasado, lleva acento');
        continue;
      }

      // --- palabra que no está en el diccionario ---
      const t = T[k].t;
      if (UNIDADES.has(w) || (w.length < 2)) continue;
      const mayusculas = t.length > 1 && t === t.toUpperCase();
      if (mayusculas && !todoMayus && ignorarSiglas) continue;
      if (todoMayus && ignorarSiglas && w.length < 4 && !/[aeiouáéíóú]/.test(w)) continue;
      if (/^\p{Lu}/u.test(t) && this.sp.correct(t)) continue;
      const nombre = /^\p{Lu}\p{Ll}/u.test(t) && !T[k].inicio;
      if (/\p{Ll}\p{Lu}/u.test(t)) continue; // PowerApps, McAllen
      if (/^(?:j[aeo]|h[ae]){2,}j?$/.test(w)) continue;
      if (this.derivada(w)) continue;
      const g = this.sugerir(w);
      // Muy usada y sin parecido fonético con otra: es un extranjerismo o un término, no un descuido (click, export).
      if (g.costo >= 0.9 && this.z(w) >= 3 && !PEGADAS[w]) continue;
      if (nombre && ignorarNombres && !(g.lista.length && g.costo < 0.45 && g.seguro)) continue;
      if (!g.lista.length) { usado.add(k); av.push({ i: T[k].i, f: T[k].f, de: t, a: t, tipo: 'desconocida', seguro: false, nota: 'No está en el diccionario', op: [] }); continue; }
      let p = g.lista[0]; let firme = g.seguro;
      if (trasSe && !/^(?:hizo|puso|dijo|tuvo|pudo|quiso|supo|trajo|vino|estuvo|hubo|detuvo|obtuvo|mantuvo|propuso|expuso|produjo|redujo|deshizo)$/.test(p)) for (const c of g.lista.slice(0, 3)) { const q = /ó$/.test(c) ? c : preterito(c); if (q) { p = q; firme = g.costo <= 1.1; break; } } // se canbio → cambió
      const tipo = sinTilde(p.toLowerCase()) === sinTilde(w) ? 'tilde' : 'ortografia';
      poner(k, k, p, tipo, firme && !nombre, tipo === 'tilde' ? 'Acento' : 'No está en el diccionario', g.lista);
    }

    this.signos(texto, T, av, { mayusculaInicial: mayusculaInicial && !todoMayus, usado, todoMayus });
    return av.sort((a, b) => a.i - b.i || a.f - b.f);
  }

  signos(texto, T, av, { mayusculaInicial, usado, todoMayus }) {
    const choca = (i, f) => av.some((x) => x.tipo !== 'mayuscula' && (i < x.f && f > x.i));
    const add = (i, f, a, tipo, seguro, nota) => { if (!choca(i, f)) av.push({ i, f, de: texto.slice(i, f), a, tipo, seguro, nota, op: [a] }); };
    for (const m of texto.matchAll(/(\S)([ \u00a0]{2,})(?=\S)/g)) add(m.index + 1, m.index + 1 + m[2].length, ' ', 'espacio', true, 'Espacios de más');
    for (const m of texto.matchAll(/(\p{L}|\))( +)([,;:.])(?=\s|$)/gu)) add(m.index + 1, m.index + 1 + m[2].length, '', 'espacio', true, 'Sobra el espacio antes del signo');
    for (const m of texto.matchAll(/(\p{L}{2,})([,;])(?=\p{L}{2,})/gu)) add(m.index + m[1].length, m.index + m[0].length, m[2] + ' ', 'espacio', true, 'Falta un espacio');
    for (const m of texto.matchAll(/(\p{Ll}{3,})\.(?=\p{Lu}\p{Ll})/gu)) if (!T.some((t) => t.codigo && t.i <= m.index && t.f >= m.index + m[1].length)) add(m.index + m[1].length, m.index + m[0].length, '. ', 'espacio', true, 'Falta un espacio');
    // ¿ ¡
    const frases = [...texto.matchAll(/[^.!?\n]+[.!?\n]*/g)];
    for (const m of frases) {
      for (const [cierra, abre] of [['?', '¿'], ['!', '¡']]) {
        if (!m[0].includes(cierra) || m[0].includes(abre) || /[¿¡]/.test(m[0])) continue;
        const k = T.findIndex((t) => t.i >= m.index);
        if (k < 0 || T[k].i >= m.index + m[0].indexOf(cierra)) continue;
        const i = T[k].i; const w = T[k].l; const mm = todoMayus ? 'toUpperCase' : 'toString';
        av.push({ i, f: i, de: '', a: abre, tipo: 'puntuacion', seguro: !m[0].includes(',') || !!INTERROG[w], nota: `Falta el signo de apertura ${abre}`, op: [abre] });
        if (cierra === '?' && !usado.has(k)) {
          const pq = w === 'porque' ? 'por qué' : INTERROG[w];
          if (pq) { usado.add(k); const de = T[k].t; av.push({ i, f: T[k].f, de, a: /^\p{Lu}/u.test(de) ? mayus1(pq)[mm]() : pq, tipo: 'tilde', seguro: w !== 'cuando' && w !== 'como', nota: 'En preguntas lleva acento', op: [] }); av.at(-1).op = [av.at(-1).a]; }
        }
      }
    }
    for (const t of T) {
      if (t.codigo) continue;
      if (mayusculaInicial && t.inicio && /^\p{Ll}/u.test(t.t) && !/^\p{Ll}\p{Lu}/u.test(t.t)) {
        const previo = texto.slice(0, t.i);
        if (/\d[).]?\s*$/.test(previo) || /\b\p{L}{1,4}\.\s*$/u.test(previo) || UNIDADES.has(t.l) || (t.i > 0 && /[\n\r]/.test(previo.slice(-2)))) continue;
        const c = t.t[0]; av.push({ i: t.i, f: t.i + 1, de: c, a: c.toLocaleUpperCase('es'), tipo: 'mayuscula', seguro: true, nota: 'Mayúscula al empezar', op: [c.toLocaleUpperCase('es')], palabra: t.t });
      } else if (!t.inicio && !todoMayus && DIAS_MESES.has(t.l) && /^\p{Lu}\p{Ll}/u.test(t.t) && !choca(t.i, t.f)) {
        av.push({ i: t.i, f: t.f, de: t.t, a: t.l, tipo: 'mayuscula', seguro: false, nota: 'Días y meses van en minúscula', op: [t.l] });
      }
    }
  }
}

/** Aplica cambios [{i,f,a,tipo}] al texto original. La mayúscula inicial se combina con la corrección de esa palabra. */
export function aplicar(texto, cambios) {
  texto = texto.normalize('NFC');
  const may = cambios.filter((c) => c.tipo === 'mayuscula' && c.f === c.i + 1);
  const resto = cambios.filter((c) => !may.includes(c)).map((c) => ({ ...c })).sort((a, b) => a.i - b.i || a.f - b.f);
  for (const m of may) {
    const x = resto.find((c) => c.f > c.i && c.i <= m.i && c.f > m.i);
    if (x) x.a = mayus1(x.a); else resto.push(m);
  }
  resto.sort((a, b) => a.i - b.i || a.f - b.f);
  let out = ''; let p = 0;
  for (const c of resto) { if (c.i < p) continue; out += texto.slice(p, c.i) + c.a; p = c.f; }
  return out + texto.slice(p);
}
