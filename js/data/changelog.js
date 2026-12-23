// Novedades de cada versión. La primera es la que se enseña en Inicio al actualizar.
// Para una versión nueva: añade un bloque arriba del todo (y sube VERSION en settings.js y sw.js).
export const CHANGELOG = [
  {
    version: '2.11.0', date: '2026-12-23', title: 'También en catalán',
    items: [
      { emoji: '🌍', title: 'Todo en catalán', text: 'La app entera: los textos, las fechas, las horas y la web. Se cambia en Ajustes › Idioma.' },
      { emoji: '🎙️', title: 'Rit te entiende en catalán', text: 'Háblale o escríbele en catalán: apunta eventos, tareas y gastos, y contesta a lo que le preguntes.' },
      { emoji: '🕠', title: 'Hasta los cuartos', text: 'Dile «demà a dos quarts de sis» y lo apunta a las 17:30.' },
    ],
  },
  {
    version: '2.10.0', date: '2026-12-23', title: 'Tus tareas y tu calendario, juntos',
    items: [
      { emoji: '🔔', title: 'Avisos el mismo día', text: 'En los eventos de todo el día ya puedes elegir «El mismo día» y la hora que quieras. En Google Calendar verás un recordatorio corto a esa hora, que se borra solo al día siguiente.' },
      { emoji: '✅', title: 'Tus tareas, en el calendario', text: 'Elige un día en Calendario y verás también sus tareas y rutinas, con su círculo para marcarlas.' },
      { emoji: '🗓️', title: 'Y tu calendario, en Tareas', text: 'En «Hoy» sale también lo que tienes en el calendario, y lo puedes marcar al hacerlo.' },
      { emoji: '📲', title: 'También en Google Calendar', text: 'Las tareas con día salen en tu Google Calendar y en el calendario del teléfono, si lo tienes unido. Si las mueves allí, Ritmo te sigue. Se apaga en Ajustes › Calendario.' },
    ],
  },
  {
    version: '2.9.1', before: ['2.9.0'], date: '2026-12-22', title: 'Tu día, en un paisaje',
    items: [
      { emoji: '🏔️', title: 'Un Inicio nuevo', text: 'Un anillo gigante sobre un lago, entre montañas. La luz cambia con la hora de verdad: amanece, atardece y sale la luna.' },
      { emoji: '👆', title: 'Desliza y pasan las horas', text: 'Mueve el dedo por el paisaje: el sol recorre el anillo y ves lo que tienes a cada hora. Al soltar, vuelve a ahora.' },
      { emoji: '✨', title: 'El anillo se enciende contigo', text: 'Cada tarea hecha suma luz. Cuando las acabas todas, brilla entero.' },
      { emoji: '🧩', title: '¿Prefieres el de antes?', text: 'Abajo del todo en Inicio, toca «Personalizar Inicio» y apaga «Paisaje».' },
    ],
  },
  {
    version: '2.8.2', before: ['2.8.0', '2.8.1'], date: '2026-12-22', title: 'Tú eliges cuándo te avisa',
    items: [
      { emoji: '🔔', title: 'Avisos a tu medida', text: 'En cada evento, elige uno o dos avisos y cuándo llegan: un día antes, una hora antes, al empezar… Y en Ajustes, los que quieres siempre. Los manda Google Calendar.' },
      { emoji: '🎙️', title: 'Rit te entiende mejor', text: 'Háblale como a un amigo: «mañana a las 10 he quedado con Marta, avísame una hora antes». Entiende varias cosas de una vez, pregunta lo que falte y se corrige con un toque.' },
      { emoji: '📊', title: 'El resumen de tu semana', text: 'Toca «Resumen» en «Tu semana» y verás tus tareas, eventos, gastos, sueño y rutinas. El domingo por la noche te espera en Inicio.' },
      { emoji: '💳', title: 'Cada pago, en su categoría', text: 'Ritmo reconoce por su nombre la mayoría de bares, tiendas y farmacias de España, y lo mira en tu teléfono: no envía nada. Los pagos que se quedaron en «Otros» se corrigen solos.' },
      { emoji: '✉️', title: 'Ritmo tiene su propio correo', text: 'Si algo falla, escríbenos desde Ajustes › Ayuda › Información del teléfono. El correo se abre con los datos que hacen falta para arreglarlo.' },
    ],
  },
  {
    version: '2.7.1', date: '2026-12-21', title: 'Menos permisos de Google',
    items: [
      { emoji: '🔒', title: 'Ritmo pide menos permisos', text: 'Ahora Ritmo solo pide ver y editar tus eventos y la lista de tus calendarios. Si ya tenías Google conectado, toca «Reconectar con Google» en Inicio una vez y listo.' },
    ],
  },
  {
    version: '2.7.0', date: '2026-12-21', title: 'Rit te contesta',
    items: [
      { emoji: '💬', title: 'Pregúntale a Rit', text: 'Dile «¿qué tengo mañana?», «¿cuánto he gastado este mes?» o «¿cómo voy esta semana?» y te lo enseña con tus datos.' },
      { emoji: '💶', title: 'Gastos con la voz', text: 'Di «12 euros en la cena» y Rit lo apunta en Gastos con su categoría.' },
      { emoji: '💳', title: 'Apple Pay pone la categoría', text: 'Restaurantes, boleras, gasolineras… los pagos ya caen en su sitio. Y si cambias uno, Ritmo aprende ese comercio para la próxima vez.' },
      { emoji: '📅', title: 'Tu mes', text: 'Un resumen de cada mes: tareas hechas día a día, lo que has gastado comparado con el mes pasado y cómo has dormido.' },
      { emoji: '🧩', title: 'Inicio a tu gusto', text: 'Oculta las tarjetas que no uses y cámbialas de orden. Lo tienes abajo del todo en Inicio: «Personalizar Inicio».' },
    ],
  },
  {
    version: '2.6.0', date: '2026-12-21', title: 'Ritmo habla tu idioma',
    items: [
      { emoji: '🌍', title: 'Seis idiomas', text: 'En Ajustes › Idioma puedes poner Ritmo en español, inglés, francés, portugués, italiano o alemán. Todo cambia: textos, fechas, euros y el dictado.' },
    ],
  },
  {
    version: '2.5.2', date: '2026-12-21', title: 'Apple Pay, paso a paso',
    items: [
      { emoji: '👣', title: 'Guía con dibujos', text: 'Configurar Apple Pay automático ahora va pantalla a pantalla, con un dibujo de lo que verás en Atajos y el sitio exacto que tienes que tocar. Si te vas a Atajos y vuelves, sigue donde lo dejaste.' },
    ],
  },
  {
    version: '2.5.0', date: '2026-12-21', title: 'Duerme mejor, gasta claro',
    items: [
      { emoji: '🌙', title: 'Nueva sección: Noche', text: 'Pon tu horario, apunta cada mañana cómo has dormido con un toque y mira tu semana, tu nota de sueño y consejos hechos para ti. Está en Inicio, en «Tu noche».' },
      { emoji: '💳', title: 'Apple Pay se apunta solo', text: 'Prepara una vez la automatización de Atajos (Gastos te guía) y cada pago aparece en Gastos con su comercio y categoría.' },
      { emoji: '🎙️', title: 'Rit va al grano', text: 'Al dictar, el título se queda con lo esencial y todo lo demás que digas pasa a la nota.' },
      { emoji: '🔧', title: 'Inicio bien cuadrado', text: 'Los títulos largos ya no se salen de la pantalla: siguen en la línea de abajo.' },
      { emoji: '👆', title: 'Tutoriales más limpios', text: 'El dedito solo sale en los botones pequeños y ya nunca tapa el texto.' },
    ],
  },
  {
    version: '2.4.3', date: '2026-12-20', title: 'Todo en tu calendario',
    items: [
      { emoji: '📅', title: 'El calendario del teléfono', text: 'En Ajustes › Calendario, «Verlo en el calendario del teléfono» te guía para que Ritmo y tu calendario muestren lo mismo.' },
      { emoji: '📱', title: 'Tu modelo de teléfono', text: 'Información del teléfono ahora dice qué móvil y qué versión tienes.' },
      { emoji: '💬', title: 'Pide ayuda', text: 'Si algo falla, escríbenos desde Ajustes › Ayuda.' },
    ],
  },
  {
    version: '2.4.0', date: '2026-12-20', title: 'Tus datos, a salvo',
    items: [
      { emoji: '🛟', title: 'Si el teléfono borra Ritmo, se recupera', text: 'Ritmo guarda una copia interna y, si un día faltan tus datos, los recupera solo al abrir.' },
      { emoji: '🧸', title: 'El modo niños te espera', text: 'Si sales de Ritmo estando en el modo niños, al volver sigue ahí.' },
      { emoji: '👆', title: 'Tutorial sin repetirse', text: 'En Android, el botón «atrás» cierra el tutorial y ya no vuelve a salir.' },
      { emoji: '📅', title: 'Al calendario del teléfono', text: 'Los eventos guardados solo en Ritmo se pueden añadir al calendario del móvil.' },
      { emoji: '🔧', title: 'Información del teléfono', text: 'En Ajustes › Ayuda, por si algo falla y hay que averiguar por qué.' },
    ],
  },
  {
    version: '2.3.0', date: '2026-12-20', title: 'Ritmo, más tuyo cada día',
    items: [
      { emoji: '🔎', title: 'Buscador', text: 'Encuentra eventos, tareas, gastos y suscripciones a la vez. Toca la lupa de Inicio.' },
      { emoji: '🌙', title: 'Cierra tu día', text: 'Por la noche, repasa lo que has hecho y pasa lo pendiente a mañana con un toque.' },
      { emoji: '⭕', title: 'Tu semana en anillos', text: 'Un anillo por día que se llena con tus tareas. Toca uno para ver ese día.' },
      { emoji: '☁️', title: 'Copia automática', text: 'Tus datos y fotos se guardan solos en tu Google Drive. Actívala en Ajustes.' },
      { emoji: '✈️', title: 'Calendario sin internet', text: 'Ves tus eventos sin conexión, y lo que apuntes se sube a Google al volver.' },
      { emoji: '🎙️', title: 'Abre a Rit al instante', text: 'Accesos rápidos desde el icono y un atajo para hablarle con la voz. Mira en Ajustes.' },
      { emoji: '⚡', title: 'Más rápida', text: 'Ritmo abre antes: las partes grandes se cargan solo cuando entras en ellas.' },
    ],
  },
  {
    version: '2.2.0', date: '2026-12-20', title: 'Racha',
    items: [{ emoji: '🔥', title: 'Tu racha', text: 'Cada día que entras en Ritmo, tu racha sube. En el modo niños, al hacer sus misiones.' }],
  },
  {
    version: '2.1.0', date: '2026-12-20', title: 'Tutorial de primera vez',
    items: [{ emoji: '👆', title: 'Te enseña cada sección', text: 'La primera vez que entras en una sección, un dedito te enseña cómo se usa.' }],
  },
  {
    version: '2.0.0', date: '2026-12-20', title: 'Rit y Chispa',
    items: [
      { emoji: '🎙️', title: 'Rit, tu asistente', text: 'Le dictas y lo apunta donde toca: con hora al calendario, sin hora a tareas.' },
      { emoji: '✨', title: 'Chispa', text: 'La mascota del modo niños, que celebra cada misión.' },
    ],
  },
  {
    version: '1.9.0', date: '2026-12-20', title: 'Borrar eventos de golpe',
    items: [{ emoji: '🧹', title: 'Vacía días o meses', text: 'Elige días o un mes entero en el Calendario y bórralos de una vez.' }],
  },
];
