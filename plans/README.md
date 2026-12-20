# Planes con código

Cada archivo `CODIGO.json` es un plan para la habitación de alguien.
La persona lo carga en Ritmo → Habitación → «Tengo un código».

- El nombre del archivo es el código en MAYÚSCULAS, solo letras y números (3-16).
- Sin fotos ni nombres completos: solo el plan.
- Formato: el mismo que `js/data/room-plan.js` → `{ "intro": "...", "steps": [ { "title", "hint", "items": [ { "type": "order|deco|buy", "title", "note", "price", "store", "link", "optional" } ] } ] }`
