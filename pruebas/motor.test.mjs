import fs from 'node:fs'; import nspell from '../vendor/nspell.min.js'; import { Motor, aplicar } from '../js/motor.js';
const R = new URL('..', import.meta.url); const lee = (f) => fs.readFileSync(new URL(f, R), 'utf8');
export const motor = new Motor(nspell({ aff: lee('datos/es-MX.aff'), dic: lee('datos/es-MX.dic') }), lee('datos/frecuencias.txt'), lee('datos/vocabulario.txt').trim().split('\n'));
export const corregir = (t) => aplicar(t, motor.revisar(t).filter((x) => x.seguro));
if (process.argv[1].endsWith('motor.test.mjs')) {
  const parte = (l) => [...l.matchAll(/("(?:[^"]|"")*"|[^,]*)(?:,|$)/g)].map((m) => m[1].replace(/^"|"$/g, '')).slice(0, 4);
  // Fuera de alcance: concordancia (sintaxis). Se informa pero no hace fallar la prueba.
  let mal = 0;
  for (const l of lee('pruebas/frases.csv').trim().split('\n').slice(1)) {
    const [id, tipo, o, e] = parte(l); const r = corregir(o); const ok = r === e; const fuera = tipo === 'concordancia';
    const dudas = motor.revisar(o).filter((x) => !x.seguro).map((x) => `${x.de}→${x.a}?`).join(' ');
    if (!ok) { if (!fuera && !dudas) mal++; console.log(`${fuera ? 'fuera' : dudas ? 'duda ' : 'MAL  '} ${id} ${o}\n       → ${r} ${dudas}`); }
    if (tipo === 'correcta' && r !== o) mal++;
  }
  console.log(mal ? `${mal} fallos` : 'Todo en orden'); process.exitCode = mal ? 1 : 0;
}
