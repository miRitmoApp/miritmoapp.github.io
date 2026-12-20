// Dictado por voz con el reconocimiento del propio iPhone (Safari).
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
export const speechSupported = () => !!SR;

export function listen({ onText, onEnd, onError }) {
  const r = new SR();
  r.lang = 'es-ES'; r.interimResults = true; r.continuous = false; r.maxAlternatives = 1;
  let finalText = '', stopped = false;
  r.onresult = (e) => {
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const t = e.results[i][0].transcript;
      if (e.results[i].isFinal) finalText += t; else interim += t;
    }
    onText((finalText + ' ' + interim).replace(/\s+/g, ' ').trim(), !interim);
  };
  r.onerror = (e) => {
    const msg = { 'not-allowed': 'Necesito permiso para usar el micrófono', 'service-not-allowed': 'El dictado no está disponible aquí', 'no-speech': 'No te he oído. Prueba otra vez', 'audio-capture': 'No encuentro el micrófono', network: 'El dictado necesita conexión' }[e.error] || 'No se pudo escuchar';
    if (e.error !== 'aborted') onError && onError(msg, e.error);
  };
  r.onend = () => { if (!stopped) { stopped = true; onEnd && onEnd(finalText.trim()); } };
  try { r.start(); } catch (e) { onError && onError('No se pudo iniciar el dictado'); }
  return { stop: () => { try { r.stop(); } catch (e) {} }, abort: () => { stopped = true; try { r.abort(); } catch (e) {} } };
}
