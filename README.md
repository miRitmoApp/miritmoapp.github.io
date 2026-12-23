# Ritmo

Tu día, en orden. App personal (PWA) para iPhone: inicio, calendario con Google Calendar y dictado por voz, tareas y rutinas, gastos y suscripciones, y mi habitación.

- Sin compilación: HTML, CSS y JavaScript con módulos ES.
- Los datos se guardan en el propio dispositivo (localStorage + IndexedDB para fotos).
- Al cambiar archivos, sube `VERSION` en `sw.js` para que el iPhone descargue la versión nueva.

## Estructura
- `js/core` — estado, fechas, formato, almacén de fotos
- `js/domain` — reglas de tareas, dinero y eventos
- `js/services` — Google Calendar, dictado y lo que entiende Rit: `nlp.js` (lee la frase), `nlp-words.js` (vocabulario), `nlp-alerts.js` (avisos), `nlp-langs.js` (los otros idiomas) e `intent.js` (gastos y preguntas)
- `js/ui` — piezas reutilizables (hojas, avisos, iconos, gestos)
- `js/views` — una pantalla por archivo
- `js/scene` y `scene` — el paisaje de Inicio: el motor que lo pinta y sus fotos. Si cambian las fotos, sube el número de `ritmo-paisaje-1` en `js/scene/scene.js`, en `sw.js` y en `conoce/lago.js`
- `js/i18n` — un diccionario por idioma; el código se escribe en español
- `conoce` — la página de presentación. Al bajar pasa un día entero en el lago: `viaje.js` decide qué se ve en cada parada, `lago.js` lo pinta con las fotos de `scene`, `movil` son las fotos del móvil y `web.js` lleva el resto (lista de espera incluida). Con `?prueba` en la dirección se puede mirar por dentro desde la consola
- `conoce/idiomas.js` y `conoce/idiomas` — esa página, `privacy.html` y `terminos.html` en los otros 5 idiomas. El español está escrito en cada página y es la clave de los diccionarios (`idiomas/xx.js` y `idiomas/legal/xx.js`): al cambiar un texto, cambia también su clave en todos. Con `?lang=en` se ve en un idioma concreto. Si la web cambia de dirección, cámbiala en las líneas `og:` y `hreflang` de `conoce/index.html`
- `data` — la lista de comercios con la que se reconoce en qué se ha gastado cada pago; `data/LEEME.txt` explica de dónde sale
- `tools` — lo que fabrica esa lista y, en `tools/escena`, las fotos del paisaje y las del móvil de la presentación (`LEEME.txt` dice cómo); no se carga en la app

## Pruebas
`node tests/run.mjs`, sin instalar nada. Las frases de Rit están en `tests/frases/*.txt`, cada una con lo que tiene que entender. Si cambia a propósito, se vuelven a escribir con `ESCRIBE=es RITMO_TEST_PART=frases RITMO_LANG=es TZ=Europe/Madrid node tests/run.mjs` y se repasa la diferencia.

## Derechos
© 2026 Ritmo. Todos los derechos reservados. El código es público solo para publicar la web: no se puede copiar ni reutilizar sin permiso. Ver [LICENSE](LICENSE).
