// Un Google Calendar de mentira, para probar Ritmo sin tocar ninguna cuenta. Hace lo que hace el de verdad con lo que usa
// Ritmo: rechaza avisos en negativo, reparte los eventos que se repiten, hereda las notas de la serie y mezcla al editar.
const pad = (n) => String(n).padStart(2, '0');
const dayOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const at = (x) => new Date(x.date ? `${x.date}T00:00:00` : x.dateTime);
const plus = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const DOW = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

let n = 0;
export function makeGoogle({ defaults = [{ method: 'popup', minutes: 30 }], now = () => Date.now() } = {}) {
  const db = new Map(), log = []; let clock = 0, down = false;
  const stamp = () => new Date(now() + (clock += 1000)).toISOString();
  const merge = (a, b) => { const o = { ...a }; for (const [k, v] of Object.entries(b)) { if (v === null) delete o[k]; else if (v && typeof v === 'object' && !Array.isArray(v)) o[k] = merge(o[k] && typeof o[k] === 'object' ? o[k] : {}, v); else o[k] = v; } return o; };

  /** Los días de una serie, con los que se cambiaron o se borraron aparte. */
  function instances(m) {
    const rule = m.recurrence[0], get = (k) => (new RegExp(`${k}=([^;]+)`).exec(rule) || [])[1], every = +(get('INTERVAL') || 1);
    const start = at(m.start), length = at(m.end) - start, count = +(get('COUNT') || 0), until = get('UNTIL'), days = (get('BYDAY') || DOW[start.getDay()]).split(',');
    const [y, mo, da, ...hms] = until ? until.replace(/\D/g, '').replace(/^(\d{4})(\d\d)(\d\d)(\d\d)?(\d\d)?(\d\d)?.*/, '$1 $2 $3 $4 $5 $6').trim().split(' ').map(Number) : [];
    const last = until ? (hms.length ? new Date(Date.UTC(y, mo - 1, da, ...hms)) : new Date(y, mo - 1, da, 23, 59)) : null, out = [];
    for (let i = 0; i < 1500; i++) {
      const d = plus(start, i); if (last && d > last || (count && out.length >= count)) break;
      const hit = { DAILY: i % every === 0, WEEKLY: days.includes(DOW[d.getDay()]) && Math.floor((i + (start.getDay() + 6) % 7) / 7) % every === 0, MONTHLY: d.getDate() === start.getDate(), YEARLY: d.getDate() === start.getDate() && d.getMonth() === start.getMonth() }[get('FREQ')];
      if (!hit) continue;
      const when = (x) => (m.start.date ? { date: dayOf(x) } : { dateTime: x.toISOString(), timeZone: m.start.timeZone });
      const { recurrence, ...rest } = m, id = `${m.id}_${dayOf(d).replaceAll('-', '')}`;
      const own = { ...rest, id, recurringEventId: m.id, originalStartTime: when(d), start: when(d), end: when(m.start.date ? plus(d, Math.round(length / 864e5)) : new Date(+d + length)) };
      out.push(db.has(id) ? merge(own, db.get(id)) : own);
    }
    return out;
  }
  const all = () => [...db.values()].filter((e) => !e.recurringEventId).flatMap((e) => (e.recurrence ? instances(e) : [e])).filter((e) => e.status !== 'cancelled');
  const find = (id) => { const [root] = id.split('_'); return db.has(root) && db.get(root).recurrence && id !== root ? instances(db.get(root)).find((e) => e.id === id) : db.get(id); };
  const bad = (b) => ((b.reminders && b.reminders.overrides) || []).some((r) => r.minutes < 0 || r.minutes > 40320);
  const alive = (e) => e && e.status !== 'cancelled';

  /** Contesta a una petición: { status, body }. */
  function handle(method, url, body) {
    if (down) return { status: 500, body: { error: { message: 'Backend Error' } } };
    const u = new URL(url), q = u.searchParams, id = decodeURIComponent((/\/events\/([^/?]+)/.exec(u.pathname) || [])[1] || '');
    if (/calendarList/.test(u.pathname)) return { status: 200, body: { id: 'x@example.com', items: [{ id: 'primary', summary: 'Prueba', primary: true }] } };
    const from = q.get('timeMin') ? +new Date(q.get('timeMin')) : -Infinity, to = q.get('timeMax') ? +new Date(q.get('timeMax')) : Infinity;
    const inside = (l) => l.filter((e) => at(e.start) < to && at(e.end) > from).sort((a, b) => at(a.start) - at(b.start));
    if (method === 'GET' && /\/instances$/.test(u.pathname)) return { status: 200, body: { items: inside(instances(db.get(id)).filter(alive)).slice(0, +q.get('maxResults') || 250) } };
    if (method === 'GET' && !id) {
      let l = inside(q.get('singleEvents') ? all() : [...db.values()].filter((e) => alive(e)));
      if (q.get('q')) l = l.filter((e) => `${e.summary} ${e.location || ''}`.toLowerCase().includes(q.get('q').toLowerCase()));
      if (q.get('privateExtendedProperty')) { const [k, v] = q.get('privateExtendedProperty').split(/=(.*)/); l = l.filter((e) => e.extendedProperties && e.extendedProperties.private && e.extendedProperties.private[k] === v); }
      return { status: 200, body: { items: JSON.parse(JSON.stringify(l)), defaultReminders: defaults } };
    }
    const cur = id ? find(id) : null;
    if (method === 'GET') return cur ? { status: 200, body: cur } : { status: 404, body: { error: { message: 'Not Found' } } };
    log.push({ method, id, body });
    if (method === 'POST') { if (bad(body)) return { status: 400, body: { error: { message: 'Invalid reminder' } } }; const e = { id: `e${++n}`, status: 'confirmed', reminders: { useDefault: true }, updated: stamp(), ...body }; db.set(e.id, e); return { status: 200, body: e }; }
    if (!alive(cur)) return { status: cur ? 410 : 404, body: { error: { message: 'Not Found' } } };
    if (method === 'PATCH') { if (bad(body)) return { status: 400, body: { error: { message: 'Invalid reminder' } } }; const e = { ...merge(cur, body), updated: stamp() }; if (!e.start.date === !e.start.dateTime) return { status: 400, body: { error: { message: 'Invalid start time' } } }; db.set(id, e); return { status: 200, body: e }; }
    if (method === 'DELETE') { if (cur.recurringEventId) db.set(id, { ...cur, status: 'cancelled' }); else { db.set(id, { ...cur, status: 'cancelled' }); for (const [k, e] of db) if (e.recurringEventId === id) db.delete(k); } return { status: 204, body: null }; }
    return { status: 404, body: {} };
  }
  return { db, log, handle, all, down: (v) => { down = v; }, /** Un cambio hecho a mano en Google Calendar. */ touch: (id, body) => handle('PATCH', `https://g/calendars/primary/events/${id}`, body), erase: (id) => handle('DELETE', `https://g/calendars/primary/events/${id}`),
    fetch: async (url, init = {}) => { const r = handle(init.method || 'GET', String(url), init.body ? JSON.parse(init.body) : null); return { ok: r.status < 300, status: r.status, json: async () => JSON.parse(JSON.stringify(r.body)) }; } };
}
