import { Libro } from './xlsx.js';
import { aplicar, ajustarCaja, TIPOS } from './motor.js';

const $ = (id) => document.getElementById(id);
const nf = new Intl.NumberFormat('es-MX'); const n = (x) => nf.format(x);
const plural = (x, uno, varios) => `${n(x)} ${x === 1 ? uno : varios}`;
const crear = (tag, attrs = {}, ...hijos) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) { if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'class') e.className = v; else if (v === true) e.setAttribute(k, ''); else if (v !== false && v != null) e.setAttribute(k, v); }
  e.append(...hijos.filter((x) => x != null)); return e;
};
const E = { libro: null, hoja: null, iHoja: 0, enc: 1, col: null, filas: [], grupos: [], filtro: 'pendiente', tope: 60, descargado: true, revisado: false };

// ---------- Avisos ----------
let reloj; let ultimo = null;
function quitarAviso() { clearTimeout(reloj); $('avisos').replaceChildren(); $('pie-txt').hidden = false; ultimo = null; }
function programar(ms) {
  clearTimeout(reloj); reloj = setTimeout(() => ($('avisos').matches(':hover, :focus-within') ? programar(2000) : quitarAviso()), ms);
}
/** El aviso ocupa el sitio del recuento en la barra inferior, para no tapar la lista. */
function avisar(texto, deshacer, volverA) {
  const caja = [crear('span', {}, texto)]; ultimo = deshacer ? () => { deshacer(); quitarAviso(); if (volverA) enfocarGrupo(volverA); else $('t-revisar').focus(); } : null;
  if (deshacer) caja.push(crear('button', { type: 'button', class: 'enlace', title: 'Ctrl+Z', onclick: () => ultimo?.() }, 'Deshacer'));
  $('avisos').replaceChildren(...caja); $('pie-txt').hidden = true; programar(deshacer ? 12000 : 6000);
}
document.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && ultimo && !e.target.matches('input:not([type=checkbox])') && !$('dic').open) { e.preventDefault(); ultimo(); } });
function fallo(m) { $('error').textContent = m; $('error').hidden = !m; if (m) $('error').scrollIntoView({ block: 'center' }); }

// ---------- Pasos ----------
function ir(paso) {
  fallo('');
  for (const p of ['cargar', 'elegir', 'revisar']) {
    $('v-' + p).hidden = p !== paso; const li = document.querySelector(`[data-paso=${p}]`);
    if (p === paso) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
    li.firstElementChild.disabled = p === 'elegir' ? !E.libro : p === 'revisar' ? !E.revisado : false;
  }
  window.scrollTo(0, 0); $('t-' + paso).focus();
}
$('pasos').addEventListener('click', (e) => { const li = e.target.closest('li'); if (e.target.closest('button') && !li.hasAttribute('aria-current')) { detener(); ir(li.dataset.paso); } });
window.addEventListener('beforeunload', (e) => { if (!E.descargado) e.preventDefault(); });

// ---------- Archivo ----------
async function cargar(archivo) {
  if (!archivo) return;
  if (!E.descargado && !confirm('Tienes cambios sin descargar. ¿Cargar otro archivo y perderlos?')) { $('archivo').value = ''; return; }
  detener();
  fallo(''); $('soltar').setAttribute('aria-busy', 'true'); document.body.style.cursor = 'progress';
  try {
    const libro = await Libro.abrir(archivo); Object.assign(E, { libro, rev: null, filas: [], revisado: false, descargado: true, grupos: [] });
    $('nombre-archivo').textContent = archivo.name;
    $('hoja').replaceChildren(...libro.hojas.map((h, i) => crear('option', { value: i }, h.nombre + (h.oculta ? ' (oculta)' : ''))));
    const visibles = libro.hojas.map((h, i) => i).filter((i) => !libro.hojas[i].oculta); let elegida = visibles[0] ?? 0;
    for (const i of visibles) { const h = await libro.leer(i); if (Libro.columnas(h, Libro.filaEncabezado(h)).length) { elegida = i; break; } }
    $('hoja').value = elegida; await elegirHoja(); $('soltar-txt').textContent = `Archivo actual: ${archivo.name}`; ir('elegir');
  } catch (e) { console.error(e); fallo(e.message); } finally { $('archivo').value = ''; $('soltar').removeAttribute('aria-busy'); document.body.style.cursor = ''; }
}
$('archivo').addEventListener('change', (e) => cargar(e.target.files[0]));
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => { e.preventDefault(); if (e.dataTransfer.files[0] && !$('dic').open) cargar(e.dataTransfer.files[0]); });
$('soltar').addEventListener('dragover', () => $('soltar').classList.add('encima'));
for (const t of ['dragleave', 'drop']) $('soltar').addEventListener(t, () => $('soltar').classList.remove('encima'));

// ---------- Columna ----------
async function elegirHoja() {
  E.iHoja = Number($('hoja').value); E.hoja = await E.libro.leer(E.iHoja); E.enc = Libro.filaEncabezado(E.hoja); $('encabezado').value = E.enc; pintarColumnas(true);
}
function pintarColumnas(sugerir) {
  const cols = Libro.columnas(E.hoja, E.enc); const mejor = cols.reduce((a, c) => (!a || c.media * Math.min(c.n, 50) > a.media * Math.min(a.n, 50) ? c : a), null);
  if (sugerir || !cols.some((c) => c.col === E.col)) E.col = mejor?.col ?? null;
  $('lista-col').replaceChildren(...(cols.length ? cols.map((c) => crear('label', {},
    crear('input', { type: 'radio', name: 'col', value: c.col, checked: c.col === E.col, onchange: () => { E.col = c.col; } }),
    crear('span', {}, crear('b', {}, `${c.letra}: ${c.titulo || 'sin título'}`), crear('em', {}, c.muestra.slice(0, 2).map((m) => m.t).join(' / ')), crear('small', {}, plural(c.n, 'celda con texto', 'celdas con texto'))))) : [crear('p', {}, 'Esta hoja no tiene texto debajo de la fila de encabezados. Prueba con otra hoja, otra fila u otro archivo.'), crear('p', {}, crear('button', { type: 'button', class: 'btn', onclick: () => ir('cargar') }, 'Elegir otro archivo'))]));
  $('empezar').disabled = !cols.length;
}
$('hoja').addEventListener('change', () => elegirHoja().catch((e) => fallo(e.message)));
$('encabezado').addEventListener('input', () => { const v = Number($('encabezado').value); if ($('encabezado').value !== '' && Number.isInteger(v) && v >= 0) { E.enc = v; pintarColumnas(false); } });

// ---------- Revisión ----------
let worker;
function detener() { worker?.terminate(); worker = null; $('progreso').hidden = true; $('f-elegir').hidden = false; }
$('cancelar').addEventListener('click', () => { detener(); $('t-elegir').focus(); });
$('f-elegir').addEventListener('submit', (e) => {
  e.preventDefault(); if (E.col == null) return; if (!E.descargado && !confirm('Se perderán las decisiones que tomaste en esta revisión. ¿Continuar?')) return;
  fallo('');
  // La revisión anterior sigue intacta hasta que ésta termine: cancelar no la altera.
  const filas = []; const c = Libro.columnas(E.hoja, E.enc).find((x) => x.col === E.col);
  const rev = { iHoja: E.iHoja, enc: E.enc, col: E.col, texto: `${E.libro.nombre}, hoja ${E.libro.hojas[E.iHoja].nombre}, columna ${c.letra}${c.titulo ? `: ${c.titulo}` : ''}` };
  for (const [f, m] of E.hoja.filas) { const x = m.get(E.col); if (f > E.enc && x?.texto) filas.push({ fila: f, t: x.t.normalize('NFC') }); }
  $('f-elegir').hidden = true; $('progreso').hidden = false; $('barra').removeAttribute('value'); $('txt-progreso').textContent = 'Preparando el diccionario…'; $('cancelar').focus();
  worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  worker.onerror = () => { detener(); fallo('No se pudo iniciar la revisión. Recarga la página; si sigue igual, actualiza el navegador.'); };
  worker.onmessage = ({ data: d }) => {
    if (d.tipo === 'avance') { $('barra').value = (d.hecho / d.total) * 100; $('txt-progreso').textContent = `Revisando ${n(d.hecho)} de ${n(d.total)} celdas`; }
    if (d.tipo === 'error') { detener(); fallo(`No se pudo terminar la revisión. ${d.mensaje}`); }
    if (d.tipo === 'fin') { detener(); quitarAviso(); E.filas = filas; E.rev = rev; agrupar(d.resultados); E.revisado = true; E.descargado = E.grupos.length === 0; E.filtro = E.grupos.some((g) => estado(g) === 'pendiente') ? 'pendiente' : 'aplicar'; $('buscar').value = ''; pintar(); ir('revisar'); }
  };
  worker.postMessage({ tipo: 'revisar', textos: filas.map((f) => f.t), propias: propias(), opciones: { mayusculaInicial: $('op-may').checked, ignorarNombres: $('op-nom').checked, ignorarSiglas: $('op-sig').checked } });
});

const esPalabra = (a) => ['ortografia', 'desconocida'].includes(a.tipo) && /^\p{L}+$/u.test(a.de);
function agrupar(res) {
  const m = new Map();
  res.forEach((avs, i) => avs.forEach((a) => {
    const general = a.tipo === 'espacio' || a.tipo === 'puntuacion' || (a.tipo === 'mayuscula' && a.palabra);
    const k = `${a.seguro}|${a.tipo}|` + (general ? a.nota : `${a.de.toLowerCase()}|${a.a.toLowerCase()}`);
    if (!m.has(k)) m.set(k, { k, tipo: a.tipo, general, nota: a.nota, de: a.de, a: a.a, op: a.op, nueva: null, usos: [], palabra: esPalabra(a), inicial: a.tipo === 'desconocida' ? 'pendiente' : a.seguro ? 'aplicar' : 'pendiente' });
    m.get(k).usos.push({ i, av: a, fuera: false });
  }));
  E.grupos = [...m.values()].sort((a, b) => b.usos.length - a.usos.length || a.de.localeCompare(b.de)); for (const g of E.grupos) g.estado = g.inicial;
}
const estado = (g) => g.estado;
const textoNuevo = (g, av) => (g.nueva == null ? av.a : ajustarCaja(av.de, g.nueva));
const tocar = () => { E.descargado = false; };

function contexto(u, corregido) {
  const t = E.filas[u.i].t; const { i, f } = u.av; const a = Math.max(0, i - 45); const b = Math.min(t.length, f + 55); const g = u.g;
  const medio = corregido && g ? textoNuevo(g, u.av) : t.slice(i, f) || t.slice(i, i + 1); const fin = !corregido && i === f ? i + 1 : f;
  return [(a ? '…' : '') + t.slice(a, i), crear('mark', {}, medio), t.slice(fin, b) + (b < t.length ? '…' : '')];
}
function cambiarEstado(g, nuevo, foco) {
  const previo = g.estado; g.estado = nuevo; tocar(); pintar(); if (foco) enfocar(foco);
  avisar(nuevo === 'aplicar' ? `Se corrige: ${nombre(g)}` : nuevo === 'ignorar' ? `Se deja igual: ${nombre(g)}` : `Por decidir: ${nombre(g)}`, () => { g.estado = previo; pintar(); }, g);
}
const nombre = (g) => (g.general ? g.nota : `«${g.de}»`);
function enfocarGrupo(g) { const e = $('cambios').querySelector(`[data-g="${E.grupos.indexOf(g)}"] button`); (e ?? $('t-revisar')).focus(); }
function enfocar(pos) { const l = $('cambios').children; const e = l[Math.min(pos, l.length - 1)]; (e?.querySelector('button') ?? $('t-revisar')).focus(); }

function tarjeta(g, pos) {
  const li = crear('li', { class: 'cambio', 'data-g': E.grupos.indexOf(g) }); const activos = g.usos.filter((u) => !u.fuera).length;
  const par = g.general ? crear('div', { class: 'par' }, crear('strong', {}, g.nota))
    : g.tipo === 'desconocida' && g.nueva == null ? crear('div', { class: 'par' }, crear('strong', {}, g.de), crear('span', { class: 'motivo' }, 'Sin sugerencia'))
      : crear('div', { class: 'par' }, crear('del', {}, g.de), crear('span', { 'aria-hidden': 'true' }, '→'), crear('span', { class: 'oculto' }, 'cambia a'), crear('ins', {}, g.nueva ?? g.a));
  const u = g.usos.find((x) => !x.fuera) ?? g.usos[0];
  li.append(crear('div', {}, par, crear('div', { class: 'motivo' }, `${TIPOS[g.tipo]}${g.general || g.nota === TIPOS[g.tipo] ? '' : '. ' + g.nota}`), crear('div', { class: 'ctx' }, `Fila ${E.filas[u.i].fila}: `, ...contexto(u))));
  const dec = crear('div', { class: 'decidir' });
  const sinPropuesta = g.tipo === 'desconocida' && g.nueva == null;
  if (g.estado !== 'aplicar' && !sinPropuesta) dec.append(crear('button', { type: 'button', class: 'btn', onclick: (e) => { if (e.detail < 2) cambiarEstado(g, 'aplicar', pos); }, 'aria-label': `Corregir ${nombre(g)}` }, 'Corregir'));
  if (g.estado !== 'ignorar') dec.append(crear('button', { type: 'button', class: 'btn', onclick: (e) => { if (e.detail < 2) cambiarEstado(g, 'ignorar', pos); }, 'aria-label': `Dejar igual ${nombre(g)}` }, 'Dejar igual'));
  li.append(dec);
  const extra = crear('div', { class: 'extra' });
  if (!g.general) extra.append(crear('button', { type: 'button', class: 'enlace', 'aria-label': `${sinPropuesta ? 'Escribir corrección' : 'Otra corrección'} para ${nombre(g)}`, 'aria-expanded': String(!!g.editando), onclick: () => { g.editando = !g.editando; repintar(g, pos); if (g.editando) $('cambios').children[pos]?.querySelector('.editar input')?.focus(); } }, sinPropuesta ? 'Escribir corrección' : 'Otra corrección'));
  extra.append(crear('button', { type: 'button', class: 'enlace', 'aria-label': `${g.abierto ? 'Ocultar' : 'Ver'} ${plural(g.usos.length, 'aparición', 'apariciones')} de ${nombre(g)}`, 'aria-expanded': String(!!g.abierto), onclick: () => { g.abierto = !g.abierto; repintar(g, pos); } }, `${g.abierto ? 'Ocultar' : 'Ver'} ${plural(g.usos.length, 'aparición', 'apariciones')}${activos < g.usos.length ? ` (${n(activos)} activas)` : ''}`));
  if (g.palabra) extra.append(crear('button', { type: 'button', class: 'enlace', 'aria-label': `Añadir al diccionario ${nombre(g)}`, onclick: () => alDiccionario(g, pos) }, 'Añadir al diccionario'));
  li.append(extra);
  if (g.editando) {
    const inp = crear('input', { value: g.nueva ?? (g.tipo === 'desconocida' ? '' : g.a), 'aria-label': `Corrección para ${g.de}`, autocomplete: 'off', spellcheck: 'false' });
    const usar = (v) => { v = v.trim(); if (!v) { inp.focus(); return; } const prev = { nueva: g.nueva, estado: g.estado }; g.nueva = v; g.editando = false; g.estado = 'aplicar'; tocar(); pintar(); enfocar(pos); avisar(`«${g.de}» se corrige como «${v}»`, () => { Object.assign(g, prev); pintar(); }, g); };
    const ops = g.op.filter((x) => x.toLowerCase() !== (g.nueva ?? g.a).toLowerCase());
    li.append(crear('form', { class: 'editar', onkeydown: (e) => { if (e.key === 'Escape') { g.editando = false; repintar(g, pos); $('cambios').children[pos].querySelector('.extra button').focus(); } }, onsubmit: (e) => { e.preventDefault(); usar(inp.value); } }, ops.length ? crear('div', { class: 'chips' }, ...ops.map((o) => crear('button', { type: 'button', class: 'btn', onclick: () => usar(o) }, o))) : null, crear('div', { class: 'en-linea' }, inp, crear('button', { class: 'btn' }, 'Usar'))));
  }
  if (g.abierto) {
    const ver = g.usos.slice(0, g.verN ?? 50);
    const todas = g.usos.every((x) => !x.fuera);
    li.append(crear('div', { class: 'nota-filas' }, crear('span', {}, 'Las que desmarques se dejan igual y no se anotan.'), g.usos.length > 1 ? crear('button', { type: 'button', class: 'enlace', onclick: () => { g.usos.forEach((x) => { x.fuera = todas; }); tocar(); trasMarcar(g, pos); } }, todas ? 'Desmarcar todas' : 'Marcar todas') : null));
    li.append(crear('ul', { class: 'filas' }, ...ver.map((x) => crear('li', {}, crear('label', {}, crear('input', { type: 'checkbox', checked: !x.fuera, onchange: (e) => { x.fuera = !e.target.checked; tocar(); trasMarcar(g, pos); } }), crear('span', { class: 'ctx' }, `Fila ${E.filas[x.i].fila}: `, ...contexto(x))))),
      g.usos.length > ver.length ? crear('li', {}, crear('button', { type: 'button', class: 'enlace', onclick: () => { g.verN = (g.verN ?? 50) + 200; repintar(g, pos); } }, 'Ver más filas')) : null));
  }
  return li;
}
function trasMarcar(g, pos) {
  if (g.usos.some((x) => !x.fuera)) { const s = $('cambios').children[pos]?.querySelector('.filas')?.scrollTop ?? 0; const a = document.activeElement; const i = [...(a.closest('.filas')?.querySelectorAll('input') ?? [])].indexOf(a); repintar(g, pos); const l = $('cambios').children[pos].querySelector('.filas'); l.scrollTop = s; l.querySelectorAll('input')[i]?.focus({ preventScroll: true }); return; }
  const previo = g.estado; g.usos.forEach((x) => { x.fuera = false; }); g.estado = 'ignorar'; pintar(); enfocar(pos);
  avisar(`Se deja igual en todas las filas: ${nombre(g)}`, () => { g.estado = previo; pintar(); }, g);
}
function repintar(g, pos) { const v = $('cambios').children[pos]; const b = [...v.querySelectorAll('button')].indexOf(document.activeElement); const nuevo = tarjeta(g, pos); v.replaceWith(nuevo); nuevo.querySelectorAll('button')[b]?.focus(); }

const EXPLICA = { pendiente: 'Aquí hay más de una posibilidad. Lo que no decidas se queda como está y se anota en la columna Errores.', aplicar: 'Estas correcciones se aplicarán en la columna Corregido.', ignorar: 'Estas palabras se quedan como están y no se anotan.' };
const NOMBRE = { pendiente: 'Por decidir', aplicar: 'Se corrigen', ignorar: 'Se dejan igual' };
const filtrar = (f) => { E.filtro = f; E.tope = 60; pintar(); };
function pintar() {
  const total = { pendiente: 0, aplicar: 0, ignorar: 0 }; const cuenta = { ...total }; const q = $('buscar').value.trim().toLowerCase(); const vis = [];
  for (const g of E.grupos) {
    total[g.estado]++;
    if (q && !`${g.de} ${g.nueva ?? g.a} ${g.general ? g.nota : ''}`.toLowerCase().includes(q)) continue;
    cuenta[g.estado]++; if (g.estado === E.filtro) vis.push(g);
  }
  for (const b of $('filtros').children) { b.setAttribute('aria-pressed', String(b.dataset.f === E.filtro)); b.querySelector('b').textContent = n(cuenta[b.dataset.f]); }
  const otros = Object.keys(cuenta).filter((k) => k !== E.filtro && cuenta[k]);
  if (vis.length || !q) $('explica').textContent = vis.length ? EXPLICA[E.filtro] : { pendiente: 'No queda nada por decidir.', aplicar: 'No hay correcciones elegidas.', ignorar: 'No has dejado ninguna palabra igual.' }[E.filtro];
  else if (!otros.length) $('explica').textContent = 'Ninguna palabra con posible error coincide con la búsqueda.';
  else $('explica').replaceChildren('No está en esta lista. ', ...otros.map((k) => crear('button', { type: 'button', class: 'enlace', onclick: () => { filtrar(k); $('buscar').focus(); } }, `Ver ${n(cuenta[k])} en «${NOMBRE[k]}»`)));
  $('cambios').replaceChildren(...vis.slice(0, E.tope).map(tarjeta)); $('mas').hidden = vis.length <= E.tope;
  const lote = (l, texto, est) => (l.length < 2 ? null : crear('button', { type: 'button', class: 'btn', onclick: (e) => {
    if (e.detail > 1 || (E.filtro === 'aplicar' && l.length > 10 && !confirm(`¿Dejar iguales ${n(l.length)} palabras que ahora se corrigen?`))) return;
    const prev = l.map((g) => g.estado); l.forEach((g) => { g.estado = est; }); tocar(); pintar(); $('t-revisar').focus();
    avisar(plural(l.length, 'palabra actualizada', 'palabras actualizadas'), () => { l.forEach((g, i) => { g.estado = prev[i]; }); pintar(); });
  } }, texto));
  const con = vis.filter((g) => g.tipo !== 'desconocida' || g.nueva != null);
  $('lote').replaceChildren(...[
    E.filtro !== 'aplicar' && lote(con, con.length < vis.length ? `Corregir las ${n(con.length)} con sugerencia` : `Corregir las ${n(con.length)}`, 'aplicar'),
    E.filtro === 'pendiente' && lote(vis, `Dejar iguales las ${n(vis.length)}`, 'ignorar'),
    E.filtro === 'aplicar' && q && lote(vis, `Dejar iguales las ${n(vis.length)} encontradas`, 'ignorar'),
  ].filter(Boolean));
  const filas = new Set(); for (const g of E.grupos) for (const u of g.usos) filas.add(u.i);
  $('origen').textContent = E.rev?.texto ?? ''; $('resumen').textContent = `${plural(E.filas.length, 'celda revisada', 'celdas revisadas')}, ${n(filas.size)} con posibles errores.`;
  $('vacio-total').hidden = E.grupos.length > 0; $('mesa').hidden = !E.grupos.length;
  $('pie-txt').textContent = total.pendiente ? `${plural(total.pendiente, 'cambio', 'cambios')} por decidir` : E.grupos.length ? 'Todo decidido' : '';
}
$('filtros').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) filtrar(b.dataset.f); });
$('buscar').addEventListener('input', () => { E.tope = 60; pintar(); });
$('mas').addEventListener('click', () => { const p = E.tope; E.tope += 60; pintar(); enfocar(p); });

// ---------- Descarga ----------
function bajar(blob, nombreArchivo) { const url = URL.createObjectURL(blob); const a = crear('a', { href: url, download: nombreArchivo }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000); }
export function construir() {
  const por = E.filas.map(() => []); for (const g of E.grupos) for (const u of g.usos) if (!u.fuera && g.estado !== 'ignorar') por[u.i].push({ g, av: u.av });
  const res = new Map();
  E.filas.forEach((f, i) => {
    const l = por[i].sort((a, b) => a.av.i - b.av.i); const ap = l.filter((x) => x.g.estado === 'aplicar').map((x) => ({ ...x.av, a: textoNuevo(x.g, x.av) }));
    const txt = l.map(({ g, av }) => {
      if (g.estado === 'pendiente') return g.tipo === 'desconocida' ? `${av.de}: no está en el diccionario` : av.de.trim() ? `¿${av.de} → ${av.a}? (sin decidir)` : `${g.nota} (sin decidir)`;
      return g.general ? g.nota + (av.palabra ? ` (${av.palabra})` : '') : `${av.de} → ${textoNuevo(g, av)}`;
    });
    res.set(f.fila, { corregido: aplicar(f.t, ap), errores: [...new Set(txt)].join('; ') });
  });
  return res;
}
$('descargar').addEventListener('click', async () => {
  const b = $('descargar'); if (b.getAttribute('aria-disabled') === 'true') return; b.setAttribute('aria-disabled', 'true'); b.textContent = 'Preparando…'; fallo('');
  try {
    const blob = await E.libro.exportar(E.rev.iHoja, E.rev.enc, E.rev.col, construir()); const nom = E.libro.nombre.replace(/(\.xls[xm])$/i, '_revisado$1'); bajar(blob, nom); E.descargado = true; avisar(`Descargado: ${nom}`);
  } catch (e) { console.error(e); fallo(`No se pudo crear el archivo. ${e.message}`); } finally { b.removeAttribute('aria-disabled'); b.textContent = 'Descargar Excel'; }
});

// ---------- Diccionario ----------
const CLAVE = 'revisor-excel:palabras'; let compartidas = [];
const limpiar = (t) => t.split(/\r?\n/).map((x) => x.trim().normalize('NFC').toLowerCase()).filter((x) => x && !x.startsWith('#') && /^\p{L}+$/u.test(x));
let mias = []; try { mias = limpiar((JSON.parse(localStorage.getItem(CLAVE)) ?? []).join('\n')); } catch { /* sin almacenamiento: dura lo que la página */ }
const guardar = () => { mias = [...new Set(mias)].sort((a, b) => a.localeCompare(b, 'es')); try { localStorage.setItem(CLAVE, JSON.stringify(mias)); return true; } catch { return false; } };
const propias = () => [...compartidas, ...mias];
fetch('diccionario.txt', { cache: 'no-cache' }).then((r) => (r.ok ? r.text() : '')).then((t) => { compartidas = [...new Set(limpiar(t))].sort((a, b) => a.localeCompare(b, 'es')); pintarDic(); }).catch(() => {});
function pintarDic() {
  const soloMias = mias.filter((w) => !compartidas.includes(w)); $('n-mias').textContent = `(${n(soloMias.length)})`; $('n-comp').textContent = `(${n(compartidas.length)})`;
  $('mias').replaceChildren(...(soloMias.length ? soloMias.map((w) => crear('li', {}, w, crear('button', { type: 'button', 'aria-label': `Quitar ${w}`, onclick: () => { mias = mias.filter((x) => x !== w); guardar(); for (const g of E.grupos) if (g.porDic === w) { g.estado = g.porDicAntes; g.porDic = null; tocar(); } pintarDic(); pintar(); $('nueva').focus(); } }, '✕'))) : [crear('li', { class: 'solo tenue' }, 'Aún no has añadido palabras')]));
  $('comp').replaceChildren(...(compartidas.length ? compartidas.map((w) => crear('li', { class: 'solo' }, w)) : [crear('li', { class: 'solo tenue' }, 'La lista compartida está vacía')]));
  $('exportar').disabled = !propias().length;
}
function quitarDeRevision(w) { const afect = E.grupos.filter((g) => g.palabra && g.de.toLowerCase() === w); const prev = afect.map((g) => g.estado); afect.forEach((g) => { g.porDic = w; g.porDicAntes = g.estado; g.estado = 'ignorar'; }); if (afect.length) tocar(); return () => afect.forEach((g, i) => { g.estado = prev[i]; g.porDic = null; }); }
function alDiccionario(g, pos) {
  const w = g.de.toLowerCase(); mias.push(w); const ok = guardar(); const volver = quitarDeRevision(w); pintarDic(); pintar(); enfocar(pos);
  avisar(ok ? `«${w}» añadida al diccionario` : `«${w}» añadida sólo hasta cerrar la página`, () => { mias = mias.filter((x) => x !== w); guardar(); volver(); pintarDic(); pintar(); }, g);
}
$('abrir-dic').addEventListener('click', () => { $('err-dic').textContent = ''; $('info-dic').textContent = ''; pintarDic(); $('dic').showModal(); });
$('cerrar-dic').addEventListener('click', () => $('dic').close());
$('f-dic').addEventListener('submit', (e) => {
  e.preventDefault(); const w = $('nueva').value.trim().normalize('NFC').toLowerCase(); $('err-dic').textContent = '';
  if (!/^\p{L}+$/u.test(w)) { $('err-dic').textContent = 'Escribe una sola palabra, sin espacios, números ni signos.'; $('nueva').focus(); return; }
  if (propias().includes(w)) { $('err-dic').textContent = `«${w}» ya está en el diccionario.`; return; }
  mias.push(w); guardar(); quitarDeRevision(w); pintarDic(); pintar(); $('nueva').value = ''; $('nueva').focus();
});
$('nueva').addEventListener('input', () => { $('err-dic').textContent = ''; $('info-dic').textContent = ''; });
$('exportar').addEventListener('click', () => { const l = [...new Set(propias())].sort((a, b) => a.localeCompare(b, 'es')); bajar(new Blob(['# Diccionario compartido del equipo: una palabra por línea.\n# Las líneas que empiezan con # no se usan.\n' + l.join('\n') + '\n'], { type: 'text/plain;charset=utf-8' }), 'diccionario.txt'); });
$('importar').addEventListener('change', async (e) => { const f = e.target.files[0]; if (!f) return; const crudo = (await f.text()).split(/\r?\n/).filter((x) => x.trim() && !x.trim().startsWith('#')).length; const validas = [...new Set(limpiar(await f.text()))]; const l = validas.filter((w) => !propias().includes(w)); const malas = crudo - limpiar(await f.text()).length; mias.push(...l); guardar(); l.forEach(quitarDeRevision); pintarDic(); pintar(); $('err-dic').textContent = ''; $('info-dic').textContent = `${plural(l.length, 'palabra añadida', 'palabras añadidas')}.${validas.length > l.length ? ` ${n(validas.length - l.length)} ya estaban.` : ''}${malas > 0 ? ` ${plural(malas, 'línea omitida', 'líneas omitidas')}: solo se admiten palabras sin espacios, números ni signos.` : ''}`; e.target.value = ''; });
pintarDic();
