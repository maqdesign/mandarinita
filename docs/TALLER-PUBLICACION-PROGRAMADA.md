# Programar en el Taller

- **Solo web.** El archivo guarda el episodio en Cloudflare al confirmar. Con una fecha futura, los visitantes lo ven desde la medianoche de Santo Domingo de ese día, sin necesidad de mantener el Taller abierto. El calendario admite días, no horas. El banner es opcional y se guarda aparte. Si cambias la fecha del episodio después, revisa también el horario de su banner en Administración; no se sincroniza automáticamente. Los archivos que un lector ya descargó no se pueden retirar de su dispositivo.
- **Solo Instagram.** El Taller prepara el carrusel y el texto. Elige publicar en ese momento o, si la cola en la nube está disponible, programa fecha y hora de Santo Domingo. Ambas acciones requieren confirmación.
- **Ambos.** El paso de web ocurre primero y sí acepta fecha; elige por separado la fecha y hora de Instagram, o publícalo en ese momento. Programar la web no programa Instagram automáticamente.
- **Probar sin publicar.** Revisa el paquete web y permite probar el carrusel con Meta sin publicar en ninguno de los dos destinos.

## Pruebas

`node scripts/test-scheduled-web.mjs` comprueba un episodio ficticio en memoria justo antes y a partir de medianoche, así como su retiro. Usa las rutas reales con un reloj controlado, R2 y D1 simulados. `python scripts/test-scheduled-publishing-webkit.py` recorre «Ambos» en una pantalla iPhone; intercepta todas las peticiones de escritura y comprueba la segunda confirmación. Ninguna prueba llega a Cloudflare ni a Meta.
