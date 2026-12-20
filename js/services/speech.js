// Dictado por voz con el reconocimiento del propio iPhone (Safari).
// Pensado para los fallos típicos de iOS: se corta en las pausas, repite trozos o termina sin texto "final".
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
export const speechSupported = () => !!SR;

const SILENCE_MS = 1800;   // tras hablar, si te callas este rato, termina solo
const WAIT_MS = 8000;      // si no dices nada en este rato, se para
const MAX_MS = 30000;      // tope de seguridad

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

export function listen({ onText, onEnd, onError }) {
  const r = new SR();
  r.lang = 'es-ES'; r.interimResults = true; r.continuous = true; r.maxAlternatives = 1;
  let text = '', ended = false, heard = false, restarts = 0;
  const t0 = Date.now();
  let timer = null;
  const arm = (ms) => { clearTimeout(timer); timer = setTimeout(() => { try { r.stop(); } catch (e) {} }, ms); };
  const cap = setTimeout(() => { try { r.stop(); } catch (e) {} }, MAX_MS);

  r.onresult = (e) => {
    // Se reconstruye siempre todo el texto desde el principio: así no se pierden ni se duplican palabras.
    const chunks = [];
    for (let i = 0; i < e.results.length; i++) chunks.push(e.results[i][0].transcript);
    const t = joinChunks(chunks);
    if (!t) return;
    heard = true; text = t;
    onText && onText(text);
    arm(SILENCE_MS);
  };
  r.onerror = (e) => {
    if (e.error === 'aborted' || (e.error === 'no-speech' && heard)) return;
    ended = true; cleanup();
    const msg = {
      'not-allowed': 'Necesito permiso para el micrófono. Actívalo en Ajustes del iPhone › Safari › Micrófono',
      'service-not-allowed': 'El dictado no funciona aquí. Usa el micrófono del teclado',
      'no-speech': 'No te he oído. Toca el micrófono y habla cerca',
      'audio-capture': 'No encuentro el micrófono',
      network: 'El dictado necesita conexión a internet',
    }[e.error] || 'No se pudo escuchar. Prueba otra vez';
    onError && onError(msg, e.error);
  };
  r.onend = () => {
    if (ended) return;
    // iOS a veces termina al instante sin oír nada: se reintenta una vez.
    if (!heard && restarts < 1 && Date.now() - t0 < 1500) {
      restarts++;
      try { r.start(); return; } catch (e) {}
    }
    ended = true; cleanup();
    onEnd && onEnd(text.trim());
  };
  function cleanup() { clearTimeout(timer); clearTimeout(cap); }

  try { r.start(); arm(WAIT_MS); }
  catch (e) { ended = true; cleanup(); onError && onError('No se pudo iniciar el dictado. Usa el micrófono del teclado', 'start'); }
  return {
    stop: () => { try { r.stop(); } catch (e) {} },
    abort: () => { ended = true; cleanup(); try { r.abort(); } catch (e) {} },
  };
}
