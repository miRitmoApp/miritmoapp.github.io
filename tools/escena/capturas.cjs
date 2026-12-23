// Las capturas de la app que salen en la presentación (conoce/), en cualquier idioma y con datos inventados.
//   node capturas.cjs idioma carpeta [nombre…]          (hace falta la app servida en 127.0.0.1:8131 y Playwright)
// Los móviles del lago:  ini-a ini-b ini-c ini-d rit-evento rit-gasto rit-agenda gastos ninos noche
// La galería:            calendar tasks month room, cada una en claro y en oscuro
// Salen en PNG a 393×852 y doble de nitidez; pantallas.py pone las primeras en el móvil 3D.
const { chromium } = require('playwright'), path = require('path'), { pathToFileURL } = require('url');
const [idioma, carpeta, ...pedidas] = process.argv.slice(2), WEB = 'http://127.0.0.1:8131/';

/* Los nombres inventados de cada idioma. Las tareas y las frases salen de conoce/idiomas/, para que coincidan con la página. */
const GENTE = {
  es: { yo: 'Lucía', peque: 'Leo', planes: ['Desayuno con Ana', 'Comida en familia', 'Clase de guitarra', 'Entreno de fútbol', 'Cena con Marta'], donde: 'Polideportivo', cumple: 'Cumple de Marta', premio: 'Ir al cine',
    gastos: ['Cena', 'Autobús', 'Súper', 'Bocadillo', 'Camiseta', 'Cuaderno', 'Cine', 'Tren'],
    pasos: ['Despejar', 'Ordenar', 'Decorar'], cosas: ['Vaciar el escritorio', 'Ropa de la silla, al armario', 'Una caja para lo que no usas', 'Organizador de cajón', 'Cajas para debajo de la cama', 'Colgar las fotos', 'Lámpara de mesa', 'Una planta'], nota: 'Deja solo lo que usas cada día.' },
  ca: { yo: 'Lucía', peque: 'Leo', planes: ['Esmorzar amb l’Ana', 'Dinar en família', 'Classe de guitarra', 'Entrenament de futbol', 'Sopar amb la Marta'], donde: 'Poliesportiu', cumple: 'Aniversari de la Marta', premio: 'Anar al cinema',
    gastos: ['Sopar', 'Autobús', 'Súper', 'Entrepà', 'Samarreta', 'Llibreta', 'Cinema', 'Tren'],
    pasos: ['Buidar', 'Endreçar', 'Decorar'], cosas: ['Buidar l’escriptori', 'Roba de la cadira, a l’armari', 'Una caixa per al que no fas servir', 'Organitzador de calaix', 'Caixes per a sota el llit', 'Penjar les fotos', 'Llum de taula', 'Una planta'], nota: 'Deixa només el que fas servir cada dia.' },
  en: { yo: 'Lucy', peque: 'Leo', planes: ['Breakfast with Ana', 'Coffee with Grandma', 'Guitar lesson', 'Football practice', 'Film with Marta'], donde: 'Sports centre', cumple: 'Marta’s birthday', premio: 'Trip to the cinema',
    gastos: ['Dinner', 'Bus', 'Groceries', 'Sandwich', 'T-shirt', 'Notebook', 'Cinema', 'Train'],
    pasos: ['Clear out', 'Organise', 'Decorate'], cosas: ['Clear the desk', 'Clothes off the chair', 'A box for things you don’t use', 'Drawer organiser', 'Under-bed boxes', 'Hang the photos', 'Desk lamp', 'A plant'], nota: 'Only leave what you use every day.' },
  fr: { yo: 'Lucie', peque: 'Léo', planes: ['Petit-déj avec Ana', 'Café avec Mamie', 'Cours de guitare', 'Entraînement de foot', 'Ciné avec Marta'], donde: 'Gymnase', cumple: 'Anniversaire de Marta', premio: 'Aller au ciné',
    gastos: ['Dîner', 'Bus', 'Courses', 'Sandwich', 'T-shirt', 'Cahier', 'Ciné', 'Train'],
    pasos: ['Faire le vide', 'Ranger', 'Décorer'], cosas: ['Vider le bureau', 'Vêtements dans l’armoire', 'Une boîte pour le superflu', 'Organiseur de tiroir', 'Boîtes sous le lit', 'Accrocher les photos', 'Lampe de bureau', 'Une plante'], nota: 'Ne laisse que ce que tu utilises chaque jour.' },
  pt: { yo: 'Lúcia', peque: 'Leo', planes: ['Café com a Ana', 'Almoço em família', 'Aula de guitarra', 'Treino de futebol', 'Jantar com a Marta'], donde: 'Pavilhão', cumple: 'Anos da Marta', premio: 'Ir ao cinema',
    gastos: ['Jantar', 'Autocarro', 'Supermercado', 'Sandes', 'T-shirt', 'Caderno', 'Cinema', 'Comboio'],
    pasos: ['Desocupar', 'Arrumar', 'Decorar'], cosas: ['Esvaziar a secretária', 'Roupa da cadeira no armário', 'Uma caixa para o que não usas', 'Organizador de gaveta', 'Caixas debaixo da cama', 'Pendurar as fotos', 'Candeeiro de mesa', 'Uma planta'], nota: 'Deixa só o que usas todos os dias.' },
  it: { yo: 'Lucia', peque: 'Leo', planes: ['Colazione con Ana', 'Caffè con la nonna', 'Lezione di chitarra', 'Allenamento di calcio', 'Cena con Marta'], donde: 'Palestra', cumple: 'Compleanno di Marta', premio: 'Andare al cinema',
    gastos: ['Cena', 'Autobus', 'Spesa', 'Panino', 'Maglietta', 'Quaderno', 'Cinema', 'Treno'],
    pasos: ['Fare spazio', 'Riordinare', 'Decorare'], cosas: ['Svuotare la scrivania', 'Vestiti nell’armadio', 'Una scatola per ciò che non usi', 'Divisorio per cassetti', 'Scatole sotto il letto', 'Appendere le foto', 'Lampada da tavolo', 'Una pianta'], nota: 'Lascia solo quello che usi ogni giorno.' },
  de: { yo: 'Lucie', peque: 'Leo', planes: ['Frühstück mit Ana', 'Kaffee mit Oma', 'Gitarrenstunde', 'Fußballtraining', 'Kino mit Marta'], donde: 'Sporthalle', cumple: 'Martas Geburtstag', premio: 'Ins Kino gehen',
    gastos: ['Abendessen', 'Bus', 'Einkauf', 'Sandwich', 'T-Shirt', 'Heft', 'Kino', 'Zug'],
    pasos: ['Freiräumen', 'Ordnen', 'Dekorieren'], cosas: ['Schreibtisch leeren', 'Kleidung in den Schrank', 'Eine Kiste für Unbenutztes', 'Schubladeneinsatz', 'Boxen unters Bett', 'Fotos aufhängen', 'Tischlampe', 'Eine Pflanze'], nota: 'Lass nur liegen, was du täglich brauchst.' },
};

/* Cada captura: a qué hora, en qué pantalla, cuántas tareas van hechas y qué se hace antes de la foto */
const rit = (frase) => ({ hora: '10:05', hechas: 1, haz: async (p, { di }) => { await p.evaluate(() => import('/js/views/rit.js').then((m) => m.openRit())); await p.waitForTimeout(500); await p.fill('.rit-input', di(frase).replace(/^[«“„]\s*|\s*[»”“]$/g, '')); await p.press('.rit-input', 'Enter'); await p.waitForSelector('.rit-result > *'); await p.waitForTimeout(500); } });
const galeria = { hora: '10:05', hechas: 1, solo: true };
const TOMAS = {
  'ini-a': { hora: '8:20', hechas: 1 }, 'ini-b': { hora: '14:05', hechas: 2 }, 'ini-c': { hora: '20:45', hechas: 3 }, 'ini-d': { hora: '23:30', hechas: 4, oscuro: true },
  'rit-evento': rit('«El lunes, dentista a las 5»'), 'rit-gasto': rit('«12 € en la cena»'), 'rit-agenda': rit('«¿Qué tengo mañana?»'),
  gastos: { hora: '18:05', ver: 'money', hechas: 1 }, ninos: { hora: '20:50', ver: 'kids', hechas: 1 }, noche: { hora: '23:30', ver: 'sleep', hechas: 1, oscuro: true },
};
for (const oscuro of [false, true]) {
  const t = oscuro ? '-dark' : '-light';
  for (const ver of ['tasks', 'room']) TOMAS[ver + t] = { ...galeria, ver, oscuro };
  TOMAS['calendar' + t] = { ...galeria, ver: 'calendar', oscuro, haz: (p) => p.evaluate(() => document.querySelector('.banner').remove()) }; // como quien ya tiene su Google Calendar puesto
  TOMAS['month' + t] = { ...galeria, oscuro, haz: async (p) => { await p.evaluate(() => import('/js/views/month.js').then((m) => m.openMonth())); await p.waitForTimeout(500); } };
}

/** Rellena la app: se ejecuta dentro de la página. El día es el jueves 20 de mayo de 2027. */
async function rellena({ g, tareas, hechas, solo, idioma }) {
  const s = await import('/js/core/store.js'), { CHANGELOG } = await import('/js/data/changelog.js'), dia = (d, m = 5) => `2027-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`, a = (d, h, min = 0) => new Date(2027, 4, d, h, min).toISOString();
  const plan = (id, title, d, de, hasta, location = '') => ({ id, title, start: a(d, Math.floor(de), de % 1 * 60), end: a(d, Math.floor(hasta), hasta % 1 * 60), allDay: false, location, note: '' });
  const nunca = { type: 'none', days: [] }, dias = Array.from({ length: 20 }, (_, i) => i + 1), laborable = (d) => ![0, 6].includes(new Date(2027, 4, d).getDay());
  s.update((x) => {
    Object.assign(x.settings, { lang: idioma, onboarded: true, name: g.yo, seenVersion: CHANGELOG[0].version, reviewSeen: dia(20), weekSeen: dia(17), tours: Object.fromEntries(['home', 'calendar', 'tasks', 'money', 'room', 'kids', 'parents', 'sleep'].map((k) => [k, 1])) });
    // Tareas: dos de un día y dos que se repiten; en la portada las cuatro son de hoy
    x.tasks = tareas.map((title, i) => ({ id: `t${i}`, title, note: '', date: solo && i > 1 ? null : dia(20), repeat: solo && i > 1 ? { type: i === 2 ? 'daily' : 'weekdays', days: [] } : nunca, done: i < hechas, doneAt: i < hechas ? a(20, 8) : null, createdAt: new Date(2027, 3, 30, 9).toISOString() }));
    x.completions = solo ? Object.fromEntries(dias.slice(0, 19).map((d) => [dia(d), ['t2', 't3'].filter((id) => (id === 't2' ? d !== 11 : laborable(d) && d !== 5))])) : {};
    x.events = solo
      ? [plan('g', g.planes[2], 20, 16.5, 17.25), plan('f', g.planes[3], 20, 18, 19.5, g.donde), plan('c', g.cumple, 21, 17, 19), ...[8, 11, 13, 14, 17, 18, 22, 23, 24, 25, 27].map((d, i) => plan(`o${i}`, g.planes[i % 5], d, 18, 19))]
      : [[9, 9.75], [14.5, 15.5], [16.5, 17.25], [18, 19.5], [21.5, 23]].map(([de, hasta], i) => plan(`e${i}`, g.planes[i], 20, de, hasta)).concat(plan('c', g.cumple, 21, 17, 19));
    x.expenses = [[12.5, 'comida', 20], [1.1, 'transporte', 20], [18.41, 'comida', 18], [8.3, 'comida', 15], [29.99, 'compras', 13], [9, 'compras', 10], [17.99, 'ocio', 8], [8.4, 'transporte', 6]].map(([amount, categoryId, d], i) => ({ id: `d${i}`, amount, categoryId, note: g.gastos[i], date: dia(d), createdAt: a(d, 13) }));
    x.expenses.push({ id: 'antes', amount: 95, categoryId: 'comida', note: g.gastos[2], date: dia(12, 4), createdAt: a(1, 1) }); x.budget = 150;
    const [vaciar, ropa, caja, cajon, bajo, fotos, lampara, planta] = g.cosas, cosa = (id, stepId, title, type, mas) => ({ id, stepId, title, note: '', type, price: 0, store: '', link: '', optional: false, done: false, doneAt: null, createdAt: a(1, 9), ...mas });
    x.room = { ...x.room, planId: 'muestra', planDismissed: true, steps: g.pasos.map((title, i) => ({ id: `p${i}`, title, hint: '' })), ideas: [cosa('a', 'p0', vaciar, 'order', { note: g.nota, done: true, doneAt: a(18, 9) }), cosa('b', 'p0', ropa, 'order', { done: true, doneAt: a(19, 9) }), cosa('c', 'p0', caja, 'order'),
      cosa('d', 'p1', cajon, 'buy', { price: 12 }), cosa('e', 'p1', bajo, 'buy', { price: 16 }), cosa('f', 'p2', fotos, 'deco'), cosa('g', 'p2', lampara, 'buy', { price: 25 }), cosa('h', 'p2', planta, 'deco')] };
    const mision = (id, kind, zone, emoji, title, hecha) => ({ id, kidId: 'k', kind, zone, emoji, title, stars: 1, days: [1, 2, 3, 4, 5, 6, 7], done: kind === 'room' && hecha, doneDay: hecha ? dia(20) : null, doneAt: hecha ? a(20, 8) : null, createdAt: a(1, 9) });
    x.kids = { ...x.kids, active: 'k', list: [{ id: 'k', name: g.peque, avatar: '🦊', stars: 22, earned: 46, prize: { title: g.premio, goal: 30 }, createdAt: a(1, 9), streak: { count: 4, best: 4, last: dia(19), shields: 1, days: [16, 17, 18, 19].map((d) => dia(d)), got: [3] } }],
      missions: [mision('m0', 'room', 'bed', '🛏️', 'Estirar el edredón', true), mision('m1', 'room', 'toys', '🧩', 'Recoger los juguetes del suelo'), mision('m2', 'room', 'clothes', '🧺', 'Ropa sucia al cesto'), mision('m3', 'room', 'desk', '🎒', 'Mochila preparada para mañana'), mision('m4', 'home', null, '🍽️', 'Poner la mesa'), mision('m5', 'home', null, '🐶', 'Dar de comer a la mascota'), mision('m6', 'home', null, '🦷', 'Lavarme los dientes')], log: { [dia(20)]: ['m5', 'm6'] } };
    x.sleep = { setup: true, age: 'young', bed: '23:30', wake: '07:30', routine: {}, reminder: null, log: Object.fromEntries([['23:30', '07:45'], ['23:45', '08:15'], ['23:45', '08:15'], ['23:45', '07:30'], ['22:50', '07:30'], ['23:20', '07:30'], ['23:40', '07:30']].map(([bed, wake], i) => [dia(14 + i), { bed, wake, q: i ? 4 : 5 }])) };
    x.streak = { count: 12, best: 12, last: dia(20), days: dias.slice(8).map((d) => dia(d)) };
  });
  await new Promise((r) => setTimeout(r, 200));
}

/** La barra de estado del iPhone, dibujada encima. */
function barra({ hora, tinta }) {
  const d = document.createElement('div'), abajo = matchMedia('(prefers-color-scheme: dark)').matches ? '#fff' : '#0A0A0A';
  d.innerHTML = `<div style="position:fixed;inset:0 0 auto;height:54px;z-index:9999;color:${tinta};font:600 17px/22px 'Inter Web',Inter,-apple-system,system-ui;pointer-events:none"><span style="position:absolute;left:52px;top:19px;letter-spacing:-.02em">${hora}</span><i style="position:absolute;left:50%;top:11px;width:122px;height:36px;margin-left:-61px;border-radius:20px;background:#000"></i><svg style="position:absolute;right:26px;top:23px" width="80" height="14" viewBox="0 0 80 14" fill="${tinta}"><rect y="8.5" width="3.2" height="4.5" rx=".9"/><rect x="5" y="6" width="3.2" height="7" rx=".9"/><rect x="10" y="3.3" width="3.2" height="9.7" rx=".9"/><rect x="15" y=".6" width="3.2" height="12.4" rx=".9"/><path d="M33 3.1c2.4 0 4.5.9 6.1 2.4l1.3-1.4A10.6 10.6 0 0 0 33 1.2c-2.9 0-5.5 1.1-7.4 2.9l1.3 1.4A8.8 8.8 0 0 1 33 3.1zm0 4c1.3 0 2.5.5 3.4 1.3l1.4-1.4a6.7 6.7 0 0 0-9.6 0l1.4 1.4c.9-.8 2.1-1.3 3.4-1.3zm2.1 2.7a3 3 0 0 0-4.2 0L33 12z"/><rect x="50.5" y="1" width="23" height="12" rx="3.8" fill="none" stroke="${tinta}" stroke-opacity=".5"/><rect x="52" y="2.5" width="18" height="9" rx="2.5"/><path d="M75 5v4c.9-.4 1.4-1.1 1.4-2S75.9 5.4 75 5z" fill-opacity=".6"/></svg><i style="position:fixed;left:50%;bottom:8px;width:134px;height:5px;margin-left:-67px;border-radius:3px;background:${abajo}"></i></div>`;
  document.body.append(d);
}

(async () => {
  const dicc = idioma === 'es' ? {} : (await import(pathToFileURL(path.join(__dirname, `../../conoce/idiomas/${idioma}.js`)).href)).default, di = (s) => dicc[s] || s;
  const tareas = ['Comprar regalo de Marta', 'Llamar al dentista', 'Sacar al perro', 'Estudiar inglés'].map(di);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const una = async (nombre) => {
    const { hora, hechas, ver = 'home', oscuro, solo = !nombre.startsWith('ini'), haz } = TOMAS[nombre], [H, M] = hora.split(':').map(Number);
    const c = await b.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, timezoneId: 'Europe/Madrid', locale: 'es-ES', reducedMotion: 'reduce', colorScheme: oscuro ? 'dark' : 'light', serviceWorkers: 'block' }), p = await c.newPage();
    await c.route(/google|gstatic/, (r) => (r.request().url().startsWith(WEB) ? r.continue() : r.abort())); p.on('pageerror', (e) => console.log(idioma, nombre, 'ERROR', e.message));
    await p.clock.setFixedTime(new Date(Date.UTC(2027, 4, 20, H - 2, M)));
    await p.addInitScript((idioma) => {
      const st = document.createElement('style'); st.textContent = ':root{--safe-top:59px!important;--safe-bottom:34px!important}'; (function pon() { if (document.documentElement) document.documentElement.append(st); else setTimeout(pon, 0); })();
      try { localStorage.setItem('ritmo:lang', idioma); localStorage.setItem('ritmo:installSnooze', '9999999999999'); localStorage.setItem('ritmo:backupSnooze', '9999999999999'); } catch (e) {}
    }, idioma);
    await p.goto(WEB); await p.waitForSelector('.tab'); await p.evaluate(rellena, { g: GENTE[idioma], tareas, hechas, solo, idioma });
    await p.goto('about:blank'); await p.goto(`${WEB}#${ver}`); await p.waitForSelector('.tab');
    const paisaje = ver === 'home'; if (paisaje) await p.waitForSelector('.sc.is-live', { timeout: 20000 }); await p.waitForTimeout(paisaje ? 1400 : 700);
    if (haz) await haz(p, { di });
    await p.evaluate(barra, { hora, tinta: oscuro || paisaje ? '#fff' : '#0A0A0A' }); await p.waitForTimeout(150);
    await p.screenshot({ path: path.join(carpeta, `${nombre}.png`) }); await c.close();
  };
  const cola = pedidas.length ? pedidas : Object.keys(TOMAS); await Promise.all([1, 2, 3, 4].map(async () => { while (cola.length) await una(cola.shift()); })); await b.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
