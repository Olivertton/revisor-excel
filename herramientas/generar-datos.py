"""Regenera datos/frecuencias.txt y datos/vocabulario.txt (sólo para mantenimiento; la app no lo necesita).
Requiere: pip install wordfreq"""
import re, pathlib, collections, wordfreq
RAIZ = pathlib.Path(__file__).resolve().parent.parent
niveles = collections.defaultdict(list)
for w in wordfreq.top_n_list('es', 70000):
    if re.fullmatch(r'[a-záéíóúüñ]+', w):
        niveles[round(wordfreq.zipf_frequency(w, 'es') * 10)].append(w)
(RAIZ / 'datos/frecuencias.txt').write_text('\n'.join(f'{k}:{" ".join(v)}' for k, v in sorted(niveles.items(), reverse=True)), encoding='utf-8')

ACENTO = str.maketrans('aeiou', 'áéíóú')
def conjugar(inf, yo=None, raiz_tonica=None):
    r = inf[:-2]; t = raiz_tonica or r
    # c/g/z ante e
    e = r[:-1] + 'qu' if r.endswith('c') else r + 'u' if r.endswith('g') else r[:-1] + 'c' if r.endswith('z') else r
    te = t[:-1] + 'qu' if t.endswith('c') else t + 'u' if t.endswith('g') else t[:-1] + 'c' if t.endswith('z') else t
    out = [inf] + [t + x for x in 'o as a an'.split()] + [r + x for x in 'amos ó aste aron aba abas aban ábamos ado ada ados adas ando ará arás arán aré aremos aría arían ara aran arse arlo arla arlos arlas ándose ándolo ándola'.split()]
    return out + [e + x for x in 'é emos'.split()] + [te + x for x in 'e es en'.split()]
VERBOS = '''retrabajar serializar paletizar reetiquetar termosellar termoformar emplayar recalibrar sanitizar ponchar checar rechecar
resetear agendar estandarizar automatizar reempacar desempacar reimprimar paletizar blistear loguear digitalizar monitorear reprogramar priorizar parametrizar'''.split()
FALTAN = '''serialización paletización etiquetadora etiquetadoras etiquetador estuchadora estuchadoras blisteadora blisteadoras blisteado
emblistado emblistadora termoformadora termoselladora termosellado termoformado encartonadora insertadora flejadora enfajilladora emplayadora llenadora llenadoras
tapadora taponadora retapadora codificadora checadora checador fotocelda fotoceldas variador variadores encoder encoders torque torques torquímetro torquímetros taparrosca taparroscas
liner liners sanitización sanitizante sanitizantes aséptico aséptica asépticos asépticas atorón atorones retrabajo retrabajos reseteo checklist checklists setup inkjet datamatrix
email emails online ok software hardware celu app apps link links web wifi tablet tablets laptop laptops router smartphone streaming ranking stock stocks ticket tickets
layout scrap kit kits kanban lean kaizen feedback dashboard dashboards backup login password batch batches performance downtime
montacargas patín tarima tarimas playo playera chamarra platicar platiqué ahorita ahorititita nomás apenitas chequeo chequeos
trazable trazables multidisciplinario anticorrosivo reinicio reinicios reproceso reprocesos preoperacional postoperacional subensamble subensambles
click clicks token tokens script scripts test tests input inputs output outputs
devaluación puntaje vehicular empoderamiento procuraduría anticorrupción mujica'''.split()
FALTAN = [w for w in FALTAN if w not in ('mujica', 'ahorititita')]
voc = set(FALTAN)
for v in VERBOS:
    if v.endswith('ar') and v != 'reimprimar': voc.update(conjugar(v, raiz_tonica='monitore' if v == 'monitorear' else None))
(RAIZ / 'datos/vocabulario.txt').write_text('\n'.join(sorted(voc)) + '\n', encoding='utf-8')
