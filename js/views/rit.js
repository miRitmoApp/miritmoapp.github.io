// Rit: la mascota que te saluda en Inicio y la conversación con él.
// Le dictas (o le escribes) y, antes de apuntar nada, te enseña lo que ha entendido: con hora va al calendario; si se
// repite o no tiene hora, a tareas. También apunta gastos y contesta preguntas sobre tus datos. Todo con reglas, sin IA
// de pago: qué quiere decir la frase → services/intent.js y services/nlp.js · las tarjetas → rit-plan.js · las
// respuestas → rit-answers.js.
import { h, haptic, fill } from '../core/dom.js';
import { get } from '../core/store.js';
import { quote, lang } from '../core/i18n.js';
import { hhmm } from '../core/dates.js';
import { icon } from '../ui/icons.js';
import { openSheet } from '../ui/sheet.js';
import { toast } from '../ui/toast.js';
import { createRit } from '../ui/rit.js';
import { readIntent } from '../services/intent.js';
import { understand, unfinished } from '../services/nlp.js';
import { speechSupported, listen } from '../services/speech.js';
import { guessCategory as merchantCategory } from '../domain/pay.js';
import * as Tasks from '../domain/tasks.js';
import * as Events from '../domain/events.js';
import { plansFrom, expensePlan, titleOf, headline, planCard, planOptions, editPlan, switchKind, switchLabel, savePlan } from './rit-plan.js';
import { answer } from './rit-answers.js';

const pick = (l) => l[Math.floor(Math.random() * l.length)];

/** Lo que dice Rit en Inicio, según la hora y tu día. */
function ritLine() {
  const now = new Date(), hr = now.getHours();
  const day = Tasks.forDay(); const left = day.filter((x) => !x.done).length;
  const evs = Events.on(now).filter((e) => e.allDay || e.end > now);
  const next = evs.find((e) => !e.allDay);
  if (hr >= 23 || hr < 6) return left ? `Es tarde. Mañana seguimos con ${left === 1 ? 'la tarea que queda' : `las ${left} tareas`}` : 'Todo hecho por hoy. A descansar';
  if (next) return `Lo siguiente: ${next.title} a las ${hhmm(next.start)}${left ? ` · ${left} ${left === 1 ? 'tarea' : 'tareas'} pendientes` : ''}`;
  if (left) return left === 1 ? 'Te queda 1 tarea hoy. ¿Te apunto algo más?' : `Te quedan ${left} tareas hoy. ¿Te apunto algo más?`;
  if (day.length) return '¡Día completado! ¿Planeamos mañana?';
  return hr < 13 ? '¿Qué hacemos hoy? Dímelo y te lo apunto' : 'Dime qué quieres apuntar y me encargo';
}

export function ritCard() {
  const rit = createRit({ size: 52 });
  return h('button', { class: 'card rit-card tappable', onclick: () => { haptic(); openRit(); } },
    rit.el,
    h('div', { class: 'rit-card-main' },
      h('div', { class: 'rit-card-name' }, 'Rit'),
      h('div', { class: 'rit-card-text' }, ritLine())),
    h('span', { class: 'rit-card-mic' }, icon('mic')));
}

/** La conversación con Rit. prefer: 'event' cuando se abre desde el calendario (lo que digas va ahí si no pides otra cosa). */
export function openRit({ prefer = null } = {}) {
  let rec = null;       // la escucha en marcha
  let plans = [];       // lo que se ha entendido y aún no se ha apuntado
  let said = '';        // la frase entera
  let half = '';        // «mañana a las 5»: se sabe cuándo, falta qué
  let typed = false;    // hay texto escrito a mano sin enviar
  let turn = 0;         // cada frase nueva anula lo que quedara en marcha de la anterior

  const rit = createRit({ size: 96 });
  const bubble = h('div', { class: 'rit-say', 'aria-live': 'polite' });
  const heard = h('div', { class: 'rit-heard', 'data-empty': 'true' });
  const result = h('div', { class: 'rit-result' });
  const input = h('input', { class: 'input rit-input', placeholder: 'O escríbelo aquí…', enterkeyhint: 'go', autocomplete: 'off',
    oninput: () => { typed = !!input.value.trim(); drawMic(); },
    onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); send(); } } });
  const mic = h('button', { class: 'rit-mic', onclick: () => (typed && !rec ? send() : toggleMic()) });
  const sh = openSheet({ title: '', body: [
    h('div', { class: 'rit-stage' }, rit.el, bubble),
    heard, result,
    h('div', { class: 'rit-input-row' }, input, mic),
    h('div', { class: 'rit-examples small faint' }, 'Prueba: «el jueves dentista a las 5, avísame un día antes» · «12 € en la cena» · «¿qué tengo mañana?»'),
  ], onClose: () => { turn++; if (rec) rec.abort(); } });
  sh.el.classList.add('rit-sheet');

  function say(text) { bubble.textContent = text; bubble.classList.remove('pop'); void bubble.offsetWidth; bubble.classList.add('pop'); }
  function showHeard(text) { heard.dataset.empty = String(!text); heard.textContent = text ? quote(text) : ''; }
  function show(...els) { fill(result, els); sh.el.classList.toggle('has-result', !!els.length); }
  function drawMic() {
    const up = typed && !rec;
    fill(mic, icon(up ? 'send' : 'mic')); mic.setAttribute('aria-label', up ? 'Enviar' : 'Hablar con Rit');
    mic.classList.toggle('is-listening', !!rec);
  }

  /* ---------- Escuchar ---------- */

  function stopMic() { if (rec) { const r = rec; rec = null; r.abort(); } drawMic(); }

  function send() { stopMic(); input.blur(); read(input.value, false); }

  function toggleMic(prompt = 'Te escucho…') {
    if (!speechSupported()) { say('Aquí no puedo oírte. Escríbemelo abajo'); input.focus(); return; }
    if (rec) { rec.stop(); return; }
    haptic(10); turn++; plans = []; typed = false; show(); showHeard(''); rit.set('listen'); say(prompt);
    rec = listen({
      halfway: (t) => unfinished(t) && !readIntent(t, { lang: lang(), categories: get().categories }), // «¿qué tengo hoy?» ya está entera
      onText: showHeard,
      onEnd: (t, aborted) => {
        rec = null; drawMic();
        if (aborted) { rit.set('idle'); return; }
        if (!t) { rit.set('idle'); say('No te he oído. Toca el micro y habla cerca'); return; }
        input.value = t; read(t, true);
      },
      onError: (msg) => { rec = null; drawMic(); rit.set('idle'); say(msg); },
    });
    drawMic();
  }

  /* ---------- Entender ---------- */

  function read(text, spoken) {
    text = String(text || '').trim(); if (!text) return;
    if (half) { text = complete(half, text); half = ''; }
    said = text; typed = false; drawMic(); showHeard(text); rit.set('think');
    const mine = ++turn;
    setTimeout(async () => {
      if (mine !== turn) return;
      const intent = readIntent(text, { lang: lang(), categories: get().categories });
      rit.set('idle');
      if (intent && intent.kind !== 'expense') {
        plans = []; input.value = '';
        try { await answer(intent, { say, mood: rit.set, show, again, close: () => sh.close() }); } catch (e) { say('No he podido mirarlo. Prueba otra vez'); }
        return;
      }
      if (intent) {
        // Un comercio que Ritmo ya conoce (de Apple Pay) manda sobre las palabras sueltas
        if (intent.categoryId === 'otros' && intent.note) intent.categoryId = merchantCategory(intent.note);
        plans = [expensePlan(text, intent, { prefer })];
      } else plans = plansFrom(text, { prefer });
      if (plans.some((p) => p.kind !== 'expense' && !titleOf(p))) return ask(plans[0], spoken);
      draw();
    }, 450);
  }

  /** «Mañana a las 5» + «dentista». Si la segunda vez se ha dicho la frase entera, vale la segunda. */
  function complete(before, now) {
    const x = understand(now);
    return x.task.title && x.event.understood ? now : `${before}, ${now}`;
  }

  /** Falta saber qué es. Si se ha oído cuándo, no hay que repetirlo: Rit pregunta solo lo que falta y vuelve a escuchar. */
  function ask(p, spoken) {
    plans = []; show(); input.value = '';
    if (!p.dated) { say('No he pillado qué es. ¿Me lo repites?'); return; }
    half = said;
    const question = 'Vale, ¿y qué es?';
    say(question);
    if (!spoken) return;
    const mine = turn; setTimeout(() => { if (mine === turn && !rec) { const keep = said; toggleMic(question); showHeard(keep); } }, 900);
  }

  /* ---------- Enseñar lo entendido, antes de apuntarlo ---------- */

  function draw() {
    if (!plans.length) { show(); say('Vale, no apunto nada'); return; }
    if (plans.length > 1) return drawMany();
    const [p] = plans;
    say(headline(p));
    show(planCard(p, { onEdit: () => edit(p), onChange: draw }), ...planOptions(p, draw), h('div', { class: 'rit-actions' },
      h('button', { class: 'btn btn-primary btn-block', onclick: (e) => save(e.currentTarget) }, icon('check'), 'Apúntalo'),
      h('button', { class: 'btn btn-ghost btn-block', onclick: () => { haptic(); switchKind(p); draw(); } }, switchLabel(p))));
  }

  function drawMany() {
    const n = plans.length;
    say(`He entendido ${n} cosas:`);
    show(h('div', { class: 'rit-many' }, plans.map((p) => planCard(p, { onEdit: () => edit(p), onRemove: () => { haptic(); plans = plans.filter((x) => x !== p); draw(); }, onChange: draw }))),
      h('p', { class: 'rit-tip small faint' }, 'Toca cualquiera para corregirla'),
      h('div', { class: 'rit-actions' },
        h('button', { class: 'btn btn-primary btn-block', onclick: (e) => save(e.currentTarget) }, icon('check'), `Apuntar las ${n}`),
        h('button', { class: 'btn btn-ghost btn-block', onclick: () => { haptic(); plans = plansFrom(said, { prefer, whole: true }); draw(); } }, 'Es una sola cosa')));
  }

  /** Corregir: si solo hay una cosa, se apunta desde el mismo formulario; si hay varias, se vuelve a la lista. */
  function edit(p) {
    haptic();
    const single = plans.length === 1;
    editPlan(p, { onChange: draw, label: single ? null : 'Listo', onDone: async () => {
      draw();
      if (!single || p.kind === 'expense') return true;
      const problem = await save();
      if (problem) toast(problem);
      return !problem;
    } });
  }

  /** Apunta todo lo que hay. Si algo falla, lo que ya se ha apuntado sale de la lista. Devuelve el problema, si lo hay. */
  async function save(btn) {
    if (!plans.length) return '';
    if (btn) btn.disabled = true;
    const list = plans, n = list.length; let last = '', left = [...list];
    try {
      for (const p of list) { last = await savePlan(p); left = left.filter((x) => x !== p); }
    } catch (e) {
      const problem = e.message || 'No he podido apuntarlo. Prueba otra vez';
      plans = left; rit.set('idle'); draw(); say(problem);
      return problem;
    }
    plans = []; input.value = ''; showHeard('');
    haptic(16); rit.set('happy'); say(n > 1 ? `¡Hecho! ${n} cosas apuntadas` : last);
    show(again('Apuntar otra cosa'));
    return '';
  }

  const again = (label) => h('div', { class: 'rit-actions' },
    h('button', { class: 'btn btn-secondary btn-block', onclick: () => { rit.set('idle'); toggleMic(); } }, icon('mic'), label),
    h('button', { class: 'btn btn-ghost btn-block', onclick: () => sh.close() }, 'Listo'));

  drawMic();
  say(pick(['¿Qué te apunto?', 'Dime, ¿qué quieres apuntar?', 'Cuéntame, te lo organizo']));
  if (speechSupported()) setTimeout(() => { if (!turn && !rec) toggleMic(); }, 380);
}
