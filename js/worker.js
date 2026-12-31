import nspell from '../vendor/nspell.min.js';
import { Motor } from './motor.js';
let motor;
const lee = async (r) => { const x = await fetch(new URL(r, import.meta.url)); if (!x.ok) throw new Error(`No se pudo cargar ${r}`); return x.text(); };
self.onmessage = async ({ data: d }) => {
  try {
    if (!motor) {
      const [aff, dic, frec, voc] = await Promise.all(['../datos/es-MX.aff', '../datos/es-MX.dic', '../datos/frecuencias.txt', '../datos/vocabulario.txt'].map(lee));
      motor = new Motor(nspell({ aff, dic }), frec, voc.trim().split('\n'));
    }
    if (d.tipo === 'preparar') { self.postMessage({ tipo: 'listo' }); return; }
    motor.fijarPropias(d.propias);
    const memo = new Map(); const out = []; let t = performance.now();
    for (let i = 0; i < d.textos.length; i++) {
      const x = d.textos[i]; if (!memo.has(x)) memo.set(x, motor.revisar(x, d.opciones)); out.push(memo.get(x));
      if (performance.now() - t > 120) { t = performance.now(); self.postMessage({ tipo: 'avance', hecho: i + 1, total: d.textos.length }); }
    }
    self.postMessage({ tipo: 'fin', resultados: out });
  } catch (e) { self.postMessage({ tipo: 'error', mensaje: e.message }); }
};
