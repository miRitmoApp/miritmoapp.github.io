# Ritmo

Tu día, en orden. App personal (PWA) para iPhone: inicio, calendario con Google Calendar y dictado por voz, tareas y rutinas, gastos y suscripciones, y mi habitación.

- Sin compilación: HTML, CSS y JavaScript con módulos ES.
- Los datos se guardan en el propio dispositivo (localStorage + IndexedDB para fotos).
- Al cambiar archivos, sube `VERSION` en `sw.js` para que el iPhone descargue la versión nueva.

## Estructura
- `js/core` — estado, fechas, formato, almacén de fotos
- `js/domain` — reglas de tareas, dinero y eventos
- `js/services` — Google Calendar, dictado, intérprete de frases en español
- `js/ui` — piezas reutilizables (hojas, avisos, iconos, gestos)
- `js/views` — una pantalla por archivo

## Derechos
© 2026 Ritmo. Todos los derechos reservados. El código es público solo para publicar la web: no se puede copiar ni reutilizar sin permiso. Ver [LICENSE](LICENSE).
