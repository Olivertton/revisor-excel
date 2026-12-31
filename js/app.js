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
let reloj;
function avisar(texto, deshacer) {
  clearTimeout(reloj); const caja = crear('div', {}, crear('span', {}, texto));
  if (deshacer) caja.append(crear('button', { type: 'button', onclick: () => { deshacer(); $('avisos').replaceChildren(); } }, 'Deshacer'));
  $('avisos').replaceChildren(caja); reloj = setTimeout(() => $('avisos').replaceChildren(), deshacer ? 9000 : 5000);
}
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
  if (!archivo) return; if (!E.descargado && !confirm('Tienes cambios sin descargar. ¿Cargar otro archivo y perderlos?')) return;
  fallo(''); $('soltar').setAttribute('aria-busy', 'true'); document.body.style.cursor = 'progress';
  try {
    const libro = await Libro.abrir(archivo); Object.assign(E, { libro, revisado: false, descargado: true, grupos: [] });
    $('nombre-archivo').textContent = archivo.name;
    $('hoja').replaceChildren(...libro.hojas.map((h, i) => crear('option', { value: i }, h.nombre + (h.oculta ? ' (oculta)' : ''))));
    const v = libro.hojas.findIndex((h) => !h.oculta); $('hoja').value = Math.max(0, v); await elegirHoja(); ir('elegir');
  } catch (e) { console.error(e); fallo(e.message); } finally { $('archivo').value = ''; $('soltar').removeAttribute('aria-busy'); document.body.style.cursor = ''; }
}
$('archivo').addEventListener('change', (e) => cargar(e.target.files[0]));
for (const t of ['dragover', 'drop']) window.addEventListener(t, (e) => e.preventDefault());
$('soltar').addEventListener('dragover', () => $('soltar').classList.add('encima'));
for (const t of ['dragleave', 'drop']) $('soltar').addEventListener(t, () => $('soltar').classList.remove('encima'));
$('soltar').addEventListener('drop', (e) => cargar(e.dataTransfer.files[0]));

// ---------- Columna ----------
async function elegirHoja() {
  E.iHoja = Number($('hoja').value); E.hoja = await E.libro.leer(E.iHoja); E.enc = Libro.filaEncabezado(E.hoja); $('encabezado').value = E.enc; pintarColumnas(true);
}
function pintarColumnas(sugerir) {
  const cols = Libro.columnas(E.hoja, E.enc); const mejor = cols.reduce((a, c) => (!a || c.media * Math.min(c.n, 50) > a.media * Math.min(a.n, 50) ? c : a), null);
  if (sugerir || !cols.some((c) => c.col === E.col)) E.col = mejor?.col ?? null;
  $('lista-col').replaceChildren(...(cols.length ? cols.map((c) => crear('label', {},
    crear('input', { type: 'radio', name: 'col', value: c.col, checked: c.col === E.col, onchange: () => { E.col = c.col; } }),
    crear('span', {}, crear('b', {}, `${c.letra}: ${c.titulo || 'sin título'}`), crear('em', {}, c.muestra.slice(0, 2).map((m) => m.t).join(' / ')), crear('small', {}, plural(c.n, 'celda con texto', 'celdas con texto'))))) : [crear('p', {}, 'No hay columnas con texto debajo de esa fila. Prueba con otra hoja u otra fila de encabezados.')]));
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
  fallo(''); E.filas = [];
  for (const [f, m] of E.hoja.filas) { const x = m.get(E.col); if (f > E.enc && x?.texto) E.filas.push({ fila: f, t: x.t.normalize('NFC') }); }
  $('f-elegir').hidden = true; $('progreso').hidden = false; $('barra').removeAttribute('value'); $('txt-progreso').textContent = 'Preparando el diccionario…'; $('cancelar').focus();
  worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  worker.onerror = () => { detener(); fallo('No se pudo iniciar la revisión. Recarga la página; si sigue igual, actualiza el navegador.'); };
  worker.onmessage = ({ data: d }) => {
    if (d.tipo === 'avance') { $('barra').value = (d.hecho / d.total) * 100; $('txt-progreso').textContent = `Revisando ${n(d.hecho)} de ${n(d.total)} celdas`; }
    if (d.tipo === 'error') { detener(); fallo(`No se pudo terminar la revisión. ${d.mensaje}`); }
    if (d.tipo === 'fin') { detener(); agrupar(d.resultados); E.revisado = true; E.descargado = E.grupos.length === 0; E.filtro = E.grupos.some((g) => estado(g) === 'pendiente') ? 'pendiente' : 'aplicar'; $('buscar').value = ''; pintar(); ir('revisar'); }
  };
  worker.postMessage({ tipo: 'revisar', textos: E.filas.map((f) => f.t), propias: propias(), opciones: { mayusculaInicial: $('op-may').checked, ignorarNombres: $('op-nom').checked, ignorarSiglas: $('op-sig').checked } });
});

const esPalabra = (a) => ['ortografia', 'tilde', 'desconocida'].includes(a.tipo) && /^\p{L}+$/u.test(a.de);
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
  avisar(nuevo === 'aplicar' ? `Se corrige: ${nombre(g)}` : nuevo === 'ignorar' ? `Se deja igual: ${nombre(g)}` : `Por decidir: ${nombre(g)}`, () => { g.estado = previo; pintar(); });
}
const nombre = (g) => (g.general ? g.nota : `«${g.de}»`);
function enfocar(pos) { const l = $('cambios').children; const e = l[Math.min(pos, l.length - 1)]; (e?.querySelector('button') ?? $('t-revisar')).focus(); }

function tarjeta(g, pos) {
  const li = crear('li', { class: 'cambio' }); const activos = g.usos.filter((u) => !u.fuera).length;
  const par = g.general ? crear('div', { class: 'par' }, crear('strong', {}, g.nota))
    : g.tipo === 'desconocida' && g.nueva == null ? crear('div', { class: 'par' }, crear('strong', {}, g.de), crear('span', { class: 'motivo' }, 'Sin sugerencia'))
      : crear('div', { class: 'par' }, crear('del', {}, g.de), crear('span', { 'aria-hidden': 'true' }, '→'), crear('span', { class: 'oculto' }, 'cambia a'), crear('ins', {}, g.nueva ?? g.a));
  const u = g.usos.find((x) => !x.fuera) ?? g.usos[0];
  li.append(crear('div', {}, par, crear('div', { class: 'motivo' }, `${TIPOS[g.tipo]}${g.general || g.nota === TIPOS[g.tipo] ? '' : '. ' + g.nota}`), crear('div', { class: 'ctx' }, `Fila ${E.filas[u.i].fila}: `, ...contexto(u))));
  const dec = crear('div', { class: 'decidir' });
  const sinPropuesta = g.tipo === 'desconocida' && g.nueva == null;
  if (g.estado !== 'aplicar' && !sinPropuesta) dec.append(crear('button', { type: 'button', class: 'btn', onclick: () => cambiarEstado(g, 'aplicar', pos), 'aria-label': `Corregir ${nombre(g)}` }, 'Corregir'));
  if (g.estado !== 'ignorar') dec.append(crear('button', { type: 'button', class: 'btn', onclick: () => cambiarEstado(g, 'ignorar', pos), 'aria-label': `Dejar igual ${nombre(g)}` }, 'Dejar igual'));
  li.append(dec);
  const extra = crear('div', { class: 'extra' });
  if (!g.general) extra.append(crear('button', { type: 'button', class: 'enlace', 'aria-expanded': String(!!g.editando), onclick: () => { g.editando = !g.editando; repintar(g, pos); if (g.editando) $('cambios').children[pos]?.querySelector('.editar input')?.focus(); } }, sinPropuesta ? 'Escribir corrección' : 'Otra corrección'));
  extra.append(crear('button', { type: 'button', class: 'enlace', 'aria-expanded': String(!!g.abierto), onclick: () => { g.abierto = !g.abierto; repintar(g, pos); } }, `${g.abierto ? 'Ocultar' : 'Ver'} ${plural(g.usos.length, 'aparición', 'apariciones')}${activos < g.usos.length ? ` (${n(activos)} activas)` : ''}`));
  if (g.palabra) extra.append(crear('button', { type: 'button', class: 'enlace', onclick: () => alDiccionario(g, pos) }, 'Añadir al diccionario'));
  li.append(extra);
  if (g.editando) {
    const inp = crear('input', { value: g.nueva ?? (g.tipo === 'desconocida' ? '' : g.a), 'aria-label': `Corrección para ${g.de}`, autocomplete: 'off', spellcheck: 'false' });
    const usar = (v) => { v = v.trim(); if (!v) { inp.focus(); return; } const prev = { nueva: g.nueva, estado: g.estado }; g.nueva = v; g.editando = false; g.estado = 'aplicar'; tocar(); pintar(); enfocar(pos); avisar(`«${g.de}» se corrige como «${v}»`, () => { Object.assign(g, prev); pintar(); }); };
    const ops = g.op.filter((x) => x.toLowerCase() !== (g.nueva ?? g.a).toLowerCase());
    li.append(crear('form', { class: 'editar', onsubmit: (e) => { e.preventDefault(); usar(inp.value); } }, ops.length ? crear('div', { class: 'chips' }, ...ops.map((o) => crear('button', { type: 'button', class: 'btn', onclick: () => usar(o) }, o))) : null, crear('div', { class: 'en-linea' }, inp, crear('button', { class: 'btn' }, 'Usar'))));
  }
  if (g.abierto) {
    const ver = g.usos.slice(0, g.verN ?? 50);
    li.append(crear('ul', { class: 'filas' }, ...ver.map((x) => crear('li', {}, crear('label', {}, crear('input', { type: 'checkbox', checked: !x.fuera, onchange: (e) => { x.fuera = !e.target.checked; tocar(); } }), crear('span', { class: 'ctx' }, `Fila ${E.filas[x.i].fila}: `, ...contexto(x))))),
      g.usos.length > ver.length ? crear('li', {}, crear('button', { type: 'button', class: 'enlace', onclick: () => { g.verN = (g.verN ?? 50) + 200; repintar(g, pos); } }, 'Ver más filas')) : null));
  }
  return li;
}
function repintar(g, pos) { const v = $('cambios').children[pos]; const b = [...v.querySelectorAll('button')].indexOf(document.activeElement); const nuevo = tarjeta(g, pos); v.replaceWith(nuevo); nuevo.querySelectorAll('button')[b]?.focus(); }

const EXPLICA = { pendiente: 'Aquí hay más de una posibilidad. Lo que no decidas se queda como está y se anota en la columna Errores.', aplicar: 'Estas correcciones se aplicarán en la columna Corregido.', ignorar: 'Estas palabras se quedan como están y no se anotan.' };
function pintar() {
  const cuenta = { pendiente: 0, aplicar: 0, ignorar: 0 }; for (const g of E.grupos) cuenta[g.estado]++;
  for (const b of $('filtros').children) { b.setAttribute('aria-pressed', String(b.dataset.f === E.filtro)); b.querySelector('b').textContent = n(cuenta[b.dataset.f]); }
  const q = $('buscar').value.trim().toLowerCase(); const vis = E.grupos.filter((g) => g.estado === E.filtro && (!q || `${g.de} ${g.nueva ?? g.a} ${g.general ? g.nota : ''}`.toLowerCase().includes(q)));
  $('explica').textContent = vis.length ? EXPLICA[E.filtro] : q ? 'Ninguna palabra coincide con la búsqueda.' : { pendiente: 'No queda nada por decidir.', aplicar: 'No hay correcciones elegidas.', ignorar: 'No has dejado ninguna palabra igual.' }[E.filtro];
  $('cambios').replaceChildren(...vis.slice(0, E.tope).map(tarjeta)); $('mas').hidden = vis.length <= E.tope;
  const lote = (texto, est) => crear('button', { type: 'button', class: 'btn', onclick: () => { const l = vis.filter((g) => est !== 'aplicar' || g.tipo !== 'desconocida' || g.nueva != null); const prev = l.map((g) => g.estado); l.forEach((g) => { g.estado = est; }); tocar(); pintar(); $('t-revisar').focus(); avisar(`${plural(l.length, 'palabra actualizada', 'palabras actualizadas')}`, () => { l.forEach((g, i) => { g.estado = prev[i]; }); pintar(); }); } }, texto);
  $('lote').replaceChildren(...(vis.length > 1 ? [E.filtro !== 'aplicar' ? lote(`Corregir las ${n(vis.length)}`, 'aplicar') : null, E.filtro !== 'ignorar' ? lote(`Dejar iguales las ${n(vis.length)}`, 'ignorar') : null].filter(Boolean) : []));
  const filas = new Set(); for (const g of E.grupos) for (const u of g.usos) filas.add(u.i);
  $('resumen').textContent = `${plural(E.filas.length, 'celda revisada', 'celdas revisadas')}, ${n(filas.size)} con posibles errores.`;
  $('vacio-total').hidden = E.grupos.length > 0; $('mesa').hidden = !E.grupos.length;
  $('pie-txt').textContent = cuenta.pendiente ? `${plural(cuenta.pendiente, 'cambio', 'cambios')} por decidir` : E.grupos.length ? 'Todo decidido' : '';
}
$('filtros').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { E.filtro = b.dataset.f; E.tope = 60; pintar(); } });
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
  const b = $('descargar'); b.disabled = true; b.textContent = 'Preparando…'; fallo('');
  try {
    const blob = await E.libro.exportar(E.iHoja, E.enc, E.col, construir()); const nom = E.libro.nombre.replace(/(\.xls[xm])$/i, '_revisado$1'); bajar(blob, nom); E.descargado = true; avisar(`Descargado: ${nom}`);
  } catch (e) { console.error(e); fallo(`No se pudo crear el archivo. ${e.message}`); } finally { b.disabled = false; b.textContent = 'Descargar Excel'; }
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
  $('mias').replaceChildren(...(soloMias.length ? soloMias.map((w) => crear('li', {}, w, crear('button', { type: 'button', 'aria-label': `Quitar ${w}`, onclick: () => { mias = mias.filter((x) => x !== w); guardar(); pintarDic(); $('nueva').focus(); } }, '✕'))) : [crear('li', { class: 'solo tenue' }, 'Aún no has añadido palabras')]));
  $('comp').replaceChildren(...(compartidas.length ? compartidas.map((w) => crear('li', { class: 'solo' }, w)) : [crear('li', { class: 'solo tenue' }, 'La lista compartida está vacía')]));
  $('exportar').disabled = !propias().length;
}
function quitarDeRevision(w) { const afect = E.grupos.filter((g) => g.palabra && g.de.toLowerCase() === w); const prev = afect.map((g) => g.estado); afect.forEach((g) => { g.estado = 'ignorar'; }); if (afect.length) tocar(); return () => afect.forEach((g, i) => { g.estado = prev[i]; }); }
function alDiccionario(g, pos) {
  const w = g.de.toLowerCase(); mias.push(w); const ok = guardar(); const volver = quitarDeRevision(w); pintarDic(); pintar(); enfocar(pos);
  avisar(ok ? `«${w}» añadida al diccionario` : `«${w}» añadida sólo hasta cerrar la página`, () => { mias = mias.filter((x) => x !== w); guardar(); volver(); pintarDic(); pintar(); });
}
$('abrir-dic').addEventListener('click', () => { pintarDic(); $('dic').showModal(); });
$('cerrar-dic').addEventListener('click', () => $('dic').close());
$('f-dic').addEventListener('submit', (e) => {
  e.preventDefault(); const w = $('nueva').value.trim().normalize('NFC').toLowerCase(); $('err-dic').textContent = '';
  if (!/^\p{L}+$/u.test(w)) { $('err-dic').textContent = 'Escribe una sola palabra, sin espacios, números ni signos.'; $('nueva').focus(); return; }
  if (propias().includes(w)) { $('err-dic').textContent = `«${w}» ya está en el diccionario.`; return; }
  mias.push(w); guardar(); quitarDeRevision(w); pintarDic(); pintar(); $('nueva').value = ''; $('nueva').focus();
});
$('exportar').addEventListener('click', () => { const l = [...new Set(propias())].sort((a, b) => a.localeCompare(b, 'es')); bajar(new Blob(['# Diccionario compartido del equipo: una palabra por línea.\n# Las líneas que empiezan con # no se usan.\n' + l.join('\n') + '\n'], { type: 'text/plain;charset=utf-8' }), 'diccionario.txt'); });
$('importar').addEventListener('change', async (e) => { const f = e.target.files[0]; if (!f) return; const l = limpiar(await f.text()).filter((w) => !propias().includes(w)); mias.push(...l); guardar(); l.forEach(quitarDeRevision); pintarDic(); pintar(); $('err-dic').textContent = l.length ? '' : 'El archivo no tiene palabras nuevas.'; e.target.value = ''; });
pintarDic();
