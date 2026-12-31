import { corregir, motor } from './motor.test.mjs';
// [texto, resultado con las correcciones seguras aplicadas]
const CASOS = `
SE REVISO LA MAQUINA Y QUEDO OPERANDO|SE REVISÓ LA MÁQUINA Y QUEDÓ OPERANDO
Se cambio la valvula de la linea 5|Se cambió la válvula de la línea 5
Se le olvido registrar el lote|Se le olvidó registrar el lote
Se hiso limpiesa jeneral|Se hizo limpieza general
Ubo falla electrica en el tablero|Hubo falla eléctrica en el tablero
Operacion detenida por atoron de cajas|Operación detenida por atorón de cajas
Se canbio el sensor por que no detectava|Se cambió el sensor por que no detectaba
Tanbien se ajusto la presion|También se ajustó la presión
Se nesesita refaccion urgente|Se necesita refacción urgente
La inspeccion se realiso a las 14:00 hrs|La inspección se realizó a las 14:00 hrs
Se izo el despeje de linea|Se hizo el despeje de línea
falla en motor,se reinicio equipo|Falla en motor, se reinició equipo
Equipo parado .|Equipo parado.
Se  ajustó la banda|Se ajustó la banda
porque no arranca la maquina?|¿Por qué no arranca la máquina?
Ay que cambiar la pieza|Hay que cambiar la pieza
Se valla a revisar mañana|Se vaya a revisar mañana
Paro por falta de energia electrica|Paro por falta de energía eléctrica
Produccion e ingenieria revisan|Producción e ingeniería revisan
Limpieza y inspección|Limpieza e inspección
Se rebiso el ekipo|Se revisó el equipo
Aveces falla el encoder|A veces falla el encoder
El tecnico no a llegado|El técnico no ha llegado
Se tubo que parar|Se tuvo que parar
Otra ves falla la impresora|Otra vez falla la impresora
Fué necesario ajustar|Fue necesario ajustar
Se dió aviso a calidad|Se dio aviso a calidad
No se que paso|No sé qué paso
Se encontro daño en el rodamiento numero 3|Se encontró daño en el rodamiento número 3
La maquina esta parada.|La máquina está parada.
Se verifico funcionamiento, todo ok|Se verificó funcionamiento, todo ok
Ajuste de parametros segun procedimiento|Ajuste de parámetros según procedimiento
El operador reporto la falla|El operador reportó la falla
Se reemplazo la bateria del PLC|Se reemplazó la batería del PLC
Rollo de aluminio mal enbobinado|Rollo de aluminio mal embobinado
Se cayo una tarima en el almacen|Se cayó una tarima en el almacén
Constructor|Constructor
Los envases llegaron de Asia|Los envases llegaron de Asia
Ase falta grasa|Hace falta grasa
Se ajustaron los parametros y continuo la produccion|Se ajustaron los parámetros y continuó la producción
Hiba a revisar pero no abia herramienta|Iba a revisar pero no había herramienta
Desidimos cambiar el filtro|Decidimos cambiar el filtro
La temperatura exedio el limite|La temperatura excedió el límite
Se elavoro el reporte del dia|Se elaboró el reporte del día
`;
// Textos correctos: no debe cambiarse nada ni pedir revisión.
const LIMPIOS = `
El cambio de formato tardó 45 min.
Solicito apoyo de mantenimiento.
El trabajo quedó completo y el equipo funciona.
Se colocó la tapa en el tubo de la bomba.
El equipo completo fue enviado al taller.
Se habían detectado fallas antes.
La sierra de corte está en el taller.
La vía pública está cerrada.
Va mejor que ayer.
Hoy se checaron los torquímetros y se retrabajó el lote A-123.
Juan García y Lupita Xochihua revisaron la estuchadora.
Correo: soporte@empresa.com, archivo reporte_final.xlsx
¿Quién autorizó el cambio de turno?
Temperatura de 25 °C y presión de 3.5 bar.
Este año se produjeron 1,200 cajas.
No, no se requiere reproceso.
La tarima está en el andén 4.
Se aplicó sanitizante en la mesa.
El técnico hizo el ajuste y se fue.
Queda pendiente la llave Allen de 5 mm.
Si no llega el material, se detiene la línea.
De acuerdo con el procedimiento, se liberó el área.
El PLC marcó error E-05 y se reinició.
Todos los días se limpia el equipo.
`;
let mal = 0;
for (const l of CASOS.trim().split('\n')) { const [o, e] = l.split('|'); const r = corregir(o); if (r !== e) { mal++; console.log(`✗ ${o}\n   sale: ${r}\n   debe: ${e}   dudas: ${motor.revisar(o).filter((x) => !x.seguro).map((x) => x.de + '→' + x.a)}`); } }
for (const o of LIMPIOS.trim().split('\n')) { const a = motor.revisar(o); if (a.length) { mal++; console.log(`✗ falsa alarma: ${o}  ${a.map((x) => `${x.de}→${x.a}${x.seguro ? '!' : '?'}`)}`); } }
console.log(mal ? `${mal} fallos` : 'Casos en orden'); process.exitCode = mal ? 1 : 0;
