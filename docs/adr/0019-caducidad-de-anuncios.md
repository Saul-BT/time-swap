# ADR 0019: caducidad de anuncios

- **Estado:** Propuesto
- **Fecha:** 2026-11-24
- **Ámbito:** producto

## Contexto

El modelo de dominio ya define que un anuncio caduca: `Listing.expiresAt`, el estado `EXPIRED` y la transición `ACTIVE → EXPIRED → ACTIVE` por renovación. «Mis anuncios» muestra la fecha de expiración y ofrece renovar. Lo que nadie ha fijado es cuánto dura un anuncio: el README lo deja entre las cuestiones abiertas.

Sin caducidad, el descubrimiento se llena de ofertas que nadie atiende y las solicitudes de contacto van a miembros que ya no están. Con una caducidad demasiado corta, quien ofrece algo estable tiene que volver cada pocos días a renovar.

La misma pregunta de mecanismo aparece en las solicitudes de contacto, que caducan a los 14 días según el ADR 0018.

## Decisión

- Un anuncio publicado caduca **60 días** después de publicarse o de su última renovación.
- La duración vive en configuración (`LISTING_TTL_DAYS`) y no en el código, para poder ajustarla con uso real sin migrar datos.
- Renovar devuelve el anuncio a `ACTIVE` y fija una nueva fecha de expiración a partir del momento de renovar.
- Pausar no detiene el reloj: un anuncio pausado también caduca.
- Un anuncio caducado, pausado o retirado no acepta solicitudes nuevas. Los acuerdos ya formalizados no se tocan.
- `expiresAt` es la fuente de verdad: cualquier lectura o transición trata como caducado un anuncio con `expiresAt` vencido, aunque su estado aún diga `ACTIVE`. Un trabajo periódico (cada hora, sobre la cola de Bull que ya usa el back) materializa el estado `EXPIRED` y emite el aviso en tiempo real del ADR 0017. Las solicitudes de contacto siguen el mismo patrón.

## Consecuencias positivas

- El descubrimiento muestra anuncios con alguien detrás.
- Dos meses cubren la mayoría de ofertas de temporada sin obligar a renovar cada semana.
- Cambiar la duración es tocar una variable de entorno.
- La corrección no depende de que el trabajo periódico haya corrido: nunca se acepta una solicitud sobre un anuncio vencido.

## Costes y riesgos

- 60 días es una suposición; habrá que revisarla con datos de renovación.
- Sin avisos por correo (fuera del alcance del ADR 0017), el miembro solo se entera al entrar en la aplicación.
- Entre dos ejecuciones del trabajo periódico, la columna `status` puede ir desfasada hasta una hora. Quien consulte la base de datos directamente debe mirar `expiresAt`.

## Alternativas consideradas

- **Sin caducidad:** descartada; contradice el modelo de dominio y degrada el descubrimiento.
- **30 días:** más fresco, pero obliga a renovar con frecuencia ofertas estables.
- **Cron con `@nestjs/schedule`:** se ejecuta en cada instancia y entre ejecuciones el estado es falso. Descartado como fuente de verdad; el trabajo repetible de Bull se ejecuta una sola vez aunque haya varias instancias.
- **Un trabajo retrasado por anuncio:** instante exacto, pero obliga a cancelar trabajos al pausar, renovar o retirar y deja miles vivos en Redis.
- **`pg_cron`:** sin código de aplicación, pero cambia la imagen de Postgres y no puede emitir avisos.
