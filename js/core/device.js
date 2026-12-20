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

/* Nombre del teléfono para «Información del teléfono».
   Android: versión y modelo (Chrome lo da con userAgentData; si no, lo que diga el texto del navegador).
   iPhone: Apple no da el modelo, así que se deduce por el tamaño de pantalla, y la versión de iOS. */
const IPHONES = {
  '320x568': 'iPhone SE (1.ª) o 5s',
  '375x667': 'iPhone SE, 8 o anterior',
  '375x812': 'iPhone X, XS, 11 Pro o mini',
  '414x896': 'iPhone XR, XS Max u 11',
  '390x844': 'iPhone 12, 13 o 14',
  '428x926': 'iPhone 12/13 Pro Max o 14 Plus',
  '393x852': 'iPhone 14 Pro, 15 o 16',
  '430x932': 'iPhone 14 Pro Max, 15 Plus, 15 Pro Max o 16 Plus',
  '402x874': 'iPhone 16 Pro o 17',
  '440x956': 'iPhone 16 Pro Max o 17 Pro Max',
  '420x912': 'iPhone Air',
};

export async function phoneName() {
  if (isAndroid) {
    let ver = (ua.match(/Android\s([\d.]+)/i) || [])[1] || '';
    let model = (ua.match(/Android[^;)]*;\s*([^;)]+?)(?:\s+Build\/[^;)]*)?[;)]/i) || [])[1] || '';
    try {
      if (navigator.userAgentData && navigator.userAgentData.platform === 'Android' && navigator.userAgentData.getHighEntropyValues) {
        const v = await navigator.userAgentData.getHighEntropyValues(['model', 'platformVersion']);
        if (v.model) model = v.model;
        if (v.platformVersion) ver = v.platformVersion.replace(/(\.0)+$/, '');
      }
    } catch (e) {}
    if (/^(K|wv)$/i.test(model.trim())) model = '';
    if (/^SM-/i.test(model.trim())) model = 'Samsung ' + model.trim();
    return [`Android${ver ? ' ' + ver : ''}`, model.trim()].filter(Boolean).join(' · ');
  }
  if (isIOS) {
    const safariVer = (ua.match(/Version\/(\d+(?:\.\d+)?)/) || [])[1];
    const osVer = ((ua.match(/OS (\d+(?:_\d+)*) like Mac/) || [])[1] || '').replace(/_/g, '.');
    // Desde iOS 26 el sistema dice siempre «18.6»: entonces solo sabemos que es 18.6 o más nuevo.
    const ios = safariVer && +safariVer >= 26 ? `iOS ${safariVer}` : osVer ? `iOS ${osVer}${osVer === '18.6' ? ' o más nuevo' : ''}` : 'iOS';
    const w = Math.min(screen.width, screen.height), hgt = Math.max(screen.width, screen.height);
    const isPad = /iPad/i.test(ua) || !/iPhone|iPod/i.test(ua);
    const model = isPad ? 'iPad' : IPHONES[`${w}x${hgt}`] || 'iPhone';
    return `${model} · ${ios}`;
  }
  return 'Ordenador u otro';
}
