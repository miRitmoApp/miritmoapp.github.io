// Qué teléfono es, para dar instrucciones que cuadren (iPhone o Android).
const ua = navigator.userAgent || '';
export const isIOS = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isAndroid = /Android/i.test(ua);
/** ¿Está abierta como app instalada (desde el icono)? */
export const isInstalled = () => window.navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
/** Navegadores de dentro de otras apps (Instagram, Facebook, TikTok…): no guardan bien los datos ni dejan entrar en Google. */
export const isInAppBrowser = /FBAN|FBAV|Instagram|Line\/|musical_ly|TikTok|Snapchat|; wv\)/i.test(ua);
export const isMobile = isIOS || isAndroid;
