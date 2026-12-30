'use strict';
/* Loop en github.io. Esta página es pública y no lleva ningún dato. Con tu llave, guardada
   solo en este teléfono, pide los datos a tu repositorio privado y arranca la app (app.js). */
window.SH = (() => {
  const API = document.querySelector('meta[name=datos]').content, REPO = API.split('/').pop(), RAMA = 'datos';
  const LLAVE = 'sh-llave', PANEL = 'sh-panel', ESTADO = 'sh-estado', PENDIENTE = 'sh-pendiente', FPEND = 'sh-fotos-pend', AUTO_MIN = 45, MANUAL_MIN = 2, ESPERA_S = 240;
  const $ = id => document.getElementById(id), dormir = ms => new Promise(r => setTimeout(r, ms));
  const ls = { lee: k => { try { return localStorage.getItem(k); } catch { return null; } }, pon: (k, v) => { try { localStorage.setItem(k, v); return true; } catch { return false; } } };
  const estado = () => { try { return JSON.parse(ls.lee(ESTADO)); } catch { return null; } };

  async function gh(ruta, { metodo = 'GET', cuerpo, crudo, binario, llave = ls.lee(LLAVE) } = {}) {
    const corta = new AbortController(), t = setTimeout(() => corta.abort(), 20000);
    try {
      const r = await fetch(API + ruta, { method: metodo, cache: 'no-cache', credentials: 'omit', referrerPolicy: 'no-referrer', signal: corta.signal,
        headers: { Authorization: `Bearer ${llave}`, Accept: `application/vnd.github${crudo || binario ? '.raw' : ''}+json`, 'X-GitHub-Api-Version': '2022-11-28', ...(cuerpo && { 'Content-Type': 'application/json' }) },
        body: cuerpo && JSON.stringify(cuerpo) });
      if (!r.ok) throw Object.assign(new Error(`GitHub ${r.status}`), { codigo: r.status });
      return binario ? await r.arrayBuffer() : crudo ? await r.text() : r.status === 204 ? null : await r.json();
    } finally { clearTimeout(t); }
  }
  const archivo = (n, llave) => gh(`/contents/${n}?ref=${RAMA}`, { crudo: true, llave });

  async function bajar(llave) { // guarda lo último y dice si ha cambiado
    const t = await archivo('panel.json', llave);
    if (!Array.isArray(JSON.parse(t).dias)) throw new Error('panel');
    const cambio = t !== ls.lee(PANEL);
    if (cambio) ls.pon(PANEL, t);
    return cambio;
  }
  async function verEstado() { try { const t = await archivo('estado.json'); ls.pon(ESTADO, t); return JSON.parse(t); } catch (e) { if (e.codigo === 404) return {}; throw e; } }

  async function actualizar({ auto }) {
    let e = await verEstado(), cambio = false;
    try { cambio = await bajar(); } catch (x) { if (x.codigo !== 404) throw x; }
    const edad = (Date.now() - Date.parse(e.marca || 0)) / 60000;
    if (cambio && auto || edad < (auto ? AUTO_MIN : MANUAL_MIN)) return { cambio, error: cambio ? null : e.error }; // lo guardado se ve ya; a Garmin se le pregunta después
    const antes = e.marca, fin = Date.now() + ESPERA_S * 1000;
    try { await gh('/dispatches', { metodo: 'POST', cuerpo: { event_type: 'sincronizar' } }); }
    catch (x) { if (x.codigo === 403 || x.codigo === 404) return { cambio, error: 'Tu llave no tiene permiso para actualizar. Crea otra con «Contents: Read and write».' }; throw x; }
    await dormir(15000);
    while (Date.now() < fin) {
      e = await verEstado();
      if (e.marca !== antes) return { cambio: await bajar() || cambio, error: e.error };
      await dormir(4000);
    }
    return { cambio, error: 'GitHub tarda más de lo normal. Los datos llegarán solos.' };
  }

  // El diario: de cada día gana lo último anotado, sea en este teléfono o en otro
  const b64 = t => { let s = ''; for (const b of new TextEncoder().encode(t)) s += String.fromCharCode(b); return btoa(s); };
  const deB64 = t => new TextDecoder().decode(Uint8Array.from(atob(t.replace(/\s/g, '')), c => c.charCodeAt(0)));
  async function diario(mio) {
    for (let i = 0; i < 4; i++) {
      let sha, suyo = { dias: {}, etiquetas: [] };
      try { const r = await gh(`/contents/diario.json?ref=${RAMA}`); sha = r.sha; suyo = JSON.parse(deB64(r.content)); } catch (e) { if (e.codigo !== 404) throw e; }
      const dias = { ...suyo.dias };
      for (const [f, e] of Object.entries(mio.dias)) if (!dias[f] || e.t > dias[f].t) dias[f] = e;
      const ajustes = (mio.ajustes?.t || 0) > (suyo.ajustes?.t || 0) ? mio.ajustes : suyo.ajustes; // la hora de despertar: también gana la última
      const junto = { dias, etiquetas: [...new Set([...suyo.etiquetas, ...mio.etiquetas])], ...(ajustes && { ajustes }) };
      if (JSON.stringify(junto) === JSON.stringify(suyo)) return junto;
      try { await gh('/contents/diario.json', { metodo: 'PUT', cuerpo: { message: 'Diario', branch: RAMA, content: b64(JSON.stringify(junto)), ...(sha && { sha }) } }); return junto; }
      catch (e) { if (e.codigo !== 409 && e.codigo !== 422) throw e; await dormir(400 * (i + 1)); } // alguien escribió a la vez: se repite con lo suyo
    }
    throw new Error('diario');
  }

  // Las fotos: el archivo se guarda primero en el teléfono (IndexedDB) y luego en fotos/ de la rama. fotos.json dice cuáles hay; de cada una gana lo último
  const FOTOS = 'sh-fotos'; let base = null;
  const abreBase = () => base ||= new Promise((si, no) => { const r = indexedDB.open(FOTOS, 1); r.onupgradeneeded = () => r.result.createObjectStore('f'); r.onsuccess = () => si(r.result); r.onerror = () => { base = null; no(r.error); }; });
  const enBase = async (modo, f) => { const t = (await abreBase()).transaction('f', modo), r = f(t.objectStore('f')); return new Promise((si, no) => { t.oncomplete = () => si(r.result); t.onerror = t.onabort = () => no(t.error); }); };
  const ponFoto = (n, b) => enBase('readwrite', s => s.put(b, n)), quitaFoto = n => enBase('readwrite', s => s.delete(n));
  async function foto(n) { const b = await enBase('readonly', s => s.get(n)); if (b) return b; const x = await gh(`/contents/fotos/${n}.jpg?ref=${RAMA}`, { binario: true }); await ponFoto(n, x).catch(() => {}); return x; }
  const binB64 = b => { const u = new Uint8Array(b); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
  const terco = async f => { for (let i = 0; ; i++) try { return await f(); } catch (e) { if (e.codigo !== 409 || i > 4) throw e; await dormir(500 * (i + 1)); } }; // la rama cambió a la vez
  const nombres = (id, r) => r.s ? [id, id + '-yo'] : [id], shaDe = async n => { try { return (await gh(`/contents/fotos/${n}.jpg?ref=${RAMA}`)).sha; } catch (e) { if (e.codigo === 404) return null; throw e; } };
  async function llevarFotos(mias) {
    const hechas = new Set();
    for (let i = 0; i < 5; i++) {
      let sha, suyas = {};
      try { const r = await gh(`/contents/fotos.json?ref=${RAMA}`); sha = r.sha; suyas = JSON.parse(deB64(r.content)); } catch (e) { if (e.codigo !== 404) throw e; }
      const junto = { ...suyas };
      for (const [id, r] of Object.entries(mias)) {
        const s = suyas[id]; if (s && s.t >= r.t) continue;
        if (!s && r.b) continue; // se borró antes de subir
        if (!s) for (const n of nombres(id, r)) if (!hechas.has(n)) { const b = await enBase('readonly', o => o.get(n)); if (!b) throw new Error('foto'); await terco(async () => { if (!await shaDe(n)) await gh(`/contents/fotos/${n}.jpg`, { metodo: 'PUT', cuerpo: { message: 'Foto', branch: RAMA, content: binB64(b) } }); }); hechas.add(n); }
        if (r.b && s && !s.b) for (const n of nombres(id, s)) await terco(async () => { const x = await shaDe(n); if (x) await gh(`/contents/fotos/${n}.jpg`, { metodo: 'DELETE', cuerpo: { message: 'Foto borrada', branch: RAMA, sha: x } }); });
        junto[id] = r;
      }
      for (const [id, r] of Object.entries(junto)) if (r.b) for (const n of [id, id + '-yo']) quitaFoto(n).catch(() => {});
      if (JSON.stringify(junto) === JSON.stringify(suyas)) return junto;
      try { await gh('/contents/fotos.json', { metodo: 'PUT', cuerpo: { message: 'Fotos', branch: RAMA, content: b64(JSON.stringify(junto)), ...(sha && { sha }) } }); return junto; }
      catch (e) { if (e.codigo !== 409 && e.codigo !== 422) throw e; await dormir(400 * (i + 1)); }
    }
    throw new Error('fotos');
  }

  const puerta = (m = '') => { $('puerta').hidden = false; $('app').inert = true; $('pmal').textContent = m; };
  function salir(motivo) { // borra todo lo de este teléfono; si te echa GitHub, menos lo que anotaste y no llegó a subir
    const sube = motivo && ls.lee(FPEND), d = motivo && ls.lee(PENDIENTE), deja = { test: k => d && /^sh\.(diario|marcas|etiquetas|ajustes)$|^sh-pendiente$/.test(k) || sube && /^sh\.fotos$|^sh-fotos-pend$/.test(k) };
    Object.keys(localStorage).filter(k => /^sh[-.]/.test(k) && !deja.test(k)).forEach(k => localStorage.removeItem(k));
    if (motivo) try { sessionStorage.setItem('sh-motivo', motivo); } catch {}
    const fin = () => location.replace(location.pathname); if (sube) return fin();
    setTimeout(fin, 1500); (base || Promise.resolve()).then(b => { b?.close(); const r = indexedDB.deleteDatabase(FOTOS); r.onsuccess = r.onerror = fin; }).catch(fin);
  }
  function arrancar() {
    document.activeElement?.blur(); $('puerta').remove(); scrollTo(0, 0); $('app').inert = false; $('datos').textContent = ls.lee(PANEL);
    const s = document.createElement('script'); s.src = 'app.js'; document.body.append(s);
  }
  const FALLO = { 401: 'GitHub no reconoce esa llave. Cópiala entera, desde «github_pat_».', 403: 'Esa llave no puede leer tus datos. Revisa el permiso «Contents: Read and write».', 404: `Esa llave no llega a tus datos. Al crearla, elige el repositorio ${REPO}.` };
  async function entrar(texto) {
    const llave = (texto.match(/github_pat_\w+/) || [texto.trim()])[0], b = $('pentra');
    b.disabled = true; $('pmal').textContent = '';
    try {
      try { await bajar(llave); } catch (e) { // sin panel todavía, o sin permiso: GitHub responde 404 a las dos cosas
        if (e.codigo === 404) { await gh('', { llave }); puerta('La llave sirve, pero aún no hay datos. Espera a la primera descarga y vuelve a probar.'); return; }
        throw e; }
      if (!ls.pon(LLAVE, llave) || !ls.lee(PANEL)) { puerta('Este navegador no deja guardar la llave. ¿Estás en modo privado?'); return; }
      $('pllave').value = ''; navigator.storage?.persist?.(); arrancar();
    } catch (e) { $('pmal').textContent = FALLO[e.codigo] || 'No hay conexión con GitHub. Prueba otra vez.'; } finally { b.disabled = false; }
  }

  $('pform').onsubmit = e => { e.preventDefault(); entrar($('pllave').value); };
  $('pcrea').href = `https://github.com/settings/personal-access-tokens/new?${new URLSearchParams({ name: 'Loop', description: 'Abrir Loop en mi teléfono', target_name: API.split('/').at(-2), expires_in: 365, contents: 'write' })}`;
  if (matchMedia('(display-mode: standalone)').matches || navigator.standalone) $('pinicio').hidden = true;
  function portada() { // la pantalla de carga: la misma «l» del ícono (TRAZO, en movil.py). iOS la guarda al agregar el ícono y tiene que medir justo lo que la pantalla
    const T = [128, 336, 256, 292, 350, 198, 342, 122, 336, 64, 262, 72, 236, 148, 210, 226, 196, 326, 222, 386, 246, 438, 322, 428, 378, 366], c = document.createElement('canvas'), m = document.createElement('canvas');
    const d = devicePixelRatio, w = c.width = Math.min(screen.width, screen.height) * d, h = c.height = Math.max(screen.width, screen.height) * d, x = c.getContext('2d'), f = x.createLinearGradient(0, 0, 0, h);
    f.addColorStop(0, '#1c4fd0'); f.addColorStop(1, '#04091c'); x.fillStyle = f; x.fillRect(0, 0, w, h);
    const e = Math.round(w * .46), k = e / 512, y = m.getContext('2d'), P = []; m.width = m.height = e; let l = 0;
    for (let i = 0; i < 24; i += 6) for (let j = 0; j < 400; j++) { const t = j / 400, u = 1 - t, q = o => u ** 3 * T[i + o] + 3 * u * u * t * T[i + 2 + o] + 3 * u * t * t * T[i + 4 + o] + t ** 3 * T[i + 6 + o], a = q(0), b = q(1), z = P.at(-1); if (z) l += Math.hypot(a - z[0], b - z[1]); P.push([a, b, l]); }
    const pluma = (de, a, mas = 0) => { y.beginPath(); for (const [px, py, s] of P) { const t = s / l, r = k * (8 + 27 * t ** 1.35 + mas); if (t >= de && t <= a) { y.moveTo(px * k + r, py * k); y.arc(px * k, py * k, r, 0, 7); } } y.fill(); };
    y.fillStyle = '#fff'; pluma(0, 1); y.globalCompositeOperation = 'destination-out'; pluma(.56, .72, 9); y.globalCompositeOperation = 'source-over'; pluma(.53, 1);
    x.drawImage(m, Math.round((w - e) / 2), Math.round((h - e) / 2));
    const n = document.createElement('link'); n.rel = 'apple-touch-startup-image'; n.href = c.toDataURL('image/png'); document.head.append(n);
  }
  if (navigator.standalone === false) (window.requestIdleCallback || setTimeout)(portada);
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  if (ls.lee(LLAVE) && ls.lee(PANEL)) arrancar();
  else { let m = ''; try { m = sessionStorage.getItem('sh-motivo') || ''; sessionStorage.removeItem('sh-motivo'); } catch {} puerta(m); }

  return {
    estado, salir, foto, ponFoto, fotosPendientes: hay => hay ? ls.pon(FPEND, String(Date.now())) : !!ls.lee(FPEND),
    async pedir(ruta, cuerpo) {
      try {
        if (ruta === '/fotos') { const m = ls.lee(FPEND), r = await llevarFotos(cuerpo); if (ls.lee(FPEND) === m) localStorage.removeItem(FPEND); return r; } // si entretanto hubo otra, sigue pendiente
        if (ruta !== '/diario') return await actualizar(cuerpo);
        ls.pon(PENDIENTE, '1'); const r = await diario(cuerpo); localStorage.removeItem(PENDIENTE); return r;
      }
      catch (e) { if (e.codigo === 401) salir('Tu llave ha caducado o se ha borrado. Crea otra y pégala aquí.'); throw e; }
    },
    pasosSalud: [
      `Instala solo los datos que tengas en Salud: ${['peso', 'grasa', 'agua', 'comida'].map(k => `<a href="${encodeURI(`atajos/Enviar ${k}.shortcut`)}" target="_blank" rel="noopener">${k}</a>`).join(', ')}. Se descarga; ábrelo y toca <b>Configurar atajo</b>.`,
      'Pega tu llave, la misma de esta app, y toca <b>Agregar atajo</b>. Queda guardada dentro: no lo compartas.',
      'Ejecútalo una vez y acepta los permisos: <b>30 días</b> de historial bastan y, al enviar, elige <b>Permitir siempre</b>.',
      'Para que se envíe solo: en Atajos, <b>Automatización</b>, cada día a una hora, <b>Ejecutar de inmediato</b>, y elige los que hayas instalado.',
    ],
  };
})();
