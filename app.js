'use strict';
if (document.documentElement.dataset.v !== '2ee52f836d4e') {
  let n = 6; try { n = +sessionStorage.getItem('sh-v') || 0; sessionStorage.setItem('sh-v', n + 1); } catch {}
  if (n < 6) setTimeout(() => location.reload(), 300 + 500 * n);
  else document.getElementById('app').innerHTML = '<p style="padding:6rem 1.4rem;text-align:center">Hay una versión nueva. Cierra la app y vuelve a abrirla.</p>';
  throw new Error('Versión a medias');
}
try { sessionStorage.removeItem('sh-v'); } catch {}
const D = JSON.parse(document.getElementById('datos').textContent), dias = D.dias;
const $ = id => document.getElementById(id);
const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const nf = [0, 1].map(d => new Intl.NumberFormat('es', { minimumFractionDigits: d, maximumFractionDigits: d }));
const num = (v, d = 0) => v == null ? '–' : nf[d].format(v);
const hm = h => { if (h == null) return '–'; const m = Math.round(h * 60); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };
const hmL = h => { const m = Math.round(h * 60), q = Math.floor(m / 60); return q ? `${q} h${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`; };
const reloj = m => { m = (Math.round(m) % 1440 + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
const lim = (x, a, b) => Math.max(a, Math.min(b, x));
const media = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;
const dt = Object.fromEntries(Object.entries({ corta: { day: 'numeric', month: 'short' }, larga: { weekday: 'long', day: 'numeric', month: 'long' }, pildora: { weekday: 'short', day: 'numeric', month: 'short' } }).map(([k, o]) => { const f = new Intl.DateTimeFormat('es', o); return [k, s => f.format(new Date(s + 'T12:00:00'))]; }));
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const HOY = iso(new Date()), AYER = iso(new Date(Date.now() - 864e5));
const [uf, uh] = D.actualizado.split(' '); // cuándo se descargaron los datos
const abierto = d => d.fecha === HOY || d.fecha === uf; // al descargarlo el día aún no había acabado: sus totales son parciales
// Preferencias y diario: se quedan en este navegador. La demo usa las suyas para no mezclarse.
const RED = /^http/.test(location.protocol), NUBE = window.SH || null, PRE = NUBE ? 'sh.' : D.simulado ? 'demo-' : ''; // RED: abierto en el móvil. NUBE: desde github.io (nube.js) y no desde movil.py
const leer = (k, def) => { try { return JSON.parse(localStorage.getItem(PRE + k)) ?? def; } catch { return def; } };
const guardar = (k, v) => { try { localStorage.setItem(PRE + k, JSON.stringify(v)); return true; } catch { return false; } };
const calma = matchMedia('(prefers-reduced-motion: reduce)');

// Respeta el tamaño de texto elegido en el iPhone, hasta donde el diseño cabe entero.
function letra() {
  const r = document.documentElement;
  if (CSS.supports('-webkit-touch-callout', 'none')) {
    const p = document.createElement('p'); p.style.cssText = 'font:-apple-system-body;position:absolute;visibility:hidden'; document.body.append(p);
    const px = parseFloat(getComputedStyle(p).fontSize) * 16 / 17; p.remove(); r.style.fontSize = `${Math.max(14, Math.min(px, Math.max(16, Math.min(r.clientWidth, 640) / 20))).toFixed(2)}px`;
  }
  const w = r.clientWidth / parseFloat(getComputedStyle(r).fontSize); r.classList.toggle('estrecho', w < 24); r.classList.toggle('minimo', w < 22);
}
letra();

const ZONA = {
  verde: { c: 'var(--alta)', obj: [14, 18], t: 'Listo para exigirte', o: 'de 14 a 18' },
  amarillo: { c: 'var(--media)', obj: [10, 14], t: 'Día para dosificar', o: 'de 10 a 14' },
  rojo: { c: 'var(--baja)', x: 'var(--baja-t)', obj: [0, 10], t: 'Prioriza recuperar', o: 'por debajo de 10' },
};
// Métricas de «Mi panel». `mejor`: 1 si más es mejor, -1 si menos es mejor, 0 si solo importa salirse del rango. `amp`: lo mínimo que abarca su gráfica, para que un cambio pequeño no parezca enorme.
const MET = {
  hrv: { t: 'HRV nocturna', u: 'ms', d: 0, amp: 12, mejor: 1, c: 'var(--neutra)', v: d => d.hrv, q: 'Variación entre latidos mientras duermes. Alta para ti suele indicar que has asimilado la carga.' },
  rhr: { t: 'Pulso en reposo', u: 'lpm', d: 0, amp: 6, mejor: -1, c: 'var(--neutra)', v: d => d.rhr, q: 'Si sube varios latidos sobre tu media, puede ser fatiga, alcohol, calor o que estés incubando algo.' },
  resp: { t: 'Respiración', u: 'rpm', d: 1, amp: 2, mejor: 0, c: 'var(--neutra)', v: d => d.resp, q: 'Respiraciones por minuto dormido. Casi no cambia de una noche a otra; por eso una subida clara llama la atención.' },
  horas: { t: 'Horas de sueño', u: 'h', d: 1, f: hm, amp: 2, mejor: 1, c: 'var(--sueno)', v: d => d.sueno_h, q: 'Tiempo dormido, sin contar los ratos despierto.' },
  repara: { t: 'Sueño reparador', u: 'h', d: 1, f: hm, amp: 1.5, mejor: 1, c: 'var(--sueno)', v: d => d.profundo_h == null ? null : d.profundo_h + (d.rem_h || 0), q: 'Sueño profundo más REM: las fases en las que más se recuperan cuerpo y mente.' },
  estres: { t: 'Estrés', u: '', d: 0, amp: 20, mejor: -1, parcial: 1, c: 'var(--neutra)', v: d => d.estres, q: 'Media del día en la escala de Garmin, de 0 a 100.' },
  pasos: { t: 'Pasos', u: '', d: 0, amp: 4000, mejor: 1, parcial: 1, c: 'var(--strain)', v: d => d.pasos, q: 'Los que ha contado tu reloj en todo el día.' },
  kcal: { t: 'Calorías activas', u: 'kcal', d: 0, amp: 200, mejor: 0, parcial: 1, c: 'var(--strain)', v: d => d.kcal, q: 'Las que gastas por moverte, sin contar las que tu cuerpo usa en reposo.' },
  eficiencia: { t: 'Eficiencia del sueño', u: '%', d: 0, amp: 10, mejor: 1, c: 'var(--sueno)', v: d => d.eficiencia, q: 'Parte del tiempo que pasaste realmente dormido entre que te dormiste y te despertaste.' },
  horario: { t: 'Desvío de horario', u: 'min', d: 0, amp: 30, mejor: -1, c: 'var(--sueno)', v: d => d.desvio_min, q: 'Cuánto te alejaste, de media, de la hora a la que te dormiste y te despertaste en las 4 noches anteriores.' },
  peso: { t: 'Peso', u: 'kg', d: 1, amp: 2, mejor: 0, c: 'var(--neutra)', v: d => d.peso, q: 'El último que apuntaste ese día en Salud, desde tu báscula o a mano.' },
  grasa: { t: 'Grasa corporal', u: '%', d: 1, amp: 2, mejor: 0, c: 'var(--neutra)', v: d => d.grasa, q: 'La que mide tu báscula, enviada desde Salud.' },
  agua: { t: 'Agua', u: 'l', d: 1, amp: 1, mejor: 0, parcial: 1, c: 'var(--neutra)', v: d => d.agua, q: 'La que has anotado en Salud durante el día.' },
  comida: { t: 'Calorías comidas', u: 'kcal', d: 0, amp: 400, mejor: 0, parcial: 1, c: 'var(--neutra)', v: d => d.comida, q: 'Las que tu app de comidas ha enviado a Salud.' },
  estres_n: { t: 'Estrés dormido', u: '', d: 0, amp: 12, mejor: -1, c: 'var(--sueno)', v: d => d.estres_sueno, q: 'Estrés medio de Garmin mientras dormías, de 0 a 100. Cuanto más bajo, más descansa el cuerpo.' },
};
const flecha = (sube, c) => `<svg class="fle${sube ? '' : ' baja'}" width="10" height="9" viewBox="0 0 10 9" fill="${c}" stroke="${c}" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="M5 1.300L8.900 7.700H1.100z"/></svg>`;
const holgura = (lo, hi, a = 0) => { if (hi - lo >= a) return [lo, hi]; const q = Math.max(0, (lo + hi - a) / 2); return [q, q + a]; };
const fmt = (m, v) => v == null ? '–' : m.f ? m.f(v) : num(v, m.d);
const nivelEstres = v => v <= 25 ? ['Reposo', 'var(--azul)'] : v <= 50 ? ['Bajo', 'var(--teal)'] : v <= 75 ? ['Medio', 'var(--aviso)'] : ['Alto', 'var(--baja-t)'];

const ico = (p, w = 18, g = 2) => `<svg width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${g}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const I = {
  camara: '<path d="M4 8h3.500L9 5.500h6L16.500 8H20v11H4z"/><circle cx="12" cy="13" r="3.500"/>', persona: '<path d="M12 11.500a4 4 0 100-8 4 4 0 000 8zM4.500 20.500c0-4 3.300-6.500 7.500-6.500s7.500 2.500 7.500 6.500z"/>',
  casa: '<path d="M4 10.700L12 4l8 6.700V19a1.500 1.500 0 01-1.500 1.500h-3.700v-5.300H9.200v5.300H5.500A1.500 1.500 0 014 19z"/>', corazon: '<path d="M12 20.300C6.500 16.600 3.500 13.300 3.500 9.500A4.700 4.700 0 0112 6.800a4.700 4.700 0 018.500 2.700c0 3.800-3 7.100-8.500 10.800z"/>',
  libreta: '<rect x="5" y="3.500" width="14.500" height="17" rx="3"/><path d="M9 3.500v17M12.800 8.500h3M12.800 12h3"/>', barras: '<path d="M5 14v6M12 9v11M19 4v16"/>', lista: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  ajustes: '<path d="M4 8h8M18 8h2M4 16h2M12 16h8"/><circle cx="15" cy="8" r="2.700"/><circle cx="9" cy="16" r="2.700"/>', enlace: '<path d="M10 14a4 4 0 005.700 0l3-3A4 4 0 0013 5.300l-1 1M14 10a4 4 0 00-5.700 0l-3 3A4 4 0 0011 18.700l1-1"/>', tabla: '<rect x="4" y="4.500" width="16" height="15" rx="3"/><path d="M4 10h16M10 10v9.500"/>', duda: '<circle cx="12" cy="12" r="8.500"/><path d="M9.700 9.700a2.400 2.400 0 114 1.800c-.9.700-1.700 1.200-1.700 2.300M12 16.700v.1"/>',
  refresca: '<path d="M20 12a8 8 0 11-2.400-5.700M20 3.500V8h-4.500"/>', abajo: '<path d="M6 9.500l6 6 6-6"/>', lupa: '<circle cx="11" cy="11" r="6.500"/><path d="M16 16l4.500 4.500"/>', cal: '<rect x="4" y="5.500" width="16" height="14.500" rx="3"/><path d="M4 10h16M8.500 3v4M15.500 3v4"/>', pinza: '<path d="M5 9h14M5 15h14"/>', mas: '<path d="M12 6v12M6 12h12"/>', menos: '<path d="M6 12h12"/>', linea: '<path d="M4 16l5-6 4 4 7-8"/>',
  der: '<path d="M9 5l7 7-7 7"/>', izq: '<path d="M15 5l-7 7 7 7"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', ok: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', ojo: '<path d="M12 6v8M12 18v.1"/>',
  luna: '<path d="M20 14.5A8.5 8.5 0 019.500 4 8.500 8.500 0 1020 14.500z"/>', fuego: '<path d="M12 3c1 4 5.500 5.500 5.500 10.500a5.500 5.500 0 01-11 0C6.500 11 8 10 8.500 8c1.500.5 2 1.500 2.500 3 1-2 1.500-5 1-8z" fill="currentColor"/>',
  reloj: '<rect x="6.500" y="6.500" width="11" height="11" rx="3.500"/><path d="M9 6.500L9.700 3h4.600l.7 3.500M9 17.500l.7 3.500h4.600l.7-3.500"/>',
  pesas: '<path d="M7 7v10M4 9.500v5M17 7v10M20 9.500v5M7 12h10"/>', bici: '<circle cx="6" cy="16" r="3.500"/><circle cx="18" cy="16" r="3.500"/><path d="M6 16l4-7h5l3 7M10 9l3.500 7M14 6h2"/>',
  raqueta: '<ellipse cx="14.500" cy="9" rx="5" ry="6" transform="rotate(40 14.500 9)"/><path d="M10.500 13.500L4 20"/>', pie: '<circle cx="13" cy="4.500" r="1.500"/><path d="M9 21l2.500-6 1-6 3.500 3 3 1M12.500 9L9 11v3M11.500 15l3.500 2 1 4"/>', rayo: '<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>',
};
const iconoAct = t => /strength/.test(t) ? I.pesas : /rid|cycl|bik/.test(t) ? I.bici : /padd|pickle|tennis|squash|racket/.test(t) ? I.raqueta : /walk|run|hik/.test(t) ? I.pie : I.rayo;

/* ---------- Muelle: parte siempre del valor y la velocidad actuales, y se puede redirigir en cualquier momento ---------- */
function muelle(x, paso) {
  let v = 0, meta = x, k = 0, c = 0, id = 0, antes = 0, alAcabar = null;
  const cuadro = t => {
    let resto = Math.min((t - antes) / 1000, .25); antes = t;
    while (resto > 0) { const h = Math.min(resto, 1 / 240); v += (k * (meta - x) - c * v) * h; x += v * h; resto -= h; }
    if (Math.abs(meta - x) < m.eps && Math.abs(v) < m.eps * 20) { x = meta; v = 0; id = 0; paso(x); const f = alAcabar; alAcabar = null; f && f(); return; }
    paso(x); id = requestAnimationFrame(cuadro);
  };
  const m = {
    eps: .3, get x() { return x; }, get vivo() { return !!id; },
    parar() { cancelAnimationFrame(id); id = 0; v = 0; alAcabar = null; return x; },
    fijar(q) { m.parar(); x = q; paso(x); },
    ir(a, { vel, amort = 1, resp = .36, fin } = {}) {
      meta = a; alAcabar = fin || null; if (vel != null) v = vel;
      if (calma.matches) { cancelAnimationFrame(id); id = 0; x = a; v = 0; paso(x); fin && fin(); return; }
      k = (2 * Math.PI / resp) ** 2; c = 4 * Math.PI * amort / resp;
      if (!id) { antes = performance.now(); id = requestAnimationFrame(cuadro); }
    },
  };
  return m;
}
const proyectar = (v, d = .998) => v / 1000 * d / (1 - d);
const goma = (o, dim) => o * dim * .55 / (dim + .55 * Math.abs(o));
function rastro() { // velocidad del dedo en los últimos 100 ms, en px/s
  let h = [];
  return { pon(q, t) { h.push([q, t]); while (h.length > 2 && t - h[0][1] > 100) h.shift(); }, vel(t) { const a = h[0], b = h[h.length - 1]; return h.length < 2 || t - b[1] > 80 ? 0 : (b[0] - a[0]) / Math.max(b[1] - a[1], 1) * 1000; } };
}

/* ---------- Piezas ---------- */
const vuelta = f => [lim(f, 0, 1).toFixed(4), lim((f - .06) * 526, 0, 100).toFixed(1) + '%']; // cuánto se llena y cuánto se aclara la punta: un trazo muy corto no llega a cambiar de tono
const llenar = (a, f) => vuelta(f).forEach((v, i) => a.style.setProperty(i ? '--k' : '--f', v));
function aro(frac, tono, txt, suf = '', obj) {
  const f = lim(frac, 0, 1), [v, k] = vuelta(f);
  return `<span class="aro ${tono}" style="--f:${v};--k:${k}"><i></i>${obj ? `<i class="margen" style="--o1:${obj[0] / 21};--o2:${obj[1] / 21}"></i>` : ''}${f ? '<i class="lleno"><u></u></i>' : ''}${txt == null ? '' : `<b class="n"><span class="cifra">${txt}</span>${suf && txt !== '–' ? `<small>${suf}</small>` : ''}</b>`}</span>`;
}
const aroSueno = d => aro((d.sueno_rend || 0) / 100, 'sueno', num(d.sueno_rend), '%');
const aroRec = d => aro((d.recovery || 0) / 100, d.zona ? d.zona : 'sin', num(d.recovery), '%');
const TRIO = [d => aro((d.sueno_rend || 0) / 100, 'sueno'), d => aro((d.recovery || 0) / 100, d.zona || 'sin'), d => aro((d.strain || 0) / 21, 'strain', null, '', d.zona && ZONA[d.zona].obj)]; // en el orden de notas()
const dato = (k, n, v, suf, c, i = '') => `<button class="dato press" data-abrir="${k}" data-i="${i}"><b class="n" style="--c:${c}"><span class="cifra">${v}</span>${suf && v !== '–' ? `<small>${suf}</small>` : ''}${ico(I.der, 11, 3)}</b><span class="rot">${n}</span></button>`;
const trio = d => `<div class="diales"><div class="datos">${dato('recovery', 'Recuperación', num(d.recovery), '%', d.zona ? ZONA[d.zona].c : 'var(--tinta)', 1)}${dato('met:hrv', 'HRV', num(d.hrv), 'ms', 'var(--tinta)')}</div><button class="trio press" data-abrir="recovery" tabindex="-1" aria-hidden="true">${TRIO.map(f => f(d)).join('')}</button><div class="datos">${dato('strain', 'Strain', num(d.strain, 1), '', '#40b0f7', 2)}${dato('sueno', 'Sueño', num(d.sueno_rend), '%', '#a9cfe8', 0)}</div></div>`;
const aroStrain = d => aro((d.strain || 0) / 21, 'strain', num(d.strain, 1), '', d.zona && ZONA[d.zona].obj);
const centro = (d, k) => d.rangos[k] ? (d.rangos[k].lo + d.rangos[k].hi) / 2 : null;
const hora = s => s ? s.slice(11) : '–';
const seg = (id, ops, en) => `<div class="seg" role="group" data-seg="${id}" style="--de:${ops.length};--en:${en}"><i></i>${ops.map((o, i) => `<button aria-pressed="${i === en}" data-i="${i}">${o}</button>`).join('')}</div>`;

function resumen(d, vivo) {
  if (d.recovery == null) return ['Todavía sin recuperación', d.noches_base < D.min_noches ? `Hacen falta ${D.min_noches} noches con datos para calcularla. Llevas ${d.noches_base}.` : 'Esta noche no tiene datos suficientes.'];
  const z = ZONA[d.zona], hrv = centro(d, 'hrv'), rhr = centro(d, 'rhr'), mal = [], bien = [];
  if (d.hrv && hrv) (d.hrv < hrv * .93 ? mal : d.hrv > hrv * 1.05 ? bien : []).push(`HRV ${d.hrv < hrv ? 'baja' : 'alta'} (${num(d.hrv)} ms; tu media es ${num(hrv)})`);
  if (d.rhr && rhr) (d.rhr > rhr + 1.5 ? mal : d.rhr < rhr - 1.5 ? bien : []).push(`pulso en reposo ${d.rhr > rhr ? 'alto' : 'bajo'} (${num(d.rhr)})`);
  if (d.sueno_rend != null) (d.sueno_rend < 78 ? mal : d.sueno_rend >= 90 ? bien : []).push(d.sueno_rend < 78 ? `poco sueño (${hmL(d.sueno_h)} de ${hmL(d.sueno_necesario_h)})` : 'sueño suficiente');
  if (d.rangos.resp && d.rangos.resp.estado === 'alto') mal.push('respiración más alta de lo normal');
  const lista = a => a.join(a.length > 2 ? ', ' : ' y ').replace(/, ([^,]*)$/, ' y $1');
  const p1 = [bien.length && `A favor: ${lista(bien)}.`, mal.length && `En contra: ${lista(mal)}.`].filter(Boolean).join(' ') || 'Todas tus señales están cerca de lo normal.';
  const s = d.strain, [lo, hi] = z.obj;
  const p2 = s == null ? '' : vivo ? `Strain recomendado hoy: ${z.o}. Llevas ${num(s, 1)}${s > hi ? ', ya por encima.' : s >= lo && lo ? ', ya estás dentro.' : '.'}`
    : abierto(d) ? `Hasta las ${uh} llevabas strain ${num(s, 1)}. Lo recomendado era ${z.o}.`
    : `Cerraste con strain ${num(s, 1)}, ${s > hi ? 'por encima de' : s < lo ? 'por debajo de' : 'dentro de'} lo recomendado (${z.o}).`;
  return [z.t, p1, p2];
}
const tend = (m, d, k) => { // valor de hoy frente a tu media de los 30 días anteriores
  const i = dias.indexOf(d), b = media(dias.slice(Math.max(0, i - 30), i).map(m.v).filter(x => x != null)), v = m.v(d);
  if (b == null || v == null) return ['', '–'];
  if (m.parcial && abierto(d)) return ['', fmt(m, b)]; // el día no ha acabado: comparar con días enteros engañaría
  const dif = (v - b) / b, plano = Math.abs(dif) < .03;
  const c = plano || !m.mejor ? 'var(--tinta2)' : dif * m.mejor > 0 ? 'var(--teal)' : 'var(--aviso)';
  return [plano ? '' : flecha(dif > 0, c), fmt(m, b)];
};
function chispa(m, i) {
  const a = dias.slice(Math.max(0, i - 13), i + 1).map(m.v), q = a.filter(x => x != null);
  if (q.length < 2) return '<span class="chispa"></span>';
  const [lo, hi] = holgura(Math.min(...q), Math.max(...q), m.amp), X = j => 3 + 76 * j / (a.length - 1), Y = v => 25 - 20 * (v - lo) / (hi - lo || 1);
  let p = '', ab = 0, u; a.forEach((v, j) => { if (v == null) { ab = 0; return; } p += `${ab ? 'L' : 'M'}${X(j).toFixed(1)} ${Y(v).toFixed(1)}`; ab = 1; u = j; });
  return `<svg class="chispa" width="82" height="30" viewBox="0 0 82 30" aria-hidden="true"><path d="${p}" fill="none" stroke="${m.c}" stroke-width="1.800" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${X(u)}" cy="${Y(a[u])}" r="3" fill="#fff"/></svg>`;
}
const PLAN = [['Al máximo', 1], ['Rendir', .85], ['Ir tirando', .7]];
// Lo que eliges en «Sueño de esta noche»: `despertar` en minutos (null: tu hora habitual), `plan` y cuándo lo cambiaste. Se queda hasta que lo cambies y va con el diario, para que el widget diga lo mismo
const ajustado = a => a && a.t > 0 && a.plan in PLAN && (a.despertar === null || a.despertar >= 0 && a.despertar < 1440) ? { t: a.t, despertar: a.despertar, plan: a.plan } : null;
let ajustes = ajustado(leer('ajustes')) || { t: leer('plan') == null ? 0 : 1, despertar: null, plan: leer('plan', 1) }, subida;
function ajustar(o) { ajustes = { ...ajustes, ...o, t: Date.now() }; guardar('ajustes', ajustes); pintarNoche(); clearTimeout(subida); subida = setTimeout(llevarDiario, 800); } // varios toques seguidos, una sola subida
const SEMANA = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados', 'domingos'];
const despierto = media(dias.map(d => d.despierto_h).filter(x => x != null)) || .25;
function noche(d) {
  const w = d.despertar_manana; if (!w) return '';
  const h = d.sueno_manana_h * PLAN[ajustes.plan][1], a = ajustes.despertar ?? w.min;
  return `<div class="carta" id="noche"><button class="cab press toque" style="width:100%" data-abrir="sueno"><span class="rot">Sueño de esta noche</span>${ico(I.der, 16)}</button>
    <div class="noche"><div><div class="n">${reloj(a - (h + despierto) * 60)}</div><span class="sub">Acuéstate</span></div><hr><div><div class="paso"><button class="toque" data-desp="-15" aria-label="Despertar 15 minutos antes">${ico(I.menos, 14, 2.6)}</button><span class="n" aria-live="polite">${reloj(a)}</span><button class="toque" data-desp="15" aria-label="Despertar 15 minutos después">${ico(I.mas, 14, 2.6)}</button></div><span class="sub">${ajustes.despertar != null ? 'Elegida por ti' : w.dia == null ? 'Tu hora habitual' : `Tu hora de los ${SEMANA[w.dia]}`}</span></div></div>
    ${seg('plan', PLAN.map(p => p[0]), ajustes.plan)}<p class="sub" style="margin-top:.7rem">${hmL(h)} de sueño, el ${PLAN[ajustes.plan][1] * 100} % de lo que necesitas.${ajustes.despertar != null ? ` <button class="volver toque" data-desp="0">Volver a las ${reloj(w.min)}</button>` : ''}</p></div>`;
}
const VITALES = ['hrv', 'rhr', 'resp', 'spo2'];

function pagina(i) {
  const d = dias[i], vivo = d.fecha === HOY, el = document.createElement('div');
  el.className = 'pagina'; el.dataset.i = i;
  const av = [];
  if (D.simulado) av.push('Datos simulados: ningún número es tuyo.');
  if (vivo && d.sueno_h == null) av.push(`Aún no hay sueño de esta noche. Sincroniza el reloj con Garmin Connect y ${RED ? 'actualiza' : 'vuelve a ejecutar whoop.sh'}.`);
  if (d.recovery != null && d.sin_hrv) av.push('Esta noche no tiene HRV, así que la recuperación usa solo pulso en reposo y sueño.');
  if (d.recovery != null && d.calibrando) av.push(`Calibrando tu línea base: ${d.noches_base} de ${D.noches_calibrado} noches.`);
  const vit = VITALES.filter(k => d.rangos[k]), fuera = vit.filter(k => d.rangos[k].estado !== 'normal');
  const cs = !vit.length ? 'var(--tinta2)' : fuera.length ? 'var(--aviso)' : 'var(--teal)';
  const [et, ec] = d.estres == null ? ['Sin datos', 'var(--tinta2)'] : nivelEstres(d.estres);
  const [t, ...ps] = resumen(d, vivo);
  const filaSueno = d.sueno_h == null ? '' : `<button class="act press" data-abrir="sueno" aria-label="Sueño: ${hmL(d.sueno_h)}, de ${hora(d.dormir)} a ${hora(d.despertar)}"><span class="placa n" style="--c:#56788f">${ico(I.luna)}${hm(d.sueno_h)}</span><span class="rot">Sueño</span><span class="horas n">${hora(d.dormir)}<br>${hora(d.despertar)}</span></button>`;
  const acts = d.actividades.map(a => { const [h, m] = (a.hora || '0:0').split(':').map(Number);
    return `<button class="act press" data-abrir="strain" aria-label="${esc(a.nombre)}: strain ${num(a.strain, 1)}${a.hora ? `, a las ${a.hora}, ${num(a.min)} minutos` : ''}"><span class="placa n" style="--c:#0077bd">${ico(iconoAct(a.tipo || ''))}${num(a.strain, 1)}</span><span class="rot">${esc(a.nombre)}</span><span class="horas n">${a.hora || '–'}<br>${a.hora ? reloj(h * 60 + m + a.min) : ''}</span></button>`; }).join('');
  const parte = (p, h) => `<div class="parte" data-p="${p}">${h}</div>`, esta = vivo || (d.fecha === AYER && i === dias.length - 1 && new Date().getHours() < 5) ? noche(d) : '';
  el.innerHTML = parte('inicio', `<h1 class="solo">Inicio</h1>
    ${trio(d)}
    <div>${av.map(a => `<div class="aviso">${a}</div>`).join('')}</div>
    ${tarjetaHoy(d, vivo, t, ps)}
    <div class="rejilla"><div class="carta"><h2 class="rot">Actividades</h2><div class="acts">${filaSueno + acts || '<p class="sub">Nada registrado este día.</p>'}</div></div>${esta}</div>`)
  + parte('salud', `<h1>Salud</h1><p>Tus señales, comparadas con lo normal en ti.</p>
    <div class="duo">
      <button class="carta press" data-abrir="salud" aria-label="Monitor de salud: ${!vit.length ? 'sin rango aún' : `${vit.length - fuera.length} de ${vit.length} métricas en rango`}"><span class="cab"><span class="rot">Monitor <br class="corte">de salud</span>${ico(I.der, 16)}</span><span class="mini" style="--c:${cs}"><span class="chapa">${ico(!vit.length ? I.menos : fuera.length ? I.ojo : I.ok, 18, 3)}</span><span><span class="rot">${!vit.length ? 'Sin rango aún' : fuera.length ? 'Fuera de rango' : 'En rango'}</span><br><span class="sub">${vit.length ? `${vit.length - fuera.length}/${vit.length} métricas` : 'Faltan noches'}</span></span></span></button>
      <button class="carta press" data-abrir="estres" aria-label="Monitor de estrés: ${et}, ${num(d.estres)}, ${vivo ? 'hasta ahora' : abierto(d) ? `hasta las ${uh}` : 'media del día'}"><span class="cab"><span class="rot">Monitor <br class="corte">de estrés</span>${ico(I.der, 16)}</span><span class="mini" style="--c:${ec}"><span class="chapa n">${num(d.estres)}</span><span><span class="rot">${et}</span><br><span class="sub">${vivo ? 'Hasta ahora' : abierto(d) ? `Hasta las ${uh}` : 'Media del día'}</span></span></span></button>
    </div>
    <div class="tit2"><h2>Mi panel</h2><button data-abrir="editar">Editar</button></div><div class="carta filas">${visibles().map(k => { const m = MET[k], [f, b] = tend(m, d, k);
        return `<button class="fila press" data-abrir="${k === 'estres' ? 'estres' : 'met:' + k}" aria-label="${m.t}: ${fmt(m, m.v(d))} ${m.u}. Tu media: ${b}"><span class="rot">${m.t}</span>${chispa(m, i)}<span class="val"><span class="n" style="color:var(--tinta)">${f}${fmt(m, m.v(d))} <small>${m.u}</small></span><span>${b === '–' ? b : `media ${b}`}</span></span>${ico(I.der, 14)}</button>`; }).join('')}</div>
    <p class="sub" style="margin:.6rem 0 0;font-size:.8125rem">Debajo de cada valor, tu media de los 30 días anteriores.</p>`)
  + parte('diario', `<h1>Diario</h1><p>Anota lo que haces y descubre qué te ayuda a recuperarte.</p><div class="rejilla">${i ? diarioHtml(i) : '<div class="carta"><p class="sub">Es tu primer día con datos: el diario empieza en el siguiente.</p></div>'}${tarjetaHabitos()}</div>`)
  + parte('progreso', `<h1>Progreso</h1><p>Cómo vas esta semana y este mes.</p>${seg('rev', REV.map(p => p[0]), rev)}<div class="rejilla"><div class="rejilla repaso" style="display:contents">${repaso(i)}</div>${tarjetaForma()}</div>`);
  return el;
}

/* ---------- Días: se arrastran 1:1, conservan el impulso y se pueden agarrar en pleno movimiento ---------- */
const cinta = $('dias'), pags = new Map();
let sel = Math.max(0, dias.findLastIndex(d => d.recovery != null || d.sueno_h != null)), ancho = 1;
if (dias[dias.length - 1].fecha === HOY && new Date().getHours() >= 12) sel = dias.length - 1;
const ULTIMO = sel; // el día que toca enseñar al abrir
let sitio = null; try { sitio = JSON.parse(sessionStorage.getItem(PRE + 'sitio')); sessionStorage.removeItem(PRE + 'sitio'); } catch {} // dónde estabas antes de actualizar
if (sitio && sitio.hoy === HOY && !(sitio.ult && sitio.f !== dias[ULTIMO].fecha) && dias.some(d => d.fecha === sitio.f)) sel = dias.findIndex(d => d.fecha === sitio.f); else sitio = null;
const notas = d => [d.sueno_rend, d.recovery, d.strain];
const pos = muelle(sel, p => { colocar(p); });
pos.eps = .0005;
function poner(i) { if (i < 0 || i >= dias.length || pags.has(i)) return; const e = pagina(i); pags.set(i, e); cinta.append(e); }
function colocar(p) {
  const c = lim(Math.round(p), 0, dias.length - 1);
  if (c !== sel) { sel = c; rotular(); }
  [c, Math.floor(p), Math.ceil(p)].forEach(poner);
  for (const [i, e] of pags) {
    if (Math.abs(i - p) > 1.6 && Math.abs(i - c) > 1) { e.remove(); pags.delete(i); continue; }
    e.classList.toggle('vecina', i !== c); e.inert = i !== c;
    const x = (i - p) * ancho; e.style.transform = x ? `translate3d(${x.toFixed(2)}px,0,0)` : ''; e.style.visibility = Math.abs(i - p) < 1 ? '' : 'hidden';
  }
}
const vecinos = () => (window.requestIdleCallback || (f => setTimeout(f, 60)))(() => { if (!pos.vivo) { poner(sel - 1); poner(sel + 1); colocar(pos.x); } });
function rotular() {
  const f = dias[sel].fecha;
  $('fecha').innerHTML = `<span>${f === HOY ? 'Hoy' : f === AYER ? 'Ayer' : dt.pildora(f).replace(/[,.]/g, '')}</span>${ico(I.abajo, 12, 3)}`; // la flecha avisa de que se abre
  $('fecha').setAttribute('aria-label', `${dt.larga(f)}. Abrir calendario y buscador`); $('voz').textContent = dt.larga(f);
  $('antes').disabled = !sel; $('despues').disabled = sel === dias.length - 1;
  const d = dias[sel], m = (f, c, t) => `<span><svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke-width="4" aria-hidden="true"><circle cx="10" cy="10" r="8" style="stroke:${c === 'none' ? 'var(--pista)' : `color-mix(in srgb,${c} 28%,transparent)`}"/><circle cx="10" cy="10" r="8" stroke="${c}" transform="rotate(-90 10 10)" stroke-dasharray="${50.27 * lim(f || 0, 0, 1)} 51"/></svg>${t}</span>`;
  $('mini').innerHTML = m(d.sueno_rend / 100, 'var(--sueno)', num(d.sueno_rend)) + m(d.recovery / 100, d.zona ? ZONA[d.zona].c : 'none', num(d.recovery)) + m(d.strain / 21, 'var(--strain)', num(d.strain, 1));
  $('mini').setAttribute('aria-label', `Sueño ${num(d.sueno_rend)}, recuperación ${num(d.recovery)}, strain ${num(d.strain, 1)}. Volver arriba`); avisarSalud(d);
}
let destino = sel;
const irA = (i, o = {}) => { destino = lim(i, 0, dias.length - 1); pos.ir(destino, { fin: vecinos, ...o }); };
// Un salto largo entra desde el día de al lado: no hace pasar por delante todos los del medio.
const saltarA = i => { const s = Math.sign(i - pos.x); if (Math.abs(i - pos.x) > 1.5) pos.fijar(i - s); scrollTo({ top: 0, behavior: calma.matches ? 'auto' : 'smooth' }); irA(i); };
function rehacer() { pags.forEach(e => e.remove()); pags.clear(); colocar(pos.x); vecinos(); }
$('antes').onclick = () => irA(destino - 1); $('despues').onclick = () => irA(destino + 1);

let g = null, tragar = false;
cinta.addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse' || g) return;
  tragar = false; g = { id: e.pointerId, x: e.clientX, y: e.clientY, p: pos.x, ok: false, r: rastro() };
  if (pos.vivo) { g.p = pos.parar(); g.ok = tragar = true; cinta.setPointerCapture(e.pointerId); } // agarrado en movimiento
  g.r.pon(e.clientX, e.timeStamp);
});
cinta.addEventListener('pointermove', e => {
  if (!g || e.pointerId !== g.id) return;
  let dx = e.clientX - g.x; const dy = e.clientY - g.y;
  if (!g.ok) {
    if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) { g = null; return; }
    if (Math.abs(dx) < 10) return;
    g.ok = tragar = true; g.x = e.clientX; dx = 0; cinta.setPointerCapture(e.pointerId);
  }
  g.r.pon(e.clientX, e.timeStamp);
  let p = g.p - dx / ancho; const fin = dias.length - 1;
  if (p < 0) p = goma(p, 1); else if (p > fin) p = fin + goma(p - fin, 1);
  pos.fijar(p);
});
const soltar = e => {
  if (!g || e.pointerId !== g.id) return;
  const { ok, r, p } = g; g = null; if (!ok) return;
  const v = e.type === 'pointercancel' ? 0 : -r.vel(e.timeStamp) / ancho, base = Math.round(p);
  irA(lim(Math.round(pos.x + proyectar(v)), base - 1, base + 1), { vel: v, amort: Math.abs(v) > .6 ? .86 : 1, resp: .38 });
};
cinta.addEventListener('pointerup', soltar); cinta.addEventListener('pointercancel', soltar);
// Trackpad: dos dedos en horizontal. Al pasar de día se ignora la inercia que macOS sigue enviando.
let rueda = 0, base0 = 0, hecho = false, pausa = 0;
cinta.addEventListener('wheel', e => {
  if (!rueda && !hecho && Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
  e.preventDefault(); clearTimeout(pausa);
  pausa = setTimeout(() => { if (!hecho && rueda) irA(base0); rueda = 0; hecho = false; }, 110);
  if (hecho) return;
  if (!rueda) { pos.parar(); base0 = destino; }
  rueda += e.deltaX || .01; const p = base0 + rueda / ancho, fin = dias.length - 1;
  if (Math.abs(rueda) > 110 && p > 0 && p < fin) { hecho = true; irA(base0 + Math.sign(rueda), { vel: Math.sign(rueda) * 1.5, resp: .4 }); return; }
  pos.fijar(p < 0 ? goma(p, 1) : p > fin ? fin + goma(p - fin, 1) : p);
}, { passive: false });
addEventListener('click', e => { if (tragar && cinta.contains(e.target)) { e.stopPropagation(); e.preventDefault(); } tragar = false; }, true);

/* ---------- Gráficas: el dedo o el ratón mueve la lectura; con teclado, las flechas ---------- */
function grafica(caja, { n, alto = 180, min, max, ticks, fmtY = num, etX, dibujar, lectura, en, aria, der = 4 }) {
  const W = Math.max(260, caja.clientWidth), izq = 30, aba = 22, arr = 8, paso = (W - izq - der) / n;
  const X = i => izq + paso * (i + .5), Y = v => alto - aba - (lim(v, min, max) - min) / (max - min) * (alto - arr - aba);
  caja.innerHTML = `<div class="lectura" aria-live="polite"></div><svg viewBox="0 0 ${W} ${alto}" height="${alto}" tabindex="0" role="img" aria-label="${aria}. Usa las flechas para recorrerla.">
    ${ticks.map(t => `<line x1="${izq}" x2="${W - der}" y1="${Y(t)}" y2="${Y(t)}" stroke="var(--linea)"/><text x="${izq - 7}" y="${Y(t) + 4}" text-anchor="end">${fmtY(t)}</text>`).join('')}
    <rect class="cursor" y="${arr}" height="${alto - arr - aba}" width="${Math.max(paso, 3)}" rx="3"/>${dibujar(X, Y, paso)}
    ${Array.from({ length: n }, (_, i) => etX(i)).map((t, i) => t ? `<text x="${lim(X(i), izq + 10, W - t.length * 3.6)}" y="${alto - 5}" text-anchor="middle">${t}</text>` : '').join('')}</svg>`;
  const svg = caja.querySelector('svg'), cur = svg.querySelector('.cursor'), lec = caja.querySelector('.lectura'); let act = -1;
  const ver = i => { i = lim(i, 0, n - 1); if (i === act) return; act = i; cur.setAttribute('x', X(i) - Math.max(paso, 3) / 2); const [v, t, r = ''] = lectura(i); lec.innerHTML = `<span class="n">${v}</span><span class="sub">${t}</span><span class="sub">${r}</span>`; };
  const mover = e => { const b = svg.getBoundingClientRect(); ver(Math.floor(((e.clientX - b.left) / b.width * W - izq) / paso)); };
  let ini = null, lee = false; // con el dedo: en horizontal lee, en vertical desplaza la ficha sin tocar la lectura
  svg.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') return mover(e); ini = e; lee = false; });
  svg.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') return mover(e); if (!ini) return; if (!lee && Math.abs(e.clientX - ini.clientX) > 6) { lee = true; svg.setPointerCapture(e.pointerId); } if (lee) mover(e); });
  svg.addEventListener('pointerup', e => { if (ini && !lee && Math.abs(e.clientY - ini.clientY) < 10) mover(e); ini = null; }); svg.addEventListener('pointercancel', () => { ini = null; });
  svg.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') ver(en); });
  svg.addEventListener('keydown', e => { const q = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (q) { e.preventDefault(); e.stopPropagation(); ver(act + q); } });
  ver(en);
}
const col = (x, y0, y, w, c) => { const h = y0 - y, r = Math.min(4, h, w / 2); return h <= 0 ? '' : `<path d="M${x - w / 2} ${y0}V${y + r}q0 ${-r} ${r} ${-r}h${w - 2 * r}q${r} 0 ${r} ${r}V${y0}Z" fill="${c}"/>`; };
const traza = (a, X, Y) => { let p = '', ab = 0; a.forEach((v, i) => { if (v == null) { ab = 0; return; } p += `${ab ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`; ab = 1; }); return p; };
const escala = (lo, hi) => { const s = [1, 2, 5, 10, 20, 50].find(q => (hi - lo) / q <= 4) || 100, a = Math.floor(lo / s) * s, b = Math.max(Math.ceil(hi / s) * s, a + s); return [a, b, Array.from({ length: Math.round((b - a) / s) + 1 }, (_, i) => a + i * s)]; };

const PER = [['Semana', 7], ['Mes', 30], ['2 meses', 60]]; let per = 1;
function tendencia(caja, k, i) {
  const fin = Math.max(i, Math.min(PER[per][1], dias.length) - 1), v = dias.slice(Math.max(0, fin - PER[per][1] + 1), fin + 1), n = v.length, en = v.indexOf(dias[i]);
  const salto = n <= 7 ? 1 : Math.ceil(n / 5), etX = j => (n - 1 - j) % salto ? '' : n <= 7 ? dt.pildora(v[j].fecha).replace(/[,.]/g, '').split(' ').slice(0, 2).join(' ') : dt.corta(v[j].fecha);
  const w = p => lim(p - 2, 2, 22), base = { n, etX, en };
  const med = (f, q) => { const m = media(v.map(q).filter(x => x != null)); return m == null ? '' : `Media ${f(m)}`; };
  if (k === 'recovery') return grafica(caja, { ...base, min: 0, max: 100, ticks: [0, 34, 67, 100], aria: 'Recuperación por día', dibujar: (X, Y, p) => v.map((d, j) => d.recovery == null ? '' : col(X(j), Y(0), Y(d.recovery), w(p), ZONA[d.zona].c)).join(''), lectura: j => [v[j].recovery == null ? '–' : v[j].recovery + ' %', dt.larga(v[j].fecha), med(x => num(x) + ' %', d => d.recovery)] });
  if (k === 'strain') return grafica(caja, { ...base, min: 0, max: 21, ticks: [0, 7, 14, 21], aria: 'Strain por día', dibujar: (X, Y, p) => v.map((d, j) => d.strain == null ? '' : col(X(j), Y(0), Y(d.strain), w(p), 'var(--strain)')).join(''), lectura: j => [num(v[j].strain, 1), dt.larga(v[j].fecha), med(x => num(x, 1), d => d.strain)] });
  if (k === 'sueno') { const mx = Math.ceil(Math.max(10, ...v.map(d => Math.max(d.sueno_h || 0, d.sueno_necesario_h))) / 2) * 2;
    return grafica(caja, { ...base, min: 0, max: mx, ticks: [0, mx / 2, mx], fmtY: t => t + ' h', aria: 'Horas dormidas y necesarias por día', dibujar: (X, Y, p) => v.map((d, j) => (d.sueno_h == null ? '' : col(X(j), Y(0), Y(d.sueno_h), w(p), 'var(--sueno)')) + `<rect x="${X(j) - w(p) / 2 - .5}" y="${Y(d.sueno_necesario_h) - 1}" width="${w(p) + 1}" height="2" fill="#fff"/>`).join(''), lectura: j => [hm(v[j].sueno_h), `de ${hm(v[j].sueno_necesario_h)} · ${dt.corta(v[j].fecha)}`, med(hm, d => d.sueno_h)] }); }
  const m = MET[k], a = v.map(m.v), rs = v.map(d => d.rangos[k]), q = [...a.filter(x => x != null), ...rs.filter(Boolean).flatMap(r => [r.lo, r.hi])];
  if (!q.length) { caja.innerHTML = '<p class="sub">Sin datos en este periodo.</p>'; return; }
  const [min, max, ticks] = escala(...holgura(Math.min(...q), Math.max(...q), m.amp));
  grafica(caja, { ...base, min, max, ticks, der: 8, aria: `${m.t} por día`, lectura: j => [`${fmt(m, a[j])}${a[j] == null ? '' : ' ' + m.u}`, dt.larga(v[j].fecha), med(x => fmt(m, x), m.v)],
    dibujar: (X, Y) => { let b = '', tr = []; const echar = () => { if (tr.length > 1) b += `<path d="M${tr.map(j => `${X(j)} ${Y(rs[j].hi)}`).join('L')}L${tr.reverse().map(j => `${X(j)} ${Y(rs[j].lo)}`).join('L')}Z" fill="rgba(255,255,255,.07)"/>`; tr = []; };
      rs.forEach((r, j) => r ? tr.push(j) : echar()); echar();
      return b + `<path d="${traza(a, X, Y)}" fill="none" stroke="${m.c}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>` + (n <= 30 ? a.map((x, j) => x == null ? '' : `<circle cx="${X(j)}" cy="${Y(x)}" r="${j === en ? 4.5 : 2.5}" fill="${j === en ? '#fff' : m.c}"/>`).join('') : a[en] == null ? '' : `<circle cx="${X(en)}" cy="${Y(a[en])}" r="4.5" fill="#fff"/>`); } });
}
const secTend = `<section><h3 class="rot">Tendencia</h3>${seg('per', PER.map(p => p[0]), 1)}<div class="graf" data-g="tend"></div>`;
const barra = (t, frac, c, v) => `<div><span>${t}</span><span class="p"><i style="width:${lim(frac, 0, 1) * 100}%;--c:${c}"></i></span><span class="n">${v}</span></div>`;

function curva(caja, a, { min, max, ticks, c, u, cada, bandas = '' }) {
  const n = a.length; let u0 = a.findLastIndex(x => x != null);
  if (u0 < 0) { caja.innerHTML = '<p class="sub">Sin lecturas este día.</p>'; return; }
  grafica(caja, { n, min, max, ticks, en: u0, alto: 170, aria: 'Evolución durante el día', etX: i => i * cada % 360 ? '' : reloj(i * cada),
    dibujar: (X, Y, p) => (typeof bandas === 'function' ? bandas(X, Y, p) : '') + `<path d="${traza(a, X, Y)}" fill="none" stroke="${c}" stroke-width="1.800" stroke-linejoin="round" stroke-linecap="round"/>`,
    lectura: i => [a[i] == null ? '–' : `${a[i]} ${u}`, reloj(i * cada)] });
}
const FASE = { 3: ['Despierto', '#c98500'], 2: ['REM', '#9d6bea'], 1: ['Ligero', '#1f9bb8'], 0: ['Profundo', '#d55181'] };
function hipnograma(d) {
  const f = d.fases || []; if (!f.length) return '';
  const fin = f[f.length - 1][1], W = Math.max(280, $('cont').clientWidth - 32), X = m => 72 + (W - 72) * m / fin, orden = [3, 2, 1, 0], ini = d.dormir ? +d.dormir.slice(11, 13) * 60 + +d.dormir.slice(14) : 0;
  let p = ''; f.forEach(([a, b, k], j) => { const y = orden.indexOf(k) * 30 + 6; if (j) { const y0 = orden.indexOf(f[j - 1][2]) * 30 + 6; p += `<line x1="${X(a)}" x2="${X(a)}" y1="${Math.min(y, y0) + 9}" y2="${Math.max(y, y0) + 9}" stroke="rgba(255,255,255,.18)"/>`; } });
  f.forEach(([a, b, k]) => { p += `<rect x="${X(a)}" y="${orden.indexOf(k) * 30 + 6}" width="${Math.max(X(b) - X(a), 1.5)}" height="18" rx="2.500" fill="${FASE[k][1]}"/>`; });
  return `<section><h3 class="rot">Fases del sueño</h3><div class="graf"><svg viewBox="0 0 ${W} 146" height="146" role="img" aria-label="Fases del sueño a lo largo de la noche">${orden.map((k, j) => `<text x="0" y="${j * 30 + 19}">${FASE[k][0]}</text>`).join('')}${p}<text x="72" y="142">${reloj(ini)}</text><text x="${W}" y="142" text-anchor="end">${reloj(ini + fin)}</text></svg></div>
    <div class="barras" style="margin-top:1rem">${[['Despierto', d.despierto_h, 3], ['REM', d.rem_h, 2], ['Ligero', d.ligero_h, 1], ['Profundo', d.profundo_h, 0]].map(([t, h, k]) => barra(t, (h || 0) / (fin / 60), FASE[k][1], hm(h || 0))).join('')}</div></section>`;
}

/* ---------- Contenido de cada ficha ---------- */
const FICHA = {
  recovery: d => { const [t, ...p] = resumen(d, d.fecha === HOY), f = (k, et, v, b, bien, u) => b == null || v == null ? '' : `<div class="rango cab"><span><span class="rot">${et}</span><br><span class="sub">Tu media: ${b}</span></span><span style="text-align:right"><span class="n">${v} <small class="sub">${u}</small></span><br><span class="sub" style="color:${bien > 0 ? 'var(--teal)' : bien < 0 ? 'var(--aviso)' : 'var(--tinta2)'}">${bien > 0 ? 'A favor' : bien < 0 ? 'En contra' : 'Normal'}</span></span></div>`;
    const cmp = (v, b, m) => v == null || b == null ? 0 : v > b * (1 + m) ? 1 : v < b * (1 - m) ? -1 : 0, h = centro(d, 'hrv'), r = centro(d, 'rhr'), q = centro(d, 'resp');
    return { t: 'Recuperación', h: `<div class="heroe">${aroRec(d)}<div><h3>${t}</h3>${p.filter(Boolean).map(x => `<p class="sub">${x}</p>`).join('')}</div></div>
      ${cascada(d)}<section><h3 class="rot">Tus señales</h3><div class="carta" style="padding-block:.1rem">${f('hrv', 'HRV nocturna', num(d.hrv), h && num(h), cmp(d.hrv, h, .05), 'ms')}${f('rhr', 'Pulso en reposo', num(d.rhr), r && num(r), -cmp(d.rhr, r, .03), 'lpm')}${f('s', 'Rendimiento del sueño', num(d.sueno_rend), num(media(dias.slice(Math.max(0, sel - 30), sel).map(x => x.sueno_rend).filter(x => x != null))), d.sueno_rend >= 85 ? 1 : d.sueno_rend < 78 ? -1 : 0, '%')}${f('resp', 'Respiración', num(d.resp, 1), q && num(q, 1), d.rangos.resp && d.rangos.resp.estado === 'alto' ? -1 : 0, 'rpm')}</div></section>${secTend}<div class="leyenda"><span><i style="--c:var(--alta)"></i>67–100 alta</span><span><i style="--c:var(--media)"></i>34–66 media</span><span><i style="--c:var(--baja)"></i>0–33 baja</span></div></section>`, g: 'recovery' }; },
  strain: d => { const z = d.zona && ZONA[d.zona], mx = Math.max(...d.zonas, 1);
    return { t: 'Strain', h: `<div class="heroe">${aroStrain(d)}<div>${z ? `<h3>Recomendado: ${z.o}</h3><p class="sub">La zona clara del anillo marca ese margen, según tu recuperación de ${d.recovery} %.</p>` : '<p class="sub">Sin recuperación este día, no hay strain recomendado.</p>'}</div></div>
      ${d.fecha === HOY ? simulador(d) : ''}<section><h3 class="rot">Pulso durante el día</h3><div class="graf" data-g="pulso"></div>${d.actividades.length ? '<div class="leyenda"><span><i style="--c:rgba(0,147,231,.45)"></i>Actividad</span></div>' : ''}</section>
      <section><h3 class="rot">Tiempo en cada zona</h3><div class="barras">${[4, 3, 2, 1, 0].map(j => barra(`Zona ${j + 1} <span class="sub">${50 + j * 10}–${60 + j * 10} %</span>`, d.zonas[j] / mx, 'var(--strain)', hm(d.zonas[j] / 60))).join('')}</div><p class="sub" style="margin-top:.7rem">Porcentaje de tu frecuencia máxima (${num(D.fc_max)} lpm).</p></section>
      ${d.actividades.length ? `<section><h3 class="rot">Actividades</h3><div class="carta filas acts">${d.actividades.map(a => `<div class="act"><span class="placa n" style="--c:#0077bd">${ico(iconoAct(a.tipo || ''))}${num(a.strain, 1)}</span><span><span class="rot">${esc(a.nombre)}</span><span class="sub">${a.min} min${a.fc_media ? ` · media ${num(a.fc_media)}` : ''}${a.fc_max ? ` · máx. ${num(a.fc_max)} lpm` : ''}</span></span><span class="horas n">${a.hora || '–'}</span></div>`).join('')}</div></section>` : ''}${secTend}</section>`, g: 'strain', al: () => simularSi(d) }; },
  sueno: d => { const s = d.sueno_desglose, mx = d.sueno_necesario_h + s.siesta;
    return { t: 'Sueño', h: `<div class="heroe">${aroSueno(d)}<div>${d.sueno_h == null ? '<p class="sub">Sin sueño registrado.</p>' : `<h3>${hmL(d.sueno_h)} de ${hmL(d.sueno_necesario_h)}</h3><p class="sub">Dormiste de ${hora(d.dormir)} a ${hora(d.despertar)}.</p>`}</div></div>
      ${calidad(d)}<section><h3 class="rot">De dónde sale lo que necesitabas</h3><div class="barras">${barra('Base', s.base / mx, 'var(--neutra)', hm(s.base))}${barra('Deuda de sueño', s.deuda / mx, 'var(--neutra)', '+' + hm(s.deuda))}${barra('Strain de ayer', s.strain / mx, 'var(--neutra)', '+' + hm(s.strain))}${s.siesta ? barra('Siestas', s.siesta / mx, 'var(--sueno)', '−' + hm(s.siesta)) : ''}</div></section>${hipnograma(d)}${secTend}<div class="leyenda"><span><i style="--c:var(--sueno)"></i>Dormidas</span><span><i class="raya" style="--c:#fff"></i>Necesarias</span></div></section>`, g: 'sueno' }; },
  salud: d => ({ t: 'Monitor de salud', h: `<div class="carta" style="padding-block:.1rem">${[['hrv', 'HRV nocturna', 'ms', 0], ['rhr', 'Pulso en reposo', 'lpm', 0], ['resp', 'Respiración', 'rpm', 1], ['spo2', 'Oxígeno en sangre', '%', 0]].map(([k, t, u, dec]) => { const r = d.rangos[k], v = d[k];
      return `<div class="rango"><div class="cab"><span class="rot">${t}</span><span class="n">${num(v, dec)} <small class="sub">${u}</small></span></div>${r && v != null ? `<div class="p"><i></i><b style="left:${lim(25 + 50 * (v - r.lo) / (r.hi - r.lo), 3, 97)}%"></b></div><span class="sub">${{ normal: 'Dentro de tu rango', alto: flecha(1, 'var(--aviso)') + 'Por encima de tu rango', bajo: flecha(0, 'var(--aviso)') + 'Por debajo de tu rango' }[r.estado]} (${num(r.lo, dec)}–${num(k === 'spo2' ? Math.min(r.hi, 100) : r.hi, dec)})</span>` : `<span class="sub">${dias.some(x => x[k] != null) ? 'Sin dato esta noche.' : 'Tu reloj no lo está midiendo. Se activa en los ajustes del pulsioxímetro.'}</span>`}</div>`; }).join('')}</div><p class="sub" style="margin-top:1rem">La zona verde es tu rango normal, calculado con tus 30 días anteriores. No es una referencia médica.</p>` }),
  estres: d => { const e = d.estres == null ? null : nivelEstres(d.estres);
    return { t: 'Monitor de estrés', h: `<div class="heroe"><div><div class="n gran" style="color:${e ? e[1] : 'inherit'}">${num(d.estres)}</div><h3>${e ? e[0] : 'Sin datos'}</h3><p class="sub">${d.fecha === HOY ? 'Media de hoy hasta ahora' : abierto(d) ? `Media hasta las ${uh}` : 'Media del día'}, en la escala de Garmin de 0 a 100: hasta 25 reposo, 50 bajo, 75 medio.</p></div></div><section><h3 class="rot">Durante el día</h3><div class="graf" data-g="estres"></div></section>${secTend}</section>`, g: 'estres' }; },
  tabla: () => ({ t: 'Todos los datos', s: `${dias.length} días`, h: `<div class="tabla"><table><thead><tr>${['Día', 'Recup.', 'Strain', 'Sueño', 'Necesario', 'HRV', 'Reposo', 'Resp.', 'SpO2', 'Estrés'].map(c => `<th>${c}</th>`).join('')}</tr></thead><tbody>${dias.slice().reverse().map(d => `<tr>${[dt.corta(d.fecha), num(d.recovery), num(d.strain, 1), hm(d.sueno_h), hm(d.sueno_necesario_h), num(d.hrv), num(d.rhr), num(d.resp, 1), num(d.spo2), num(d.estres)].map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` }),
  calculo: () => ({ t: 'Cómo se calcula', s: '', h: `<div class="prosa">${['Son estimaciones propias inspiradas en lo que Whoop explica en público. Su fórmula exacta es privada, así que no darán el mismo número que una pulsera Whoop. Fíjate en la tendencia.',
    '<b>Recuperación:</b> compara tu HRV nocturna (60 %), tu pulso en reposo (20 %) y tu sueño (20 %) con tus 30 días anteriores. Una respiración claramente alta resta puntos.',
    `<b>Strain:</b> suma el pulso de todo el día, de medianoche a medianoche, con más peso cuanto más intenso; el esfuerzo muy suave casi no cuenta. Usa una frecuencia máxima de ${num(D.fc_max)} lpm (${esc(D.fc_max_origen)}). El trabajo con pulso bajo, como las pesas, queda subestimado.`,
    '<b>Strain de una actividad:</b> el que tendría el día si solo hubieras hecho eso. Por eso no se suman entre sí.',
    '<b>Sueño necesario:</b> 7,6 h de base, más el strain del día anterior y la mitad del sueño que te faltó, menos las siestas.',
    '<b>Puntos de la recuperación:</b> cada señal se reparte lo que te aleja de un día tuyo normal. Siempre suman la nota exacta.',
    '<b>Minutos para entrar en tu margen:</b> salen de lo que te cargó cada deporte por minuto en tus propias sesiones. Son orientativos: depende de lo fuerte que vayas.',
    '<b>Hábitos:</b> compara tu recuperación con y sin cada hábito, con al menos 5 días de cada tipo. «Se nota» quiere decir que la diferencia es difícil de explicar por azar (intervalo del 95 %). Es una asociación, no prueba la causa, y al mirar muchos hábitos a la vez alguno puede colarse por casualidad.',
    '<b>Carga:</b> compara la suma de esfuerzo de 7 días con tu semana media de las 4 anteriores.',
    '<b>Estrés, pasos, VO₂ máx. y edad física:</b> son las medidas de Garmin, sin cambios.'].map(p => `<p>${p}</p>`).join('')}</div>` }),
};
/* ---------- Porqué: de un día normal a la nota de hoy, en puntos que suman exacto ---------- */
const SENAL = { hrv: ['HRV', 'HRV nocturna'], rhr: ['Pulso', 'Pulso en reposo'], sueno: ['Sueño', 'Sueño'], resp: ['Respiración', 'Respiración'] };
const pts = v => v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '0';
const tono = v => v > 0 ? 'var(--teal)' : v < 0 ? 'var(--aviso)' : 'var(--tinta2)';
const diver = (v, mx) => `<span class="diver" style="--c:${tono(v)}"><i style="${v < 0 ? 'right' : 'left'}:50%;width:${50 * Math.min(Math.abs(v) / mx, 1)}%"></i></span>`;
function cascada(d) {
  if (!d.aportes) return '';
  const a = Object.entries(d.aportes).sort((x, y) => Math.abs(y[1]) - Math.abs(x[1])), mx = Math.max(20, ...a.map(x => Math.abs(x[1])));
  return `<section><h3 class="rot">Por qué ${d.recovery} y no ${d.normal}</h3><div class="carta cascada" style="padding-block:.1rem"><div class="total"><span>Un día tuyo normal</span><span class="n">${d.normal}</span></div>${
    a.map(([k, v]) => `<div><span>${SENAL[k][1]}</span>${diver(v, mx)}<span class="n" style="color:${tono(v)}">${pts(v)}</span></div>`).join('')}<div class="total"><b>Tu recuperación</b><span class="n">${d.recovery}</span></div></div></section>`;
}

/* ---------- Plan: cuántos minutos de tus deportes te dejan dentro del margen ---------- */
const [CA, CM] = D.curva, cargaDe = s => CA * (Math.exp(s / 21 * Math.log1p(CM / CA)) - 1), strainDe = c => Math.min(21, 21 * Math.log1p(c / CA) / Math.log1p(CM / CA));
const DEPORTE = { hiit: 'HIIT', paddelball: 'Pádel', pickleball: 'Pickleball', virtual_ride: 'Bici', cycling: 'Bici', indoor_cycling: 'Bici', road_biking: 'Bici', walking: 'Caminar', running: 'Correr', treadmill_running: 'Correr', trail_running: 'Correr', strength_training: 'Pesas', hiking: 'Senderismo', tennis: 'Tenis', lap_swimming: 'Nadar', yoga: 'Yoga' };
const mediana = a => { const b = [...a].sort((x, y) => x - y), n = b.length; return n % 2 ? b[n >> 1] : (b[n / 2 - 1] + b[n / 2]) / 2; };
const RITMO = (() => { // carga por minuto que te cuesta cada deporte, con tus sesiones
  const g = {}; dias.forEach(d => d.actividades.forEach(a => { if (a.min >= 15 && a.carga > 0) (g[DEPORTE[a.tipo] || a.nombre] ||= []).push(a); }));
  return Object.entries(g).filter(([, v]) => v.length >= 2).map(([t, v]) => ({ t, tipo: v[0].tipo, n: v.length, r: mediana(v.map(a => a.carga / a.min)), max: Math.max(...v.map(a => a.min)) })).filter(x => x.r > .15).sort((a, b) => b.n - a.n).slice(0, 4);
})();
const cinco = m => Math.max(5, Math.round(m / 5) * 5);
function planDe(d) {
  if (!d.zona || d.carga == null || !RITMO.length) return '';
  const [lo, hi] = ZONA[d.zona].obj, falta = cargaDe(lo) - d.carga, sobra = cargaDe(hi) - d.carga;
  if (sobra <= 0) return `<div class="plan"><span>Tu plan</span><div><span>Ya has hecho lo recomendado. Hoy toca recuperar.</span></div></div>`;
  const ops = RITMO.map(x => ({ ...x, a: falta > 0 ? cinco(falta / x.r) : 0, b: Math.min(cinco(sobra / x.r), 240) })).filter(x => x.a <= x.max * 1.3).slice(0, 3);
  if (!ops.length) return '';
  return `<div class="plan"><span>${falta > 0 ? `Para quedar dentro${ops.length > 1 ? ', elige uno' : ''}` : ops.length > 1 ? 'Todavía te cabe uno de estos' : 'Todavía te cabe'}</span><div>${ops.map(x => `<span>${ico(iconoAct(x.tipo), 17)}${x.t} <b class="n">${x.a && x.a < x.b ? `${x.a}–${x.b}` : `hasta ${x.b}`} min</b></span>`).join('')}</div></div>`;
}
function tarjetaHoy(d, vivo, t, ps) {
  const a = d.aportes && Object.entries(d.aportes).filter(x => x[1]).sort((x, y) => Math.abs(y[1]) - Math.abs(x[1]));
  return `<div class="hoyc"><button class="carta resumen press" data-abrir="recovery"><div><h3>${d.zona ? `<i style="--c:${ZONA[d.zona].c}"></i>` : ''}${t}</h3>${
    a ? `<p class="sobre">Puntos sobre un día tuyo normal (${d.normal})</p><div class="puntos">${a.map(([k, v]) => `<span>${SENAL[k][0]} <b class="n" style="--c:${tono(v)}">${pts(v)}</b></span>`).join('')}</div>` : `<p>${ps[0]}</p>`}${ps[1] ? `<p>${ps[1]}</p>` : ''}</div>${vivo ? planDe(d) : ''}</button></div>`;
}
const CARGA = .93; // velocidad con que se llenan los anillos: llenos en 1,1 s, como los de Apple
let sim = 0, heroe = null;
const simularSi = d => { if (d.fecha === HOY && $('simr')) { $('simr').value = 0; simular(); } };
const simulador = d => !RITMO.length || d.carga == null ? '' : `<section class="sim"><h3 class="rot">¿Y si entreno ahora?</h3>${RITMO.length > 1 ? seg('dep', RITMO.map(x => x.t), Math.min(sim, RITMO.length - 1)) : `<p class="sub" style="min-height:0">${RITMO[0].t}</p>`}<output class="n" id="simn"></output><input type="range" id="simr" min="0" max="180" step="5" value="45" aria-label="Minutos de entrenamiento"><p class="sub" id="simt"></p></section>`;
function simular(i = sim) { // el anillo de arriba sigue al dedo
  const r = $('simr'); if (!r) return; sim = Math.min(i, RITMO.length - 1);
  const d = dias[sel], x = RITMO[sim], m = +r.value, s = strainDe(d.carga + m * x.r), z = d.zona && ZONA[d.zona], [b, e] = D.sueno, extra = q => e * (q / 15) ** 2;
  r.style.setProperty('--p', m / 1.8 + '%'); r.setAttribute('aria-valuetext', `${m} minutos, strain ${num(s, 1)}`);
  $('simn').textContent = `${m} min`;
  const mas = Math.round(extra(s) - extra(d.strain));
  $('simt').innerHTML = `Acabarías en <b style="color:var(--tinta)">${num(s, 1)}</b>${z ? s > z.obj[1] ? ', por encima de tu margen' : s >= z.obj[0] ? ', dentro de tu margen' : ', aún por debajo de tu margen' : ''}.${mas > 0 ? ` Esta noche necesitarías ${mas} min más de sueño.` : ''}`;
  const h = $('cont').querySelector('.heroe .aro'); h.querySelector('.cifra').textContent = num(m ? s : d.strain, 1);
  heroe && heroe.parar(); llenar(h, (m ? s : d.strain) / 21);
}

/* ---------- Calidad de la noche: las cuatro partes que mira Whoop ---------- */
function calidad(d) {
  if (d.sueno_h == null) return '';
  const f = (t, v, frac, s) => v == null ? '' : `<div><span>${t}<br><span class="sub">${s}</span></span><span class="p"><i style="width:${lim(frac, .02, 1) * 100}%;--c:var(--sueno)"></i></span><span class="n">${v}</span></div>`;
  const m = k => { const b = media(dias.slice(Math.max(0, sel - 30), sel).map(MET[k] ? MET[k].v : x => x[k]).filter(x => x != null)); return b == null ? '' : `Tu media: ${k === 'horario' ? '±' : ''}${num(b)}`; };
  return `<section><h3 class="rot">Cómo fue la noche</h3><div class="barras">${f('Cantidad', num(d.sueno_rend) + ' %', d.sueno_rend / 100, m('sueno_rend'))}${f('Eficiencia', d.eficiencia == null ? null : num(d.eficiencia) + ' %', d.eficiencia / 100, m('eficiencia'))}${f('Horario', d.desvio_min == null ? null : `±${d.desvio_min} min`, 1 - d.desvio_min / 150, m('horario'))}${f('Estrés dormido', d.estres_sueno == null ? null : num(d.estres_sueno), 1 - d.estres_sueno / 50, m('estres_n'))}</div><p class="sub" style="margin-top:.7rem">Barra más llena, mejor noche. La nota del anillo solo mira la cantidad.</p></section>`;
}

/* ---------- Hábitos: con y sin, y cuánto de eso puede ser casualidad ---------- */
const varz = (a, m) => a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1);
function impacto(tiene) { // `tiene(d)`: true, false o null si no se sabe
  const si = [], no = []; dias.forEach(d => { if (d.recovery == null) return; const t = tiene(d); if (t === true) si.push(d); else if (t === false) no.push(d); });
  const r = { si: si.length, no: no.length }; if (Math.min(r.si, r.no) < 5) return r;
  const [a, b] = [si, no].map(g => g.map(d => d.recovery)), ma = media(a), mb = media(b), va = varz(a, ma) / a.length, vb = varz(b, mb) / b.length, se = Math.sqrt(va + vb) || 1e-9;
  const gl = (va + vb) ** 2 / (va ** 2 / (a.length - 1) + vb ** 2 / (b.length - 1)) || 1, t = 1.96 + 2.4 / gl + 3.3 / gl ** 2; // t de Welch al 95 %
  const hv = [si, no].map(g => media(g.map(d => d.hrv).filter(x => x != null)));
  r.dif = ma - mb; r.lo = r.dif - t * se; r.hi = r.dif + t * se; r.claro = r.lo > 0 || r.hi < 0; r.hrv = hv[0] == null || hv[1] == null ? null : hv[0] - hv[1];
  return r;
}
const AUTO = Object.entries(D.habitos).map(([k, t]) => ({ t, ...impacto(d => d.habitos[k] ?? null) }));
const ETIQ = { alcohol: 'Alcohol', cafeina: 'Cafeína por la tarde', cena: 'Cena tarde', pantalla: 'Pantallas en la cama', viaje: 'Viaje', enfermo: 'Enfermo' };
let diario = leer('diario', {}), propias = leer('etiquetas', []), marcas = leer('marcas', {}); // `marcas`: cuándo se anotó cada día
const apuntar = () => guardar('diario', diario) && guardar('marcas', marcas) && guardar('etiquetas', propias);
const paquete = () => ({ dias: Object.fromEntries([...new Set([...Object.keys(diario), ...Object.keys(marcas)])].map(f => [f, { t: marcas[f] || 1, v: diario[f] || null }])), etiquetas: propias, ...(ajustes.t && { ajustes }) });
function unir(o) { // de cada día se queda lo último anotado, en el móvil o en el Mac
  let c = false; for (const [f, { t, v }] of Object.entries(o.dias)) if (t > (marcas[f] || (diario[f] ? 1 : 0))) { marcas[f] = t; if (v) diario[f] = v; else delete diario[f]; c = true; }
  const e = [...new Set([...propias, ...o.etiquetas])]; if (e.length > propias.length) { propias = e; c = true; }
  const a = ajustado(o.ajustes); if (a && a.t > ajustes.t) { ajustes = a; guardar('ajustes', a); c = true; }
  if (c) apuntar(); return c;
}
if (D.diario) unir(D.diario);
const etiquetas = () => [...Object.entries(ETIQ), ...propias.map(t => ['x:' + t, t])];
const habitosDiario = () => etiquetas().map(([k, t]) => ({ t, ...impacto(d => diario[d.fecha] ? diario[d.fecha].includes(k) : null) }));
const claros = () => [...AUTO, ...habitosDiario()].filter(h => h.claro).sort((a, b) => Math.abs(b.dif) - Math.abs(a.dif));
function diarioHtml(i) {
  const f = dias[i].fecha, v = dias[i - 1].fecha, q = diario[f];
  return `<div class="carta" data-dia="${f}"><div class="cab"><h2 class="pregunta">¿Qué hubo ${v === AYER ? 'ayer' : `el ${dt.larga(v).replace(/,/g, '')}`}?</h2><span class="sub">${q ? 'Anotado' : ''}</span></div>
    <div class="pildoras">${etiquetas().map(([k, t]) => `<button data-diario="${esc(k)}" aria-pressed="${!!q && q.includes(k)}">${esc(t)}</button>`).join('')}<button class="nada" data-diario="" aria-pressed="${!!q && !q.length}">Nada de esto</button><form data-nueva><input name="t" maxlength="28" placeholder="Añadir otro…" aria-label="Añadir otro hábito" autocomplete="off" enterkeyhint="done"></form></div></div>`;
}
function anotar(f, k) {
  const q = diario[f];
  if (!k) { if (q && !q.length) delete diario[f]; else diario[f] = []; }
  else { diario[f] = q && q.includes(k) ? q.filter(x => x !== k) : [...(q || []), k]; if (!diario[f].length) delete diario[f]; }
  marcas[f] = Date.now(); apuntar(); repintar(f, k); llevarDiario();
}
function repintar(f, k) { // cambia solo la tarjeta tocada: la página no salta ni pierde el foco
  const i = dias.findIndex(d => d.fecha === f), v = document.querySelector(`[data-dia="${f}"]`), t = document.createElement('div'); if (!v) return;
  t.innerHTML = diarioHtml(i); const n = t.firstElementChild; v.replaceWith(n); const b = [...n.querySelectorAll('[data-diario]')].find(x => x.dataset.diario === k); b && b.focus({ preventScroll: true });
}
document.addEventListener('submit', e => { const fo = e.target.closest('[data-nueva]'); if (!fo) return; e.preventDefault();
  const t = fo.t.value.trim(), f = fo.closest('[data-dia]').dataset.dia; if (!t) return;
  const ya = etiquetas().find(([, n]) => n.toLowerCase() === t.toLowerCase()), k = ya ? ya[0] : 'x:' + t;
  if (!ya) { propias.push(t); guardar('etiquetas', propias); }
  if (!(diario[f] || []).includes(k)) anotar(f, k); else repintar(f, k); });
const filaHab = h => { const mx = 45, x = v => 50 + 50 * lim(v / mx, -1, 1), c = h.claro ? tono(h.dif) : 'var(--tinta2)';
  return `<div class="hab" style="--c:${c}"><div class="cab"><span>${esc(h.t)}</span><span class="n">${pts(Math.round(h.dif))}</span></div><span class="diver"><i class="duda" style="left:${x(h.lo)}%;width:${x(h.hi) - x(h.lo)}%"></i><b style="left:${x(h.dif)}%"></b></span><span class="sub">${h.si} días con y ${h.no} sin${h.hrv == null || Math.abs(h.hrv) < 1 ? '' : ` · HRV ${pts(Math.round(h.hrv))} ms`}</span></div>`; };

/* ---------- Semana y mes ---------- */
let rev = 0; const REV = [['Semana', 7], ['Mes', 30]];
function periodo(i, n) {
  const fin = abierto(dias[i]) ? i - 1 : i, tr = (a, b) => dias.slice(Math.max(0, a), Math.max(0, b)), v = tr(i - n + 1, i + 1), p = tr(i - 2 * n + 1, i - n + 1); // la carga usa solo días completos
  const val = (l, q) => { const x = l.map(q).filter(y => y != null); return x.length >= Math.min(4, n) ? media(x) : null; }, cg = l => val(l, d => d.carga);
  const c = cg(tr(fin - 6, fin + 1)), h = fin - 34 >= -7 ? cg(tr(fin - 34, fin - 6)) : null;
  return { v, p: p.length >= n * .8 ? p : [], val, razon: c != null && h ? c / h : null, ini: v[0], fin: v[v.length - 1] };
}
const textoCarga = r => r == null ? 'Aún no hay 4 semanas previas para comparar tu carga.' : r > 1.3 ? `Carga un ${num((r - 1) * 100)} % por encima de lo habitual: buena semana para aflojar.` : r < .7 ? `Carga un ${num((1 - r) * 100)} % por debajo de lo habitual: tienes sitio para más.` : 'Tu carga está en la línea de tus últimas 4 semanas.';
function tarjetaHabitos() {
  const c = claros();
  return `<button class="carta suelta press" data-abrir="habitos"><span class="cab"><span class="rot">Qué te funciona</span>${ico(I.der, 16)}</span>${c.length ? c.slice(0, 3).map(h => `<span class="efecto" style="--c:${tono(h.dif)}"><b class="n">${pts(Math.round(h.dif))}</b><span>${esc(h.t)}</span></span>`).join('') + '<p class="sub">Puntos de recuperación, comparando tus días con y sin.</p>' : '<p>Todavía no hay ningún hábito que se distinga de la casualidad. Usa el diario unos días y mira aquí.</p>'}</button>`;
}
function tarjetaForma() {
  const f = D.forma; if (!f.edad_fisica && !f.vo2) return '';
  return `<button class="carta suelta press" data-abrir="forma"><span class="cab"><span class="rot">Forma física</span>${ico(I.der, 16)}</span><span class="trio" style="grid-template-columns:repeat(${f.edad_fisica && f.vo2 ? 2 : 1},1fr)">${f.edad_fisica ? `<span><b class="n">${num(f.edad_fisica)}</b><br><span class="sub">Edad física</span></span>` : ''}${f.vo2 ? `<span><b class="n">${num(f.vo2)}</b><br><span class="sub">VO₂ máx.</span></span>` : ''}</span>${f.edad_fisica && f.edad ? `<p>${Math.abs(f.edad - f.edad_fisica) < 1 ? 'La misma que tu edad real.' : `${num(Math.abs(f.edad - f.edad_fisica))} años ${f.edad > f.edad_fisica ? 'menos' : 'más'} que tu edad real, según Garmin.`}</p>` : ''}</button>`;
}
function repaso(i) { // la semana o el mes que acaba en ese día
  const n = REV[rev][1], s = periodo(i, n), c = (t, q, f, mejor) => { const a = s.val(s.v, q), b = s.val(s.p, q), d = a != null && b != null ? a - b : null, pl = d == null || Math.abs(d) < Math.abs(b) * .03; return `<span><span class="rot">${t}</span><br><b class="n">${pl ? '' : flecha(d > 0, tono(d * mejor))}${a == null ? '–' : f(a)}</b><br><span class="sub">${d == null ? 'Sin periodo previo' : pl ? 'Como antes' : `antes ${f(b)}`}</span></span>`; };
  const con = s.v.filter(d => d.recovery != null).sort((a, b) => b.recovery - a.recovery), dia = (d, t) => d ? `<button class="act press" data-dia-ir="${dias.indexOf(d)}"><span class="placa tinte n" style="--c:${ZONA[d.zona].x || ZONA[d.zona].c}">${d.recovery} %</span><span><span class="rot">${t}</span><span class="sub">${dt.larga(d.fecha)}</span></span><span class="horas n">${hm(d.sueno_h)}<br>HRV ${num(d.hrv)}</span></button>` : '';
  const q = k => s.v.filter(d => d.zona === k).length;
  return `<div class="carta suelta"><div class="cab"><h2 class="rot">Tus medias</h2><span class="sub">${dt.corta(s.ini.fecha)} – ${dt.corta(s.fin.fecha)}</span></div><div class="trio">${c('Recuperación', d => d.recovery, x => num(x) + ' %', 1)}${c('Strain', d => abierto(d) ? null : d.strain, x => num(x, 1), 0)}${c('Sueño', d => d.sueno_h, hm, 1)}</div><p>${textoCarga(s.razon)}</p></div>
    <div class="carta suelta"><h2 class="rot">Tu recuperación</h2><span class="siete${n > 7 ? ' muchos' : ''}" aria-hidden="true">${s.v.map(d => `<span><span><i style="height:${d.recovery ?? 0}%;--c:${d.zona ? ZONA[d.zona].c : 'none'}"></i></span>${n > 7 ? '' : dt.pildora(d.fecha)[0].toUpperCase()}</span>`).join('')}</span><div class="barras">${[['verde', 'Alta'], ['amarillo', 'Media'], ['rojo', 'Baja']].map(([k, t]) => barra(t, q(k) / Math.max(con.length, 1), ZONA[k].c, `${q(k)} ${q(k) === 1 ? 'día' : 'días'}`)).join('')}</div></div>
    ${con.length > 1 ? `<div class="carta"><h2 class="rot">Para comparar</h2><div class="acts">${dia(con[0], 'Tu mejor día')}${dia(con[con.length - 1], 'Tu peor día')}</div></div>` : ''}`;
}

/* ---------- Mi panel a tu gusto ---------- */
const FUERA = ['kcal', 'eficiencia', 'horario', 'estres_n']; // apagadas de entrada
let gusto = leer('panel', { orden: [], fuera: FUERA });
const ordenadas = () => [...gusto.orden.filter(k => MET[k]), ...Object.keys(MET).filter(k => !gusto.orden.includes(k))];
const visibles = () => ordenadas().filter(k => !gusto.fuera.includes(k) && dias.some(d => MET[k].v(d) != null));
function editor(c) {
  const caja = c.querySelector('.orden'); let filas = [...caja.children]; const paso = () => filas[0].offsetHeight + parseFloat(getComputedStyle(filas[0]).marginBottom);
  const guarda = () => { gusto.orden = filas.map(f => f.dataset.k); guardar('panel', gusto); rehacer(); };
  filas.forEach(f => { f.mu = muelle(0, y => { f.style.transform = y ? `translate3d(0,${y.toFixed(2)}px,0)` : ''; }); });
  const mover = (f, a) => { // cambia el orden y cada fila viaja desde donde se ve ahora
    const de = filas.indexOf(f), alto = paso(); a = lim(a, 0, filas.length - 1); if (a === de) return;
    const antes = filas.map(x => [x, filas.indexOf(x) * alto + x.mu.x]); filas.splice(de, 1); filas.splice(a, 0, f);
    antes.forEach(([x, y]) => { const n = y - filas.indexOf(x) * alto; if (x === f && g) { g.y0 += (de - a) * alto; } x.mu.fijar(n); if (!(x === f && g)) x.mu.ir(0, { resp: .3 }); });
    filas.forEach((x, j) => { x.style.order = j; }); };
  const asentar = () => { const q = document.activeElement; filas.forEach(x => caja.append(x)); if (caja.contains(q)) q.focus({ preventScroll: true }); }; // el orden real, para el tabulador
  let g = null;
  caja.style.display = 'grid'; filas.forEach((x, j) => { x.style.order = j; });
  caja.addEventListener('pointerdown', e => { const p = e.target.closest('.pinza'); if (!p || g) return; const f = p.parentElement; p.setPointerCapture(e.pointerId); f.classList.add('coge'); g = { f, y: e.clientY, y0: f.mu.parar(), r: rastro() }; g.r.pon(e.clientY, e.timeStamp); });
  caja.addEventListener('pointermove', e => { if (!g) return; g.r.pon(e.clientY, e.timeStamp); const alto = paso(), i = filas.indexOf(g.f); let y = g.y0 + e.clientY - g.y; const s = Math.round(y / alto); if (s && filas[i + s]) { mover(g.f, i + s); y = g.y0 + e.clientY - g.y; } const j = filas.indexOf(g.f), lo = -j * alto, hi = (filas.length - 1 - j) * alto; g.f.mu.fijar(y < lo ? lo + goma(y - lo, alto * 2) : y > hi ? hi + goma(y - hi, alto * 2) : y); });
  const suelta = e => { if (!g) return; const { f, r } = g; g = null; f.mu.ir(0, { vel: r.vel(e.timeStamp), amort: .85, resp: .32, fin: () => f.classList.remove('coge') }); asentar(); guarda(); };
  caja.addEventListener('pointerup', suelta); caja.addEventListener('pointercancel', suelta);
  caja.addEventListener('keydown', e => { const p = e.target.closest('.pinza'), q = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (!p || !q) return; e.preventDefault(); const f = p.parentElement; mover(f, filas.indexOf(f) + q); asentar(); p.focus(); guarda(); $('voz').textContent = `${MET[f.dataset.k].t}, posición ${filas.indexOf(f) + 1} de ${filas.length}`; });
  caja.addEventListener('click', e => { const b = e.target.closest('.inter'); if (!b) return; const k = b.closest('[data-k]').dataset.k, on = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', on); gusto.fuera = on ? gusto.fuera.filter(x => x !== k) : [...gusto.fuera, k]; guarda(); });
}

/* ---------- Calendario y buscador ---------- */
const plano = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const INDICE = [['recovery', 'Recuperación', 'puntos nota'], ['strain', 'Strain', 'esfuerzo zonas pulso simulador entrenar'], ['sueno', 'Sueño', 'dormir fases rem profundo deuda'], ['salud', 'Monitor de salud', 'rangos oxigeno spo2'], ['estres', 'Monitor de estrés', ''], ['p:progreso', 'Tu semana y tu mes', 'progreso resumen carga'], ['p:diario', 'Diario', 'anotar habitos'], ['habitos', 'Qué te funciona', 'habitos diario alcohol cafeina'], ['forma', 'Forma física', 'edad fisica vo2'], ['editar', 'Editar mi panel', 'ordenar ocultar personalizar ajustes'], ['tabla', 'Todos los datos en tabla', ''], ['calculo', 'Cómo se calcula', 'formula ayuda'], ...Object.entries(MET).filter(([k]) => k !== 'estres').map(([k, m]) => ['met:' + k, m.t, ''])];
function buscar(t) {
  const q = plano(t).trim().split(/\s+/), tiene = s => q.every(p => plano(s).split(/[\s/]+/).some(w => w.startsWith(p)));
  const r = INDICE.filter(([, n, x]) => tiene(n + ' ' + x)).map(([k, n]) => `<button data-${k.startsWith('p:') ? `ir="${k.slice(2)}"` : `abrir="${k}"`}>${ico(I.linea, 18)}<span>${n}</span></button>`);
  for (let i = dias.length - 1; i >= 0 && r.length < 14; i--) { const d = dias[i], [, m, n] = d.fecha.split('-').map(Number), ac = d.actividades.filter(a => tiene(`${a.nombre} ${DEPORTE[a.tipo] || ''}`));
    if (ac.length || tiene(`${dt.larga(d.fecha)} ${dt.corta(d.fecha)}`) || plano(t).trim() === `${n}/${m}` || (d.fecha === HOY && tiene('hoy')) || (d.fecha === AYER && tiene('ayer'))) r.push(`<button data-dia-ir="${i}">${ico(ac.length ? iconoAct(ac[0].tipo || '') : I.cal, 18)}<span>${ac.length ? esc(ac[0].nombre) : dt.larga(d.fecha)}</span><span class="sub">${ac.length ? dt.pildora(d.fecha) : d.recovery == null ? '' : d.recovery + ' %'}</span></button>`); }
  return r.length ? r.join('') : '<p class="sub" style="padding:.6rem">Nada con ese nombre. Prueba con una métrica, un deporte o un día, como «13 dic».</p>';
}
function calendario() {
  const meses = {}; dias.forEach((d, i) => { (meses[d.fecha.slice(0, 7)] ||= []).push(i); });
  return Object.entries(meses).reverse().map(([m, is]) => { const [a, b] = m.split('-').map(Number), n = new Date(a, b, 0).getDate(), hueco = (new Date(a, b - 1, 1).getDay() + 6) % 7, por = Object.fromEntries(is.map(i => [+dias[i].fecha.slice(8), i]));
    return `<section><h3 class="rot">${new Intl.DateTimeFormat('es', { month: 'long', year: 'numeric' }).format(new Date(a, b - 1, 1))}</h3><div class="mes">${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map(x => `<span class="d">${x}</span>`).join('')}${hueco ? `<span style="grid-column:span ${hueco}"></span>` : ''}${Array.from({ length: n }, (_, j) => { const i = por[j + 1], d = dias[i]; if (!d) return `<span>${j + 1}</span>`;
      return `<button data-dia-ir="${i}" ${i === sel ? 'aria-current="date"' : ''} aria-label="${dt.larga(d.fecha)}${d.recovery == null ? '' : `, recuperación ${d.recovery} %`}"><svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17.250" fill="none" style="stroke:${d.recovery == null ? 'var(--pista)' : `color-mix(in srgb,${ZONA[d.zona].c} 24%,transparent)`}" stroke-width="4.500"/>${d.recovery == null ? '' : `<circle cx="20" cy="20" r="17.250" fill="none" stroke="${ZONA[d.zona].c}" stroke-width="4.500" stroke-linecap="round" stroke-dasharray="${1.0838 * d.recovery} 200" transform="rotate(-90 20 20)"/>`}</svg><span class="n">${j + 1}</span></button>`; }).join('')}</div></section>`; }).join('');
}

Object.assign(FICHA, {
  ir: () => ({ t: 'Ir a', s: 'Los anillos son tu recuperación', h: `<label class="busca">${ico(I.lupa, 18)}<input id="q" type="search" placeholder="HRV, pádel, 13 dic…" aria-label="Buscar una métrica, un deporte o un día" autocomplete="off" spellcheck="false"></label><div class="res" id="res" hidden></div><div id="cal">${calendario()}</div>`,
    al: c => { const q = c.querySelector('#q'), r = c.querySelector('#res'), k = c.querySelector('#cal'); q.oninput = () => { const v = q.value.trim(); r.hidden = !v; k.hidden = !!v; if (v) r.innerHTML = buscar(v); };
      c.onkeydown = e => { if (!r.isConnected || r.hidden) return; const b = [...r.querySelectorAll('button')], i = b.indexOf(document.activeElement); if (e.key === 'Enter' && e.target === q && b[0]) { e.preventDefault(); b[0].click(); } const s = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (s && b.length) { e.preventDefault(); (i + s < 0 ? q : b[Math.min(i + s, b.length - 1)]).focus(); } }; } }),
  editar: () => ({ t: 'Editar mi panel', s: 'Arrastra para ordenar', h: `<div class="orden">${ordenadas().filter(k => !/^(peso|grasa|agua|comida)$/.test(k) || dias.some(d => MET[k].v(d) != null)).map(k => `<div data-k="${k}"><button class="pinza" aria-label="Mover ${MET[k].t}. Usa las flechas arriba y abajo">${ico(I.pinza, 20)}</button><span>${MET[k].t}</span><button class="inter toque" role="switch" aria-checked="${!gusto.fuera.includes(k)}" aria-label="Mostrar ${MET[k].t}"></button></div>`).join('')}</div>`, al: editor }),
  habitos: () => { const au = AUTO.filter(h => h.dif != null), di = habitosDiario(), dd = di.filter(h => h.dif != null), o = (a, b) => Math.abs(b.dif) - Math.abs(a.dif), t = [...au, ...dd], cl = t.filter(h => h.claro).sort(o), no = t.filter(h => !h.claro).sort(o), falta = di.filter(h => h.dif == null && h.si), nd = Object.keys(diario).length;
    const bl = (tt, l) => l.length ? `<section><h3 class="rot">${tt}</h3><div class="carta" style="padding-block:.1rem">${l.map(filaHab).join('')}</div></section>` : '';
    return { t: 'Qué te funciona', s: 'Puntos de recuperación, con y sin', h: `${bl('Se nota', cl)}${bl('Aún puede ser casualidad', no)}<p class="sub" style="margin-top:.8rem">El punto es la diferencia media; la franja, el margen de error. Si cruza el centro, no está claro. Que vayan juntos no prueba que uno cause el otro, y el sueño ya cuenta un 20 % en la nota: por eso se muestra también la HRV.</p>
      <section><h3 class="rot">Tu diario</h3><p style="font-size:.95rem">${nd ? `${nd} ${nd === 1 ? 'día anotado' : 'días anotados'}. ` : 'Todavía vacío. '}Cada hábito aparece arriba con 5 días que lo tengan y 5 que no.</p>${falta.length ? `<div class="barras" style="margin-top:.8rem">${falta.map(h => barra(esc(h.t), (Math.min(h.si, 5) + Math.min(h.no, 5)) / 10, 'var(--teal)', `${h.si} / ${h.no}`)).join('')}</div>` : ''}<p class="sub" style="margin-top:.8rem">${RED ? NUBE ? 'Se guarda en tu repositorio privado.' : 'Se guarda en tu Mac.' : 'Lo que anotes aquí se queda en este navegador: haz una copia si te importa conservarlo. Lo del móvil llega al actualizar.'}</p><div class="pildoras" ${RED ? 'hidden style="display:none"' : ''}><button id="copia">Guardar copia</button><button id="trae">Restaurar copia</button><input id="arch" type="file" accept="application/json,.json" hidden></div><p class="sub" id="aviso" role="status" style="margin-top:.5rem"></p></section>`, al: copias }; },
  conexiones: () => { const f = s => new Intl.DateTimeFormat('es', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(new Date(s)), e = NUBE.estado() || {};
    const fila = (t, ok, x) => `<div class="rango cab" style="align-items:flex-start"><span><span class="rot">${t}</span><br><span class="sub">${x}</span></span><span class="rot" style="color:${ok ? 'var(--teal)' : 'var(--aviso)'}">${ok ? 'Conectado' : 'Pendiente'}</span></div>`;
    return { t: 'Conexiones', s: 'De dónde salen tus datos', h: `<section><div class="carta" style="padding-block:.1rem">${fila('Garmin', !e.error, e.error ? esc(e.error) : e.marca ? `Última vez: ${f(e.marca)}` : 'Reloj, sueño y entrenos')}${fila('Salud', !!D.salud, D.salud ? `Último envío: ${f(D.salud)}` : 'Peso, grasa, agua y comida, desde un atajo del iPhone')}</div></section>
      ${/entrar de nuevo/.test(e.error) ? `<section><h3 class="rot">Renovar Garmin</h3><p style="font-size:.95rem">Garmin ha cerrado la sesión. Hace falta el Mac una vez: abre <b>nube.sh</b> y sigue los pasos.</p></section>` : ''}
      <section><h3 class="rot">Conectar Salud</h3><ol class="pasos">${NUBE.pasosSalud.map(p => `<li>${p}</li>`).join('')}</ol></section>
      <section><h3 class="rot">Este teléfono</h3><p style="font-size:.95rem">Tu llave y una copia de tus datos están guardadas aquí para que la app abra al instante, también sin conexión.</p><div class="pildoras"><button id="salir">Cerrar sesión en este teléfono</button></div></section>`,
      al: q => { q.querySelector('#salir').onclick = e => { const b = e.currentTarget; if (b.dataset.ok) return NUBE.salir(); b.dataset.ok = 1; b.textContent = 'Toca otra vez para confirmar'; }; } }; },
  forma: () => { const f = D.forma, r = (t, v, s) => v == null ? '' : `<div class="rango cab"><span><span class="rot">${t}</span><br><span class="sub">${s}</span></span><span class="n">${v}</span></div>`;
    return { t: 'Forma física', s: 'Calculada por Garmin', h: `<div class="heroe"><div>${f.edad_fisica ? `<div class="n gran">${num(f.edad_fisica)} <small class="sub">años</small></div><h3>Edad física</h3><p class="sub">Tienes ${num(f.edad)}. Compara tu pulso en reposo, tu actividad intensa y tu complexión con lo habitual en cada edad.</p>` : ''}</div></div>
      <section><div class="carta" style="padding-block:.1rem">${r('VO₂ máx.', f.vo2 && num(f.vo2), f.vo2 ? `${f.vo2_bici ? 'En bici' : 'A pie'}, ${dt.larga(f.vo2_fecha)}` : '')}${r('Días intensos por semana', f.dias_intensos && num(f.dias_intensos, 1), f.dias_meta ? `Garmin propone ${num(f.dias_meta)}` : '')}${r('Pulso en reposo', f.rhr && num(f.rhr), 'Latidos por minuto')}</div></section>
      ${f.peso_fecha ? `<p class="sub" style="margin-top:1rem">Usa el peso que diste a Garmin el ${dt.larga(f.peso_fecha)} de ${f.peso_fecha.slice(0, 4)}. Si ha cambiado, actualízalo en Garmin Connect para que sea fiable.</p>` : ''}` }; },
});
function copias(c) {
  const av = t => { c.querySelector('#aviso').textContent = t; };
  c.querySelector('#copia').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ diario, etiquetas: propias }, null, 1)], { type: 'application/json' })); a.download = `diario-${HOY}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); av('Copia guardada en tus descargas.'); };
  c.querySelector('#trae').onclick = () => c.querySelector('#arch').click();
  c.querySelector('#arch').onchange = async e => { try { const j = JSON.parse(await e.target.files[0].text()), ok = Object.entries(j.diario || {}).filter(([f, v]) => /^\d{4}-\d\d-\d\d$/.test(f) && Array.isArray(v) && v.every(x => typeof x === 'string'));
    if (!ok.length) throw 0; diario = { ...diario, ...Object.fromEntries(ok) }; propias = [...new Set([...propias, ...(j.etiquetas || []).filter(x => typeof x === 'string').map(x => x.slice(0, 28))])]; ok.forEach(([f]) => { marcas[f] = Date.now(); }); apuntar(); rehacer(); rellenar('habitos'); $('aviso').textContent = `${ok.length} días restaurados.`; } catch { av('Ese archivo no es una copia del diario.'); } };
}
function pintarNoche() { const v = $('noche'); if (!v) return; const t = document.createElement('div'); t.innerHTML = noche(dias[dias.length - 1]); const n = t.firstElementChild; ['.noche', 'p'].forEach(q => v.querySelector(q).replaceWith(n.querySelector(q))); }
document.addEventListener('input', e => { if (e.target.id === 'simr') simular(); });
function rellenar(tipo) {
  const d = dias[sel], met = tipo.startsWith('met:') && tipo.slice(4), m = MET[met];
  const f = m ? { t: m.t, g: met, h: `<div class="heroe"><div><div class="n gran">${fmt(m, m.v(d))} <small class="sub">${m.u}</small></div><p class="sub">${m.q}</p></div></div>${secTend}${d.rangos[met] ? '<div class="leyenda"><span><i style="--c:rgba(255,255,255,.2)"></i>Tu rango normal</span></div>' : ''}</section>` } : FICHA[tipo](d);
  $('htit').textContent = f.t; $('hsub').textContent = f.s ?? dt.larga(d.fecha);
  const c = $('cont'); c.innerHTML = f.h; f.al && f.al(c);
  c.querySelectorAll('[data-seg=per]').forEach(s => marcar(s, per));
  c.querySelectorAll('.graf[data-g]').forEach(e => {
    if (e.dataset.g === 'tend') tendencia(e, f.g, sel);
    else if (e.dataset.g === 'estres') curva(e, d.estres_v, { min: 0, max: 100, ticks: [0, 25, 50, 75, 100], c: 'var(--neutra)', u: '', cada: 30 });
    else { const q = d.pulso.filter(x => x != null), [min, max, ticks] = escala(Math.min(...q, 60), Math.max(...q, 100));
      curva(e, d.pulso, { min, max, ticks, c: 'var(--neutra)', u: 'lpm', cada: 10, bandas: (X, Y, p) => d.actividades.filter(a => a.hora).map(a => { const [h, mi] = a.hora.split(':').map(Number), x = X((h * 60 + mi) / 10 - .5); return `<rect x="${x}" y="${Y(max)}" width="${a.min / 10 * p}" height="${Y(min) - Y(max)}" fill="rgba(0,147,231,.28)" rx="3"/>`; }).join('') }); }
  });
}
const marcar = (s, i) => { s.style.setProperty('--en', i); s.querySelectorAll('button').forEach((b, j) => b.setAttribute('aria-pressed', j === i)); };

/* ---------- Ficha: sube desde abajo, se arrastra 1:1 y vuelve por donde vino ---------- */
const hoja = $('hoja'), velo = $('velo'), app = $('app'); let abierta = null, foco = null, H = 1;
const alt = muelle(1e4, y => {
  const t = lim(1 - y / H, 0, 1);
  if (calma.matches) { hoja.style.transform = ''; hoja.style.opacity = t; velo.style.opacity = .6 * t; return; }
  hoja.style.transform = `translate3d(0,${y.toFixed(2)}px,0)`; velo.style.opacity = .6 * t;
  app.style.transform = t ? `scale(${1 - .035 * t})` : '';
});
function abrir(tipo, boton) {
  const nueva = hoja.style.visibility !== 'visible';
  abierta = tipo; foco = boton || foco; H = hoja.offsetHeight;
  hoja.style.visibility = velo.style.visibility = 'visible'; hoja.style.pointerEvents = velo.style.pointerEvents = '';
  rellenar(tipo); $('cont').scrollTop = 0;
  app.style.transformOrigin = `50% ${scrollY}px`; app.inert = $('menu').inert = true; document.documentElement.style.overflow = 'hidden';
  if (nueva) { alt.fijar(H); const r = $('cont').querySelector('.heroe .aro'), f = r && +r.style.getPropertyValue('--f'); heroe = null; if (f && !calma.matches) { heroe = muelle(0, t => llenar(r, f * t)); heroe.eps = .002; heroe.fijar(0); heroe.ir(1, { resp: CARGA }); } }
  if (!hoja.contains(document.activeElement)) hoja.focus({ preventScroll: true });
  if (!$('toast').dataset.accion) $('toast').classList.remove('ve');
  if (!vigia && window.CloseWatcher) { vigia = new CloseWatcher(); vigia.onclose = () => { vigia = null; cerrar(); }; } // «atrás» en Android
  alt.ir(0, { resp: .36 });
}
let vigia = null;
function cerrar(o = {}) {
  if (!abierta) return;
  if (vigia) { vigia.destroy(); vigia = null; }
  abierta = null; app.inert = $('menu').inert = false; document.documentElement.style.overflow = ''; hoja.style.pointerEvents = velo.style.pointerEvents = 'none'; // el fondo responde ya, sin esperar a que baje
  if (comp) pintarTu(); alBajar(); const vuelve = foco && (foco.isConnected ? foco : foco.dataset.abrir && document.querySelector(`.pagina:not(.vecina) [data-abrir="${foco.dataset.abrir}"]`));
  vuelve && vuelve.focus({ preventScroll: true });
  alt.ir(H + 40, { resp: .32, ...o, fin: () => { hoja.style.visibility = velo.style.visibility = 'hidden'; app.style.transform = ''; $('cont').textContent = ''; } });
}
let a = null; const asa = $('asa');
asa.addEventListener('pointerdown', e => { if (e.target.closest('button') || !abierta) return; asa.setPointerCapture(e.pointerId); a = { y: e.clientY, y0: alt.parar(), r: rastro() }; a.r.pon(e.clientY, e.timeStamp); });
asa.addEventListener('pointermove', e => { if (!a) return; a.r.pon(e.clientY, e.timeStamp); const y = a.y0 + e.clientY - a.y; alt.fijar(y < 0 ? goma(y, H) : y); });
const dejar = e => { if (!a) return; const v = /cancel/.test(e.type) ? 0 : a.r.vel(e.timeStamp); a = null; if (alt.x + proyectar(v) > H * (v > 250 ? .3 : .45)) cerrar({ vel: v }); else alt.ir(0, { vel: v, amort: Math.abs(v) > 200 ? .8 : 1, resp: .3 }); };
asa.addEventListener('pointerup', dejar); asa.addEventListener('pointercancel', dejar);
// Con el contenido arriba del todo, tirar hacia abajo desde cualquier punto también mueve la ficha. Va con eventos táctiles: solo ellos pueden frenar el rebote del iPhone.
let t0 = null; const cont = $('cont');
cont.addEventListener('touchstart', e => { t0 = !a && abierta && e.touches.length === 1 && cont.scrollTop <= 0 && !e.target.closest('input,.pinza') ? e.touches[0] : null; }, { passive: true });
cont.addEventListener('touchmove', e => {
  if (!t0) return; const p = e.touches[0], dx = p.clientX - t0.clientX, dy = p.clientY - t0.clientY;
  if (!a) { if (!dx && !dy) return; if (dy <= 0 || Math.abs(dx) > dy || !e.cancelable) { t0 = null; return; } a = { y: p.clientY, y0: alt.parar(), r: rastro() }; }
  e.preventDefault(); a.r.pon(p.clientY, e.timeStamp); const y = a.y0 + p.clientY - a.y; alt.fijar(y < 0 ? goma(y, H) : y);
}, { passive: false });
const sueltaCont = e => { if (t0) { t0 = null; dejar(e); } };
cont.addEventListener('touchend', sueltaCont); cont.addEventListener('touchcancel', sueltaCont);
velo.onclick = () => cerrar(); $('cerrar').onclick = () => cerrar();

document.addEventListener('click', e => {
  const s = e.target.closest('[data-seg] button');
  if (s) { const c = s.closest('[data-seg]'), i = +s.dataset.i; marcar(c, i);
    if (c.dataset.seg === 'per') { per = i; tendencia($('cont').querySelector('[data-g=tend]'), abierta.startsWith('met:') ? abierta.slice(4) : abierta, sel); }
    else if (c.dataset.seg === 'rev') { rev = i; pags.forEach((e, j) => { marcar(e.querySelector('[data-seg=rev]'), i); e.querySelector('.repaso').innerHTML = repaso(j); }); }
    else if (c.dataset.seg === 'dep') simular(i);
    else ajustar({ plan: i });
    return; }
  const w = e.target.closest('[data-desp]');
  if (w) { const m = dias[dias.length - 1].despertar_manana.min, x = +w.dataset.desp, a = x ? ((ajustes.despertar ?? m) + x + 1440) % 1440 : m; ajustar({ despertar: a === m ? null : a }); document.querySelector(`#noche [data-desp="${x || 15}"]`).focus({ preventScroll: true }); return; }
  const n = e.target.closest('[data-diario]'); if (n) { anotar(n.closest('[data-dia]').dataset.dia, n.dataset.diario); return; }
  const j = e.target.closest('[data-dia-ir]'); if (j) { foco = $('fecha'); cerrar(); if (parte === 'mas' || parte === 'tu' || j.closest('.repaso')) irParte('inicio'); saltarA(+j.dataset.diaIr); return; }
  const p = e.target.closest('[data-ir]'); if (p) { if (abierta) { foco = null; cerrar(); if (p.dataset.ir === parte) return; } irParte(p.dataset.ir); return; }
  const b = e.target.closest('[data-abrir]'); if (b) abrir(b.dataset.abrir, b);
});
addEventListener('keydown', e => { const escribe = /^(INPUT|TEXTAREA)$/.test(e.target.tagName);
  if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !escribe)) { e.preventDefault(); abrir('ir', $('fecha')); $('q').focus(); return; }
  if (escribe && e.key !== 'Escape') return;
  if (e.key === 'Escape') cerrar(); else if (!abierta && parte !== 'mas' && parte !== 'tu' && !e.metaKey && !e.altKey && !e.ctrlKey) { if (e.key === 'ArrowLeft') irA(destino - 1); if (e.key === 'ArrowRight') irA(destino + 1); } });
const alBajar = () => { if (abierta) return; app.firstElementChild.classList.toggle('sobre', scrollY > 6); $('mini').classList.toggle('ve', parte === 'inicio' && scrollY > ancho * .1 + 105); encoger(); };
addEventListener('scroll', alBajar, { passive: true });
$('mini').onclick = () => { $('fecha').focus({ preventScroll: true }); scrollTo({ top: 0, behavior: calma.matches ? 'auto' : 'smooth' }); };
let tam; addEventListener('resize', () => { cancelAnimationFrame(tam); tam = requestAnimationFrame(() => { letra(); ancho = app.clientWidth; colocar(pos.x); if (abierta) { H = hoja.offsetHeight; rellenar(abierta); } }); });

/* ---------- Menú de abajo ---------- */
const PARTES = [['inicio', 'Inicio', 'casa'], ['salud', 'Salud', 'corazon'], ['diario', 'Diario', 'libreta'], ['progreso', 'Progreso', 'barras'], ...(NUBE ? [['tu', 'Tú', 'persona']] : []), ['mas', 'Más', 'lista']];
const alturas = {}, cual = p => PARTES.findIndex(x => x[0] === p); // cada sección recuerda por dónde ibas
let parte = 'inicio';
$('menu').innerHTML = `<div class="barrita" style="--np:${PARTES.length}"><i class="lente"></i>${PARTES.map(([k, t, i]) => { // al elegirlo se rellena; los trazos de dentro se quedan oscuros
  const lleno = /casa|corazon|libreta|persona/.test(i) ? I[i].replace(/^<(\w+)/, '<$1 fill="currentColor"').replace('/><path', '/><path stroke="#37444b"') : I[i];
  return `<button data-ir="${k}"><span class="ic">${ico(I[i], 24)}${ico(lleno, 24, /barras|lista/.test(i) ? 3.4 : 2)}</span><span class="tx">${t}</span></button>`; }).join('')}</div>`;
const barrita = $('menu').firstElementChild, botones = [...barrita.querySelectorAll('button')];
const encender = i => botones.forEach((b, j) => b.classList.toggle('va', j === i));
const lente = muelle(0, x => { barrita.firstElementChild.style.transform = `translate3d(${(x * 100).toFixed(2)}%,0,0)`; }); lente.eps = .002;
function ponerParte(p) { parte = app.dataset.parte = p; encender(cual(p)); botones.forEach((b, j) => j === cual(p) ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')); }
function irParte(p, o) {
  lente.ir(cual(p), o);
  if (p === parte) { encender(cual(p)); // tocar la sección abierta: arriba del todo y, si ya estabas arriba, al último día
    if (scrollY > 8) scrollTo({ top: 0, behavior: calma.matches ? 'auto' : 'smooth' }); else if (p !== 'mas' && p !== 'tu' && destino < dias.length - 1) saltarA(dias.length - 1);
    return; }
  alturas[parte] = scrollY; if (p === 'tu') pintarTu(); app.classList.remove('entra'); app.style.setProperty('--s', Math.sign(cual(p) - cual(parte)));
  ponerParte(p); void app.offsetWidth; app.classList.add('entra');
  scrollTo(0, alturas[p] || 0); chico = false; yRef = scrollY; alBajar(); $('voz').textContent = PARTES[cual(p)][1];
}
app.addEventListener('animationend', e => { if (e.animationName === 'entra') app.classList.remove('entra'); });
let chico = false, yRef = 0;
function encoger() { // baja: se encoge. Sube: vuelve. El rebote del final no cuenta
  const y = lim(scrollY, 0, Math.max(0, document.documentElement.scrollHeight - innerHeight));
  yRef = chico ? Math.max(yRef, y) : Math.min(yRef, y);
  if (y < 40) chico = false; else if (!chico && y > yRef + 24) { chico = true; yRef = y; } else if (chico && y < yRef - 12) { chico = false; yRef = y; }
  $('menu').classList.toggle('chico', chico);
}
let l = null; // arrastrar por la barra lleva la lente bajo el dedo y elige al soltar
barrita.addEventListener('pointerdown', e => { if (e.button || l) return; l = { id: e.pointerId, x: e.clientX, ok: false }; });
barrita.addEventListener('pointermove', e => {
  if (!l || e.pointerId !== l.id || (!l.ok && Math.abs(e.clientX - l.x) < 8)) return;
  if (!l.ok) { l.ok = true; barrita.setPointerCapture(e.pointerId); $('menu').classList.add('coge'); }
  const r = barrita.getBoundingClientRect(); l.i = lim((e.clientX - r.left) / r.width * PARTES.length - .5, 0, PARTES.length - 1); lente.ir(l.i, { resp: .16 }); encender(Math.round(l.i));
});
const sueltaMenu = e => { if (!l || e.pointerId !== l.id) return; const { ok, i } = l; l = null; $('menu').classList.remove('coge'); if (!ok) return;
  const p = /cancel/.test(e.type) ? parte : PARTES[Math.round(i)][0]; if (p === parte) { lente.ir(cual(p)); encender(cual(p)); } else irParte(p, { amort: .82 }); };
barrita.addEventListener('pointerup', sueltaMenu); barrita.addEventListener('pointercancel', sueltaMenu);
ponerParte('inicio');
function avisarSalud(d) { // un punto en Salud si algo de ese día se sale de tu rango
  const n = VITALES.filter(k => d.rangos[k] && d.rangos[k].estado !== 'normal').length, b = botones[1], p = b.querySelector('.punto');
  if (n && !p) b.querySelector('.ic').insertAdjacentHTML('beforeend', '<i class="punto"></i>'); else if (!n && p) p.remove();
  if (n) b.setAttribute('aria-label', `Salud, ${n} fuera de tu rango`); else b.removeAttribute('aria-label');
}

/* ---------- Tú: cada entreno con su foto. La foto se guarda ya; los datos del reloj se le unen solos cuando llegan ---------- */
// fotos[id] = { t: cuándo cambió, f: día, h: minuto del día, a: hora del entreno (null: el que toque, '': ninguno), s: lleva la tuya, d: copia de los datos, b: borrada }
let fotos = NUBE ? leer('fotos', {}) : {}, comp = null, verFoto = null, diaTu = null, mesTu = HOY.slice(0, 7), nuevos = false, llevando = null;
const deporte = a => DEPORTE[a.tipo] || a.nombre, minutos = h => { const [a, b] = h.split(':').map(Number); return a * 60 + b; }, dosc = n => String(n).padStart(2, '0'), hm2 = m => `${Math.floor(m / 60)}:${dosc(Math.round(m % 60))}`;
const vivas = () => Object.entries(fotos).filter(([, r]) => !r.b).sort(([, a], [, b]) => b.f.localeCompare(a.f) || b.h - a.h);
const entrenos = f => (dias.find(d => d.fecha === f)?.actividades || []).filter(a => a.hora && a.min >= 5);
function actDe(r) { // sin elegir manda la hora de la foto: el entreno que estaba en marcha, o el último si acabó hace menos de tres horas
  if (r.a === '') return null; const l = entrenos(r.f); if (r.a) return l.find(a => a.hora === r.a) || null;
  return l.filter(a => minutos(a.hora) <= r.h + 15 && minutos(a.hora) + a.min >= r.h - 180).sort((a, b) => minutos(b.hora) - minutos(a.hora))[0] || null;
}
const copiaAct = a => ({ n: deporte(a), tipo: a.tipo || '', hora: a.hora, min: a.min, strain: a.strain ?? null, fc: a.fc_media ? Math.round(a.fc_media) : null, max: a.fc_max ? Math.round(a.fc_max) : null, km: a.km || null, sube: a.subida || null, kcal: a.kcal ? Math.round(a.kcal) : null });
function completar() { // Loop solo conserva los entrenos recientes: cada foto se queda con su copia
  let c = false; for (const [, r] of vivas()) { const a = actDe(r), d = a ? copiaAct(a) : r.a === '' ? null : r.d; if (JSON.stringify(d ?? null) !== JSON.stringify(r.d ?? null)) { r.d = d; r.t = Date.now(); c = true; } }
  if (c) guardar('fotos', fotos); return c;
}
const ritmo = d => !d.km || !d.min ? null : /rid|cycl|bik/.test(d.tipo) ? [num(d.km / d.min * 60, 1), 'km/h'] : /run|walk|hik/.test(d.tipo) ? [hm2(d.min / d.km * 60), 'min/km'] : null;
const cifrasDe = (d, todo) => [[d.min < 60 ? num(d.min) : hm2(d.min), d.min < 60 ? 'min' : 'h'], d.strain != null && [num(d.strain, 1), 'strain'], d.km && [num(d.km, 1), 'km'], (todo || d.km) && ritmo(d), (todo || !d.km) && d.fc && [num(d.fc), 'lpm'], todo && d.max && [num(d.max), 'lpm máx.'], todo && d.sube && [num(d.sube), 'm subidos'], todo && d.kcal && [num(d.kcal), 'kcal']].filter(Boolean);
const TRAZO_F = 'M200 4.500H366A29.500 29.500 0 01395.500 34V466A29.500 29.500 0 01366 495.500H34A29.500 29.500 0 014.500 466V34A29.500 29.500 0 0134 4.500Z';
const imagen = (n, alt) => `<img data-img="${n}" alt="${alt}" hidden>`;
function marco(r, id, src) { // el borde es el strain de ese entreno, de 0 a 21
  const d = r.d, s = d?.strain;
  return `<span class="lam">${src ? `<img src="${src.f}" alt="Tu foto">` : imagen(id, d ? esc(d.n) : 'Tu foto')}${src ? src.y ? `<span class="yo"><img src="${src.y}" alt="Tú"></span>` : '' : r.s ? `<span class="yo">${imagen(id + '-yo', 'Tú')}</span>` : ''}<span class="pief"><b>${d ? esc(d.n) : r.a === '' ? dt.larga(r.f) : 'Esperando al reloj'}</b>${d ? `<span class="cifs">${cifrasDe(d).slice(0, 4).map(([v, u]) => `<span><span class="n">${v}</span><small>${u}</small></span>`).join('')}</span>` : r.a === '' ? '' : '<span class="sub" style="color:#fff">Los datos se agregan solos</span>'}</span></span>
    <svg viewBox="0 0 400 500" aria-hidden="true"><path d="${TRAZO_F}" style="stroke:color-mix(in srgb,var(--strain) 24%,transparent)"/>${s ? `<path d="${TRAZO_F}" pathLength="100" stroke="var(--strain)" stroke-dasharray="${lim(s / 21, 0, 1) * 100} 200"/>` : ''}</svg>`;
}
const urls = new Map();
function ponFotos(c) { c.querySelectorAll('[data-img]').forEach(async i => { const n = i.dataset.img;
  try { if (!urls.has(n)) urls.set(n, NUBE.foto(n).then(b => URL.createObjectURL(new Blob([b], { type: 'image/jpeg' })))); i.src = await urls.get(n); i.hidden = false; }
  catch { urls.delete(n); const l = i.closest('.lam'); if (l && !i.closest('.yo') && !l.querySelector('.sinf')) i.insertAdjacentHTML('afterend', '<span class="sinf sub">Esta foto aún no está en el teléfono. Se verá con conexión.</span>'); } }); }
function pintarTu() {
  if (!NUBE) return; const v = vivas(), del = v.filter(([, r]) => r.f.startsWith(mesTu)), [y, m] = mesTu.split('-').map(Number), n = new Date(y, m, 0).getDate(), hueco = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  const con = f => v.filter(([, r]) => r.f === f), ya = new Date(), cerca = actDe({ f: HOY, h: ya.getHours() * 60 + ya.getMinutes(), a: null }), falta = cerca && !con(HOY).some(([, r]) => r.d?.hora === cerca.hora) ? cerca : null;
  const grupos = []; for (const x of del) { const g = grupos.at(-1), y = g?.[0][1]; if (y && y.d && x[1].d && y.f === x[1].f && y.d.hora === x[1].d.hora) g.push(x); else grupos.push([x]); }
  const enMes = dias.filter(d => d.fecha.startsWith(mesTu)).flatMap(d => d.actividades).filter(a => a.min >= 15), sesiones = enMes.length ? enMes : del.map(([, r]) => r.d).filter(Boolean);
  const primero = [v.at(-1)?.[1].f, dias[0].fecha].filter(Boolean).sort()[0].slice(0, 7), nombre = new Intl.DateTimeFormat('es', { month: 'long', ...(y !== +HOY.slice(0, 4) && { year: 'numeric' }) }).format(new Date(y, m - 1, 1));
  $('tu').innerHTML = `<div class="carta">${comp ? `<h2>Tienes una foto sin guardar</h2><div style="margin-top:.9rem"><button class="btnp" data-foto-sigue>Seguir con ella</button></div>`
    : `<h2>${falta ? esc(deporte(falta)) : 'La foto de hoy'}</h2><p class="sub">${falta ? `Hoy a las ${falta.hora}, ${falta.min} min. Le falta su foto.` : 'Tómala mientras entrenas o al terminar. Los datos del reloj se le unen solos.'}</p><div class="par"><label class="btnp" for="camara">${ico(I.camara, 20, 2.2)}Tomar foto</label><label class="boton" for="galeria">Elegir</label></div>`}</div>
  <div class="carta" style="margin-top:.9rem"><div class="mest"><button data-mes="-1" aria-label="Mes anterior" ${mesTu <= primero ? 'disabled' : ''}>${ico(I.izq, 18, 2.6)}</button><h2 aria-live="polite">${nombre[0].toUpperCase() + nombre.slice(1)}</h2><button data-mes="1" aria-label="Mes siguiente" ${mesTu >= HOY.slice(0, 7) ? 'disabled' : ''}>${ico(I.der, 18, 2.6)}</button></div>
    <div class="tercio" style="margin-top:.6rem;text-align:center">${[[del.length, del.length === 1 ? 'foto' : 'fotos'], [sesiones.length, sesiones.length === 1 ? 'entreno' : 'entrenos'], [hm2(sesiones.reduce((s, a) => s + a.min, 0)), 'horas']].map(([a, b]) => `<span><span class="n">${a}</span><span class="sub">${b}</span></span>`).join('')}</div>
    <div class="album">${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map(x => `<span class="d">${x}</span>`).join('')}${hueco ? `<span style="grid-column:span ${hueco};aspect-ratio:auto"></span>` : ''}${Array.from({ length: n }, (_, j) => { const f = `${mesTu}-${dosc(j + 1)}`, c = con(f)[0], h = f === HOY ? 'hoy' : '';
      return c ? `<button class="${h}" data-dia-foto="${f}" aria-label="${dt.larga(f)}${c[1].d ? `, ${esc(c[1].d.n)}` : ''}, con foto">${imagen(c[0], '')}<span class="n">${j + 1}</span></button>` : f > HOY ? `<span class="n">${j + 1}</span>` : (e => `<button class="n vacio ${h} ${e ? 'ent' : ''}" data-dia-foto="${f}" aria-label="${dt.larga(f)}, ${e ? 'entreno sin foto' : 'sin foto'}">${j + 1}</button>`)(entrenos(f).some(a => a.min >= 15)); }).join('')}</div>
    <p class="sub" style="margin-top:.8rem">Toca un día para ponerle una foto. El punto azul marca un entreno sin foto.</p></div>
  ${NUBE.fotosPendientes() ? '<p class="sub" style="margin-top:.8rem" id="fpend">Hay fotos guardadas en este teléfono que aún no suben.</p>' : ''}
  <div class="fotos">${grupos.map(g => { const f = g[0][1].f; return `<div><span class="sub">${f === HOY ? 'Hoy' : f === AYER ? 'Ayer' : dt.larga(f)}${g.length > 1 ? `, ${g.length} fotos` : ''}</span><div class="tira ${g.length > 1 ? 'varias' : ''}">${g.map(([id, r]) => `<button class="marco press" data-foto-ver="${id}" aria-label="Ver ${r.d ? esc(r.d.n) : 'foto'}, ${dt.larga(r.f)}">${marco(r, id)}</button>`).join('')}</div></div>`; }).join('')}</div>`;
  ponFotos($('tu'));
}
async function achicar(archivo, w, h) { // recorta al centro. Al volver a dibujarla se pierden la ubicación y los demás datos ocultos de la foto
  const u = URL.createObjectURL(archivo), i = new Image();
  try { i.src = u; await i.decode(); const c = document.createElement('canvas'), e = Math.max(w / i.naturalWidth, h / i.naturalHeight), a = i.naturalWidth * e, b = i.naturalHeight * e; c.width = w; c.height = h; c.getContext('2d').drawImage(i, (w - a) / 2, (h - b) / 2, a, b);
    return await new Promise((si, no) => c.toBlob(x => x ? si(x) : no(new Error('foto')), 'image/jpeg', .82)); } finally { URL.revokeObjectURL(u); }
}
async function momento(archivo) { // cuándo se tomó: la fecha que la cámara escribe dentro del archivo o, si no la lleva, la del archivo
  const t = new TextDecoder('latin1').decode(await archivo.slice(0, 262144).arrayBuffer()), l = (t.match(/(19|20)\d\d:[01]\d:[0-3]\d [0-2]\d:[0-5]\d:[0-5]\d/g) || []).sort(), m = l.length && l[0].match(/\d+/g).map(Number);
  const x = m ? new Date(m[0], m[1] - 1, m[2], m[3], m[4]) : new Date(archivo.lastModified || Date.now()); return x > Date.now() || isNaN(x) ? new Date() : x;
}
const recientes = () => dias.slice(-14).reverse().flatMap(d => entrenos(d.fecha).filter(a => a.min >= 15).reverse().map(a => ({ f: d.fecha, a }))).slice(0, 6);
function enDia(r, dia) { // la foto va al día que tocaste, aunque se haya tomado otro. Si su hora no dice de qué entreno es, al más largo de ese día
  if (!dia || (r.f === dia && (dia === HOY || actDe(r)))) return r;
  const l = entrenos(dia).sort((a, b) => b.min - a.min); return { ...r, f: dia, a: l.length ? l[0].hora : '' };
}
async function traeFoto(e, cual) { const dia = abierta === 'fotodia' ? diaTu : null, a = e.target.files[0], viva = e.target.id === 'camara'; e.target.value = ''; if (!a) return;
  try { const b = cual === 'y' ? await achicar(a, 540, 720) : await achicar(a, 1080, 1350);
    if (cual === 'y' && !comp) return;
    if (cual === 'f') { const h = viva ? new Date() : await momento(a), f = iso(h), m = h.getHours() * 60 + h.getMinutes();
      if (!comp || dia) { if (comp) for (const k of ['f', 'y']) comp[k] && URL.revokeObjectURL(comp[k].u); comp = { r: enDia({ f, o: f, h: m, a: null }, dia), dia }; }
      else comp.r = comp.r.a == null ? enDia({ f, o: f, h: m, a: null }, comp.dia) : { ...comp.r, o: f, h: m }; } // al repetirla, se queda con el entreno que ya elegiste
    if (comp[cual]) URL.revokeObjectURL(comp[cual].u); comp[cual] = { b, u: URL.createObjectURL(b) };
    if (abierta === 'fotonueva') rellenar('fotonueva'); else abrir('fotonueva', $('tu').querySelector('.btnp'));
  } catch { aviso('No se pudo abrir esa foto. Prueba con otra.'); } }
const elegir = r => `<div class="pildoras" style="margin-top:.7rem">${[...entrenos(r.f).map(a => ({ f: r.f, a })), ...recientes()].filter((x, i, l) => l.findIndex(y => y.f === x.f && y.a.hora === x.a.hora) === i).slice(0, 7).map(({ f, a }) => `<button data-ent="${f} ${a.hora}" aria-pressed="${r.f === f && (r.a ?? r.d?.hora) === a.hora}">${esc(deporte(a))}, ${f === HOY ? 'hoy' : f === AYER ? 'ayer' : dt.corta(f)} ${a.hora}</button>`).join('')}${r.a == null && r.d ? '' : `<button data-ent="${r.o || r.f} auto" aria-pressed="${r.a == null}">Según la hora de la foto</button>`}<button data-ent="" aria-pressed="${r.a === ''}">Ninguno</button></div>`;
Object.assign(FICHA, {
  fotonueva: () => { if (!comp) return { t: 'Foto', s: '', h: '' }; const r = comp.r, a = actDe(r); r.d = a ? copiaAct(a) : null; r.s = comp.y ? 1 : 0;
    return { t: 'Tu foto', s: r.f === HOY ? 'Así quedará' : `Para el ${dt.larga(r.f)}`, h: `<div class="marco" style="max-width:min(17rem,40dvh)">${marco(r, '', { f: comp.f.u, y: comp.y?.u })}</div>
      <div class="par" style="grid-template-columns:1fr 1fr"><label class="boton" for="camyo">${comp.y ? 'Repetir la tuya' : 'Agregar una tuya'}</label><label class="boton" for="camara">Repetir foto</label></div>
      <section><h3 class="rot">¿De qué entreno es?</h3>${elegir(r)}</section>
      <button class="btnp" data-foto-guarda style="margin-top:1.4rem">Guardar</button><p class="sub" style="margin-top:.8rem;text-align:center">Queda en tu repositorio privado, sin la ubicación.</p>` }; },
  fotodia: () => { const f = diaTu, v = vivas().filter(([, r]) => r.f === f), l = entrenos(f);
    return { t: f === HOY ? 'Hoy' : f === AYER ? 'Ayer' : dt.larga(f), s: v.length ? `${v.length} ${v.length === 1 ? 'foto' : 'fotos'}` : 'Sin fotos todavía', h: `${v.length ? `<div class="tira ${v.length > 1 ? 'varias' : ''}">${v.map(([id, r]) => `<button class="marco press" data-foto-ver="${id}" aria-label="Ver ${r.d ? esc(r.d.n) : 'foto'}">${marco(r, id)}</button>`).join('')}</div>` : ''}
      <div class="par"${v.length ? '' : ' style="margin-top:.4rem"'}><label class="btnp" for="camara">${ico(I.camara, 20, 2.2)}${v.length ? 'Tomar otra' : 'Tomar foto'}</label><label class="boton" for="galeria">Elegir</label></div>
      <section><h3 class="rot">Entrenos de ese día</h3>${l.length ? `<div class="carta" style="padding-block:.1rem">${l.map(a => `<div class="rango cab"><span><span class="rot">${esc(deporte(a))}</span><br><span class="sub">${a.hora}, ${num(a.min)} min</span></span><span class="n" style="color:var(--strain)">${num(a.strain, 1)}</span></div>`).join('')}</div>` : `<p class="sub">${f === HOY ? 'El reloj aún no envía ninguno. La foto se unirá sola cuando llegue.' : 'No hay ninguno. La foto se guarda igual en este día.'}</p>`}</section>`, al: c => ponFotos(c) }; },
  foto: () => { const r = fotos[verFoto]; if (!r || r.b) return { t: 'Foto', s: '', h: '<p class="sub">Esta foto ya no está.</p>' }; const d = r.d;
    return { t: d ? esc(d.n) : 'Foto', s: `${dt.larga(r.f)}${d ? `, ${d.hora}` : ''}`, h: `<div class="marco" style="max-width:min(100%,24rem)">${marco(r, verFoto)}</div>
      ${d ? `<section><div class="carta tercio">${cifrasDe(d, true).map(([v, u]) => `<span><span class="n"${u === 'strain' ? ' style="color:var(--strain)"' : ''}>${v}</span><span class="sub">${u}</span></span>`).join('')}</div></section>` : ''}
      <section><h3 class="rot">Entreno de la foto</h3>${elegir(r)}</section>
      <div class="pildoras" style="margin-top:1.6rem"><button data-foto-borra>Borrar foto</button></div>`, al: c => ponFotos(c) }; },
});
async function guardarFoto(b) { b.disabled = true; const id = Date.now().toString(36);
  try { await NUBE.ponFoto(id, await comp.f.b.arrayBuffer()); if (comp.y) await NUBE.ponFoto(id + '-yo', await comp.y.b.arrayBuffer());
    fotos[id] = { ...comp.r, t: Date.now() }; if (!guardar('fotos', fotos)) { delete fotos[id]; throw 0; }
    for (const k of ['f', 'y']) comp[k] && URL.revokeObjectURL(comp[k].u); mesTu = comp.r.f.slice(0, 7); comp = null; NUBE.fotosPendientes(true); pintarTu(); $('fpend')?.remove(); foco = null; cerrar(); llevarFotos(); if (nuevos) { nuevos = false; aviso('Hay datos nuevos. Toca para verlos.', recargar); }
  } catch { b.disabled = false; aviso('No se pudo guardar en este teléfono. ¿Queda espacio?'); } }
async function llevarFotos() { // una subida cada vez; si algo cambia mientras tanto, otra al acabar
  if (!NUBE) return; if (llevando) { llevando = 'otra'; return; } llevando = 'ya';
  try { const o = await pedir('/fotos', fotos); let c = false; for (const [k, r] of Object.entries(o)) if (!fotos[k] || r.t > fotos[k].t) { fotos[k] = r; c = true; } if (c) guardar('fotos', fotos); } catch {} // sin red: siguen aquí y se reintenta al volver
  const otra = llevando === 'otra'; llevando = null; if (otra) return llevarFotos(); if (parte === 'tu') pintarTu();
}
document.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const s = b.dataset;
  if (s.diaFoto) { diaTu = s.diaFoto; abrir('fotodia', b); } else if (s.fotoVer) { verFoto = s.fotoVer; abrir('foto', b); } else if ('fotoSigue' in s) abrir('fotonueva', b); else if ('fotoGuarda' in s) guardarFoto(b);
  else if (s.mes) { const [y, m] = mesTu.split('-').map(Number), n = new Date(y, m - 1 + +s.mes, 1); mesTu = `${n.getFullYear()}-${dosc(n.getMonth() + 1)}`; pintarTu(); const x = $('tu').querySelector(`[data-mes="${s.mes}"]`); (x.disabled ? $('tu').querySelector('[data-mes]:not(:disabled)') : x)?.focus({ preventScroll: true }); }
  else if ('ent' in s) { const r = abierta === 'fotonueva' ? comp.r : fotos[verFoto], [f, h] = s.ent.split(' '), y = $('cont').scrollTop; if (f) r.f = f; r.a = !f ? '' : h === 'auto' ? null : h; if (h === 'auto' || !f) r.d = null;
    if (abierta === 'foto') { r.t = Date.now(); completar(); guardar('fotos', fotos); NUBE.fotosPendientes(true); pintarTu(); llevarFotos(); } rellenar(abierta); $('cont').scrollTop = y; $('cont').querySelector(`[data-ent="${s.ent}"]`)?.focus({ preventScroll: true }); }
  else if ('fotoBorra' in s) { if (!s.ok) { s.ok = 1; b.textContent = 'Toca otra vez para borrarla'; return; } fotos[verFoto] = { t: Date.now(), f: fotos[verFoto].f, h: 0, b: 1 }; guardar('fotos', fotos); NUBE.fotosPendientes(true); foco = null; cerrar(); pintarTu(); llevarFotos(); } });
if (NUBE) { $('camara').onchange = $('galeria').onchange = e => traeFoto(e, 'f'); $('camyo').onchange = e => traeFoto(e, 'y'); }

/* ---------- Arranque ---------- */
$('antes').innerHTML = ico(I.izq, 18, 2.6); $('despues').innerHTML = ico(I.der, 18, 2.6); $('cerrar').innerHTML = ico(I.x, 16, 2.6);
document.querySelectorAll('.pie .fila').forEach(b => { b.insertAdjacentHTML('afterbegin', ico(I[b.dataset.ico], 22)); b.insertAdjacentHTML('beforeend', ico(I.der, 14)); });
let racha = 0; for (let i = dias.length - 1; i >= 0 && dias[i].strain != null; i--) racha++;
$('racha').innerHTML = `<span style="color:#ff7a2f">${ico(I.fuego, 19, 1.5)}</span><span class="n">${racha}${racha === dias.length ? '+' : ''}</span>`; $('racha').title = 'Días seguidos con datos';
const cuando = `<span class="n">${uf === HOY ? uh : dt.corta(uf)}</span>`;
$('sinc').innerHTML = RED ? `<button class="press" id="ya" aria-label="Actualizar. Última vez: ${dt.larga(uf)}, ${uh}">${cuando}${ico(I.refresca, 19, 2)}</button>` : cuando + ico(I.reloj, 20, 1.8); $('sinc').title = `Actualizado ${D.actualizado}`;
ancho = app.clientWidth; rotular(); colocar(sel); vecinos();

/* ---------- Conexión con el Mac, solo desde el móvil ---------- */
let quita = 0;
function aviso(t, alTocar) { const c = $('toast'); c.textContent = t; c.classList.add('ve'); c.dataset.accion = alTocar ? 1 : ''; c.onclick = () => { c.classList.remove('ve'); alTocar && alTocar(); }; clearTimeout(quita); quita = setTimeout(() => c.classList.remove('ve'), alTocar ? 12000 : 4500); }
async function pedir(ruta, cuerpo) {
  if (NUBE) return NUBE.pedir(ruta, cuerpo);
  const r = await fetch(ruta, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Panel': '1' }, body: JSON.stringify(cuerpo) });
  if (r.status === 401) location.replace('/entrar'); if (!r.ok) throw new Error(r.status); return r.json();
}
function recargar() { // trae los datos nuevos y te deja en el mismo día, a la misma altura y con la misma ficha
  const h = /^(ir|editar|foto|fotonueva|fotodia)$/.test(abierta) ? null : abierta;
  try { sessionStorage.setItem(PRE + 'sitio', JSON.stringify({ hoy: HOY, f: dias[sel].fecha, ult: sel === ULTIMO, p: parte, y: scrollY, h, hy: h ? $('cont').scrollTop : 0, v: notas(dias[sel]) })); } catch {}
  location.replace(location.pathname);
}
let ocupado = false, callado = true;
async function actualizar(auto) { // `auto`: al abrir; el Mac decide si los datos ya son recientes
  if (!RED) return; callado = auto && (callado || !ocupado); if (ocupado) return; ocupado = true; $('ya').classList.add('gira');
  try { const r = await pedir('/actualizar', { auto });
    if (r.error) aviso(r.error);
    else if (!(r.cambio ?? r.actualizado !== D.actualizado)) callado || aviso('Ya estás al día.');
    else if (comp) nuevos = true; // con una foto a medias no se recarga: se perdería
    else if (callado && (abierta || parte !== 'inicio' || scrollY > 60 || pos.vivo || g)) aviso('Hay datos nuevos. Toca para verlos.', recargar); // no te cambia nada mientras lees
    else return recargar();
    conexion(true);
  } catch { conexion(false); callado || aviso(NUBE ? 'Sin conexión. Ves los últimos datos guardados.' : 'El Mac no responde. ¿Está encendido y en la misma Wi‑Fi?'); }
  ocupado = false; callado = true; $('ya').classList.remove('gira'); $('jalo').classList.remove('gira'); tiron.ir(0, { resp: .4 });
}
const conexion = ok => { $('ya').classList.toggle('sin', !ok); $('ya').setAttribute('aria-label', `${ok ? '' : `Sin conexión${NUBE ? '' : ' con el Mac'}. `}Actualizar. Última vez: ${dt.larga(uf)}, ${uh}`); };

/* ---------- Tirar hacia abajo desde arriba del todo para actualizar ---------- */
const TOPE = 58, tiron = muelle(0, y => {
  cinta.style.transform = y ? `translate3d(0,${y.toFixed(2)}px,0)` : ''; document.querySelectorAll('.pie').forEach(e => { e.style.transform = cinta.style.transform; });
  $('jalo').firstElementChild.style.opacity = lim((y - 14) / 26, 0, 1); if ($('jalo').classList.contains('gira')) return;
  $('jarco').setAttribute('stroke-dasharray', `${56.5 * lim((y - 14) / (TOPE - 14), 0, 1)} 57`); $('jtxt').textContent = y >= TOPE ? 'Suelta para actualizar' : 'Tira para actualizar';
});
let j0 = null, jy = 0;
app.addEventListener('touchstart', e => { j0 = RED && !abierta && !$('jalo').classList.contains('gira') && e.touches.length === 1 && scrollY <= 0 ? e.touches[0] : null; jy = -1; }, { passive: true });
app.addEventListener('touchmove', e => {
  if (!j0) return; const p = e.touches[0], dx = p.clientX - j0.clientX, dy = p.clientY - j0.clientY;
  if (jy < 0) { if (!dx && !dy) return; if (dy <= 0 || Math.abs(dx) > dy || !e.cancelable || (g && g.ok)) { j0 = null; return; } g = null; jy = tiron.parar(); }
  e.preventDefault(); tiron.fijar(jy + goma(Math.max(0, dy), 260));
}, { passive: false });
const finTiron = e => {
  if (!j0 || jy < 0) { j0 = null; return; } j0 = null;
  if (e.type === 'touchcancel' || tiron.x < TOPE) return tiron.ir(0, { resp: .34 });
  actualizar(false); $('jalo').classList.add('gira'); $('jarco').setAttribute('stroke-dasharray', '40 57'); $('jtxt').textContent = NUBE ? 'Preguntando a Garmin, tarda un minuto…' : 'Preguntando a Garmin…'; $('voz').textContent = 'Actualizando'; tiron.ir(TOPE - 8, { resp: .3 });
};
app.addEventListener('touchend', finTiron); app.addEventListener('touchcancel', finTiron);
async function llevarDiario() { if (!RED) return; try { if (unir(await pedir('/diario', paquete())) && !document.activeElement.closest('[data-nueva]')) rehacer(); } catch {} } // si falla, sigue guardado aquí y se reintenta al volver
let fuera = Date.now();
document.addEventListener('visibilitychange', async () => {
  if (document.hidden) { fuera = Date.now(); return; } letra();
  if (iso(new Date()) !== HOY && !comp) { if (!RED || NUBE || await fetch('/estado').then(r => r.ok, () => false)) location.reload(); return; }
  if (Date.now() - fuera > 3e5 && !abierta && parte === 'inicio') cargar();
  llevarDiario(); llevarFotos(); actualizar(true);
});
if (NUBE) $('irConex').hidden = false;
if (RED) { $('ya').onclick = () => actualizar(false); llevarDiario(); if (NUBE && completar()) NUBE.fotosPendientes(true); llevarFotos(); actualizar(true); }

if (sitio) { if (cual(sitio.p) > 0) { if (sitio.p === 'tu') pintarTu(); ponerParte(sitio.p); lente.fijar(cual(sitio.p)); } scrollTo(0, sitio.y); yRef = scrollY; if (sitio.h && (sitio.h in FICHA || /^met:/.test(sitio.h))) { abrir(sitio.h); alt.fijar(0); $('cont').scrollTop = sitio.hy; } }
alBajar();
// Los tres anillos se cargan a la vez, como los de Apple, al abrir la app o al volver tras un rato; con datos nuevos, van de la nota anterior a la nueva
function cargar(de = [0, 0, 0]) {
  if (calma.matches) return;
  const a = notas(dias[sel]);
  [...pags.get(sel).querySelectorAll('.trio .aro')].forEach((r, i) => {
    const x = de[i] || 0, y = a[i]; if (y == null || x === y) return;
    const c = pags.get(sel).querySelector(`[data-i="${i}"] .cifra`), m = muelle(0, t => { const v = x + (y - x) * t; llenar(r, v / [100, 100, 21][i]); c.textContent = num(t > .995 ? y : v, i === 2 ? 1 : 0); });
    m.eps = .002; m.fijar(0); setTimeout(() => m.ir(1, { resp: CARGA }), 120);
  });
}
cargar(sitio ? sitio.v : undefined);
