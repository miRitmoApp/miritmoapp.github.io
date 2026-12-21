// Arranque: primero el idioma (para que nada se vea en otro idioma ni un instante) y después la app.
import { initI18n } from './core/i18n.js';

await initI18n();
await import('./main.js');
