# ADR 0018: límites de frecuencia en solicitudes de contacto

> Escrito en la rama `my/gh-cli-issues-analysis` como ADR 0013 y commiteado con este número porque el original chocaba con ADRs ya usados en otras ramas. El contenido no cambia.

- **Estado:** Aceptado
- **Fecha:** 2026-09-20
- **Ámbito:** producto

## Contexto

El ADR 0003 puso una puerta antes del chat: solo una solicitud aceptada habilita la conversación. El criterio CON-03 añade que un rechazo debe venir acompañado de límites ante la insistencia, y la épica #25 lo repite como regla transversal: un rechazo no se comunica como una invitación a reintentar.

Ninguno de los dos fija umbrales. Sin números concretos no se puede implementar el control de duplicados ni redactar el texto que ve quien topa con el límite, y ese texto es la parte delicada: decir «te han rechazado» convierte una decisión privada en una confrontación, que es justamente lo que el ADR 0003 evita.

También falta el plazo de caducidad que `docs/interfaces.md` contempla como estado de una solicitud sin que ningún criterio lo defina.

## Decisión

Se fijan estos límites. Son de producto, no de infraestructura: un cortafuegos antiabuso puede añadir los suyos por encima.

**Por pareja emisor-receptor**

- Una sola solicitud pendiente entre dos miembros a la vez. Una segunda es un duplicado y se rechaza en el momento de enviarla.
- Tras un rechazo, el emisor no puede volver a solicitar contacto a esa persona durante **30 días**.
- Se permiten como máximo **dos reintentos**. Al tercer rechazo, la vía queda cerrada de forma permanente entre esos dos miembros.
- Un bloqueo cierra la vía de inmediato, sin contar reintentos, en ambos sentidos.

**Por miembro**

- Máximo **10 solicitudes enviadas al día**.
- Máximo **20 solicitudes pendientes simultáneas**.

**Caducidad**

- Una solicitud sin respuesta caduca a los **14 días** y pasa al estado «caducada».
- Caducar **no cuenta como rechazo**: no consume reintentos ni abre la espera de 30 días. No es una decisión del receptor.
- Tras caducar, el emisor puede volver a solicitar contacto una vez.

**Lo que ve cada parte**

- El receptor nunca justifica un rechazo y no recibe aviso de los intentos bloqueados por el límite.
- El emisor ve un mensaje genérico y estable: «No puedes enviar más solicitudes a esta persona». Nunca se le indica si fue rechazo, bloqueo o límite alcanzado, ni cuándo podrá reintentar.
- Al topar un límite propio, sí se le dice cuál y cuándo se libera: es información sobre su propia cuenta y no revela nada de nadie.

## Consecuencias positivas

- La insistencia tiene techo sin convertir el rechazo en una conversación.
- El texto del emisor es indistinguible entre rechazo, bloqueo y límite, así que el receptor no queda expuesto por la interfaz.
- Separar caducidad de rechazo evita castigar al emisor por el silencio del receptor.
- Los umbrales dan contenido a los estados de las pantallas de solicitudes y permiten escribir el copy real.

## Costes y riesgos

- Un rechazo por error cierra 30 días de contacto, sin forma de deshacerlo desde la interfaz.
- Los umbrales son una suposición: 10 al día puede quedarse corto para un miembro muy activo en una comunidad grande. Habrá que revisarlos con uso real.
- Contar reintentos obliga a conservar el historial de solicitudes rechazadas entre dos miembros, incluso después de que la vía se cierre.
- El mensaje genérico deja al emisor sin saber qué pasó, lo que puede parecer un fallo de la aplicación. Es el precio deliberado de no exponer al receptor.

## Alternativas consideradas

- **Rechazo permanente al primer no:** el más protector, descartado por rígido. Un «ahora no» habitual dejaría de ser posible más adelante.
- **Reintentos sin límite con espera creciente:** permite insistir indefinidamente con fricción. Descartado: la insistencia con techo protege mejor y es más fácil de explicar.
- **Decir al emisor que fue rechazado:** más honesto con el emisor y peor para el receptor. Descartado por el ADR 0003.
- **Sin límite por miembro y solo antiabuso técnico:** descartado. Una cuenta nueva podría enviar cientos de solicitudes antes de que la moderación reaccione.
