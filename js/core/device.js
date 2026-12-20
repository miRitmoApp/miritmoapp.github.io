// Qué teléfono es, para dar instrucciones que cuadren (iPhone o Android).
const ua = navigator.userAgent || '';
export const isIOS = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isAndroid = /Android/i.test(ua);
/** ¿Está abierta como app instalada (desde el icono)? */
export const isInstalled = () => window.navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
/** Navegadores de dentro de otras apps (Instagram, Facebook, TikTok…): no guardan bien los datos ni dejan entrar en Google. */
export const isInAppBrowser = /FBAN|FBAV|Instagram|Line\/|musical_ly|TikTok|Snapchat|; wv\)/i.test(ua);
export const isMobile = isIOS || isAndroid;

/** Nombre del navegador, para la información del teléfono en Ajustes. */
export function browserName() {
  const u = ua;
  if (/Instagram/i.test(u)) return 'Dentro de Instagram';
  if (/FBAN|FBAV/i.test(u)) return 'Dentro de Facebook';
  if (/TikTok|musical_ly/i.test(u)) return 'Dentro de TikTok';
  if (/\bGSA\//.test(u)) return 'Dentro de la app de Google';
  if (/; wv\)/.test(u)) return 'Dentro de otra app (WhatsApp, Gmail…)';
  if (/SamsungBrowser/i.test(u)) return 'Samsung Internet';
  if (/MiuiBrowser/i.test(u)) return 'Navegador de Xiaomi';
  if (/HuaweiBrowser/i.test(u)) return 'Navegador de Huawei';
  if (/EdgA|EdgiOS|Edg\//i.test(u)) return 'Edge';
  if (/OPR|Opera/i.test(u)) return 'Opera';
  if (/Firefox|FxiOS/i.test(u)) return 'Firefox';
  if (/CriOS|Chrome/i.test(u)) return 'Chrome';
  if (/Safari/i.test(u)) return 'Safari';
  return 'Otro';
}
