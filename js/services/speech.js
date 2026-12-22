// Dictado por voz con el reconocimiento del propio iPhone (Safari).
import { locale } from '../core/i18n.js';
// Pensado para los fallos típicos de iOS: se corta en las pausas, repite trozos, termina sin texto "final",
// a veces no avisa de que ha terminado y, si queda una escucha anterior "colgada", la siguiente no oye nada.
import { isIOS, isAndroid } from '../core/device.js';
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
export const speechSupported = () => !!SR;

const SILENCE_MS = 1800;   // tras hablar, si te callas este rato, termina solo
const THINK_MS = 3400;     // si la frase se ha quedado a medias, se espera más: estás pensando cómo seguir
const WAIT_MS = 8000;      // si no dices nada en este rato, se para
const MAX_MS = 30000;      // tope de seguridad
const END_GRACE_MS = 900;  // si iOS no confirma que ha parado en este rato, se da por terminada
const START_MS = 2500;     // si el micrófono no arranca en este rato, se reintenta

let active = null;    // solo puede haber una escucha a la vez
let releasing = null; // promesa que se cumple cuando el micrófono de la escucha anterior queda libre

/** Corta un reconocedor y avisa cuando el micrófono quede libre de verdad (o tras un margen, si iOS no avisa). */
function release(rec) {
  if (!rec) return;
  const p = new Promise((res) => {
    const t = setTimeout(res, 700);
    if (rec.addEventListener) rec.addEventListener('end', () => { clearTimeout(t); setTimeout(res, 120); }, { once: true });
  });
  try { rec.abort(); } catch (e) {}
  releasing = p.then(() => { if (releasing === p2) releasing = null; });
  const p2 = releasing;
}

// Si se sale de la app con el micrófono abierto, se corta: al volver, la siguiente escucha empieza limpia.
document.addEventListener('visibilitychange', () => { if (document.hidden && active) active.abort(); });

/** Une los trozos que devuelve el reconocedor sin repetir: iOS a veces manda el texto acumulado otra vez. */
export function joinChunks(chunks) {
  let out = '';
  for (const raw of chunks) {
    const c = raw.replace(/\s+/g, ' ').trim();
    if (!c) continue;
    const a = out.toLowerCase(), b = c.toLowerCase();
    if (!out || b.startsWith(a)) out = c;              // el trozo nuevo ya incluye lo anterior
    else if (a.endsWith(b) || (b.length > 12 && a.includes(b))) continue; // trozo repetido
    else out = `${out} ${c}`;
  }
  return out.trim();
}

/** halfway(texto): dice si la frase está a medias; mientras lo esté, se espera más antes de darla por terminada. */
export function listen({ onText, onEnd, onError, halfway = () => false }) {
  // Si quedó una escucha anterior abierta (iOS a veces no la cierra), se corta antes de empezar otra.
  if (active) active.abort();

  let text = '', finished = false, heard = false, started = false, attempts = 0;
  let r = null, silence = null, endWatch = null, startWatch = null;
  const cap = setTimeout(() => stop(), MAX_MS);

  function clearAll() { clearTimeout(silence); clearTimeout(endWatch); clearTimeout(startWatch); clearTimeout(cap); }
  function detach(x) { if (x) x.onresult = x.onerror = x.onend = x.onstart = x.onaudiostart = null; }
  function finish(kind, msg, code) {
    if (finished) return; finished = true; clearAll();
    const old = r; detach(old); release(old);
    if (active === api) active = null;
    if (kind === 'error') onError && onError(msg, code); else onEnd && onEnd(text.trim());
  }
  function stop() {
    if (finished) return;
    try { r && r.stop(); } catch (e) {}
    // iOS a veces no llama a onend: no se espera para siempre
    clearTimeout(endWatch); endWatch = setTimeout(() => finish('end'), END_GRACE_MS);
  }
  const armSilence = (ms) => { clearTimeout(silence); silence = setTimeout(stop, ms); };

  function retry(rec, delay) { detach(rec); release(rec); setTimeout(() => { if (!finished) (releasing || Promise.resolve()).then(() => { if (!finished) begin(); }); }, delay); }

  function begin() {
    attempts++;
    const rec = new SR();
    r = rec;
    rec.lang = locale(); rec.interimResults = true; rec.continuous = true; rec.maxAlternatives = 1;
    rec.onstart = rec.onaudiostart = () => { started = true; clearTimeout(startWatch); };
    rec.onresult = (e) => {
      started = true; clearTimeout(startWatch);
      // Se reconstruye siempre todo el texto desde el principio: así no se pierden ni se duplican palabras.
      const chunks = [];
      for (let i = 0; i < e.results.length; i++) chunks.push(e.results[i][0].transcript);
      const t = joinChunks(chunks);
      if (!t) return;
      heard = true; text = t;
      onText && onText(text);
      armSilence(halfway(text) ? THINK_MS : SILENCE_MS);
    };
    rec.onerror = (e) => {
      if (e.error === 'aborted' || (e.error === 'no-speech' && heard)) return;
      // Micrófono aún ocupado por la escucha anterior: se reintenta una vez antes de avisar
      if (e.error === 'audio-capture' && attempts < 2) return retry(rec, 500);
      const msg = {
        'not-allowed': isIOS ? 'Necesito permiso para el micrófono. Actívalo en Ajustes › Safari › Micrófono' : isAndroid ? 'Necesito permiso para el micrófono. Actívalo en Ajustes › Aplicaciones › Chrome › Permisos › Micrófono' : 'Necesito permiso para el micrófono. Actívalo en los ajustes del navegador',
        'service-not-allowed': 'El dictado no funciona aquí. Usa el micrófono del teclado',
        'no-speech': 'No te he oído. Toca el micrófono y habla cerca',
        'audio-capture': 'El micrófono está ocupado. Espera un segundo y vuelve a tocarlo',
        network: 'El dictado necesita conexión a internet',
      }[e.error] || 'No se pudo escuchar. Prueba otra vez';
      finish('error', msg, e.error);
    };
    rec.onend = () => {
      if (finished || rec !== r) return;
      // Terminó solo, muy pronto y sin oír nada: se vuelve a intentar una vez (pasa en iOS)
      if (!heard && attempts < 2 && !endWatch) return retry(rec, 250);
      finish('end');
    };
    try { rec.start(); }
    catch (e) {
      if (attempts < 2) return retry(rec, 400);
      return finish('error', 'No se pudo iniciar el dictado. Usa el micrófono del teclado', 'start');
    }
    // Si el micrófono no llega a arrancar (escucha anterior bloqueada), se reintenta con uno nuevo
    clearTimeout(startWatch);
    startWatch = setTimeout(() => {
      if (started || finished) return;
      if (attempts < 2) retry(rec, 0);
      else finish('error', 'El micrófono no responde. Cierra Ritmo del todo y vuelve a abrirla', 'stuck');
    }, START_MS);
    armSilence(WAIT_MS);
  }

  const api = {
    stop,
    abort: () => { if (finished) return; finished = true; clearAll(); detach(r); release(r); if (active === api) active = null; onEnd && onEnd(text.trim(), true); },
  };
  active = api;
  // Si la escucha anterior aún está soltando el micrófono, se espera a que acabe; si no, no oye nada
  if (releasing) releasing.then(() => { if (!finished) begin(); }); else begin();
  return api;
}
