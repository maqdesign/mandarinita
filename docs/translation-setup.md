# Traducción de títulos del publicador

La traducción es opcional y no publica ni modifica un título existente por sí sola. El texto sale del Taller solo al pulsar **Sugerir en inglés**. No se envían imágenes, viñetas ni pies de foto. Sin claves configuradas, el botón no aparece.

## Google Cloud Translation Basic (principal)

1. Usa un proyecto dedicado o verifica el uso compartido del crédito mensual en tu cuenta de facturación. Vincula la facturación y habilita **Cloud Translation API**.
2. En **Cuotas**, reduce el límite diario de caracteres del modelo general, por ejemplo a **15,000/día** para un proyecto de uso exclusivo. A 31 días son como máximo 465,000 caracteres para ese proyecto, dentro de los 500,000 caracteres del crédito mensual si no se comparten con otro consumo. El crédito mensual no corta por sí mismo las solicitudes. Revisa que la cuota efectiva se haya aplicado antes de activar el secreto.
3. Crea una clave restringida a **Cloud Translation API** y guarda el valor como secreto de Pages con nombre `GOOGLE_TRANSLATE_API_KEY`. No lo guardes en GitHub, el código ni el navegador del Taller.

## Azure Translator (alterno opcional)

1. Crea un recurso de **Translator** en el nivel **Free F0**, no el nivel de pago S1. El nivel F0 documenta dos millones de caracteres al mes.
2. Guarda la clave como secreto de Pages `AZURE_TRANSLATOR_KEY`. Si el recurso es regional, configura también `AZURE_TRANSLATOR_REGION`; para el recurso global de Translator de un solo servicio no hace falta la región.
3. Solo con ambos configurados, el Taller intenta Google primero. Si la API indica cuota agotada o devuelve HTTP 429, usa Azure. Si solo se configuró Azure, usa Azure directo. Si ninguno responde con traducción, queda disponible el campo manual. No hay reintentos ni traducción en segundo plano.

Prueba con un título ficticio después del despliegue y comprueba en un proyecto de pruebas que la sugerencia pueda descartarse y que el título manual permanezca intacto.
