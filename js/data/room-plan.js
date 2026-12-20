// Plan propuesto para la habitación de Victor, hecho a partir de sus fotos (diciembre 2026).
// Precios de IKEA España (península), Leroy Merlin y MediaMarkt consultados el 20/12/2026: pueden cambiar.
// Para preparar otro plan en el futuro, cambia PLAN_ID y el contenido; la app ofrecerá cargarlo.
export const PLAN_ID = 'hab-2026-12';
// Este plan es solo para la habitación de Victor: se ofrece únicamente en un iPhone que ya tenía
// fotos de la habitación antes de publicar esta versión (nadie más puede tenerlas).
export const PLAN_FOR_PHOTOS_BEFORE = '2026-12-20T11:10:00Z';

export const PLAN = {
  intro: 'He mirado tus 9 fotos. La idea: gris, blanco y negro como Ritmo, con luz cálida, menos cosas a la vista y el suelo oscuro más suave.',
  steps: [
    {
      title: 'Despejar', hint: '1 tarde · gratis',
      items: [
        { type: 'order', title: 'Quitar las cajas y bolsas de encima del burro', note: 'Recicla las de Zara y Amazon. Lo que haya dentro irá a cajas en el paso 2.' },
        { type: 'order', title: 'Chaqueta y mochila fuera de la silla y del suelo', note: 'Mientras llega el colgador, al armario.' },
        { type: 'order', title: 'Zapatos: solo los de diario, en fila abajo', note: 'Los que casi no uses, a una caja o al armario.' },
        { type: 'order', title: 'Mesita: solo lámpara, cargador y móvil', note: 'La almohadilla térmica y lo demás, a un cajón.' },
        { type: 'order', title: 'Bajar las bufandas de encima de las baldas', note: 'Guárdalas dobladas en el armario.' },
        { type: 'order', title: 'Limpiar las marcas de la pared junto a las baldas', note: 'Con un borrador mágico (esponja de melamina) húmedo y sin frotar fuerte.' },
      ],
    },
    {
      title: 'Guardar con orden', hint: '41 € aprox.',
      items: [
        { type: 'buy', title: '2 cajas KUGGIS blancas con tapa', note: '32 × 32 × 32 cm. Van encima del burro, en lugar de las cajas de cartón.', price: 35.98, store: 'IKEA', link: 'https://www.ikea.com/es/es/p/kuggis-caja-con-tapa-blanco-00526875/' },
        { type: 'buy', title: 'Colgador de puerta ENUDDEN', note: 'Para la chaqueta, la mochila y los cascos. Sin taladrar.', price: 4.99, store: 'IKEA', link: 'https://www.ikea.com/es/es/p/enudden-perchero-para-puerta-blanco-60251665/' },
        { type: 'order', title: 'Llenar las cajas: ropa de otra temporada y cosas sueltas', note: 'Una caja para ropa y otra para cables, cargadores y lo que no tiene sitio.' },
      ],
    },
    {
      title: 'Escritorio', hint: '30 € aprox.',
      items: [
        { type: 'buy', title: 'Canaleta SIGNUM para los cables', note: 'Se atornilla debajo del escritorio y esconde cables y regleta.', price: 19.99, store: 'IKEA', link: 'https://www.ikea.com/es/es/p/signum-regleta-para-cables-horizontal-gris-plata-30200253/' },
        { type: 'buy', title: '2 estantes MOSSLANDA de 55 cm', note: 'En la pared vacía de encima del escritorio, para poner los Funkos en fila. IKEA los vende de 2 en 2.', price: 9.98, store: 'IKEA', link: 'https://www.ikea.com/es/es/p/mosslanda-estante-para-cuadros-blanco-40291766/' },
        { type: 'deco', title: 'Recolocar las baldas de cubos', note: 'Con los Funkos fuera: libros juntos, fotos delante y como mucho 2 o 3 cosas por hueco.' },
        { type: 'buy', title: 'Barra de luz Xiaomi para el monitor', note: 'Luz cálida para estudiar y jugar de noche sin reflejos. Es un capricho: no cuenta en el presupuesto.', price: 53.72, store: 'MediaMarkt', link: 'https://www.mediamarkt.es/es/product/_mi-computer-monitor-light-barxiaomi-94002108.html', optional: true },
      ],
    },
    {
      title: 'Luz y calidez', hint: '70 € aprox.',
      items: [
        { type: 'buy', title: 'Alfombra STOENSE gris, 133 × 195 cm', note: 'Entre la cama y el armario. El suelo oscuro y brillante es lo que más enfría la habitación: esto lo cambia.', price: 49.99, store: 'IKEA', link: 'https://www.ikea.com/es/es/p/stoense-alfombra-pelo-corto-gris-40427005/' },
        { type: 'buy', title: 'Lámpara de mesita TÄRNABY regulable', note: 'Luz cálida para la noche. La bombilla va aparte: E14 regulable.', price: 19.99, store: 'IKEA', link: 'https://www.ikea.com/es/es/p/tarnaby-lampara-de-mesa-beige-60508072/' },
        { type: 'deco', title: 'Por la noche, lámpara en vez de la luz del techo', note: 'La luz blanca del techo para limpiar; la lámpara para estar.' },
      ],
    },
    {
      title: 'Armario', hint: '15 € aprox.',
      items: [
        { type: 'buy', title: 'Vinilo gris mate para los cajones lilas', note: 'd-c-fix de 0,90 × 2,10 m: llega para todos los frontales. Mide antes de comprar.', price: 14.79, store: 'Leroy Merlin', link: 'https://www.leroymerlin.es/productos/adhesivo-decorativo-en-rollo-pvc-imitacion-material-umbra-color-gris-mate-de-0-90-x-2-10-m-recomendado-para-decorar-un-mueble-y-un-objeto-d-c-fix-81874134.html' },
        { type: 'deco', title: 'Forrar los frontales de los cajones', note: 'Quita los tiradores, limpia, pega desde el centro hacia fuera y recorta con cúter. Vuelve a poner los tiradores.' },
        { type: 'deco', title: 'Hacer las fotos del después', note: 'Desde los mismos sitios que las de antes, y márcalas como «Después» para compararlas.' },
      ],
    },
  ],
};
