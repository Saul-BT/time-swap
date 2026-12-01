# ADR 0017: mensajería en tiempo real por websockets

> Escrito en la rama `my/gh-cli-issues-analysis` como ADR 0012 y commiteado con este número porque el original chocaba con ADRs ya usados en otras ramas. El contenido no cambia.

- **Estado:** Aceptado
- **Fecha:** 2026-09-20
- **Ámbito:** back

## Contexto

La épica #25 abre la mensajería entre miembros y deja una decisión sin resolver: si la conversación se actualiza por *polling* o por conexión persistente. La elección condiciona el stack del backend y no es reversible sin coste, porque afecta al despliegue, no solo al código de una pantalla.

`docs/interfaces.md` exige además que las interfaces con datos remotos comuniquen concurrencia: si la contraparte modifica o confirma algo, el usuario no debe actuar sobre una versión obsoleta. Eso vale tanto para el hilo de mensajes como para los pendientes agregados del inicio autenticado, las solicitudes de contacto y el estado de un acuerdo.

Con *polling*, cada cliente pregunta cada pocos segundos aunque no haya nada nuevo, y el retardo percibido es el intervalo elegido. Con conexión persistente, el servidor empuja el cambio cuando ocurre, a costa de mantener estado por conexión.

## Decisión

La mensajería y los cambios de estado que el miembro ve en vivo viajan por **websockets**.

- El transporte en tiempo real es un canal complementario, no la fuente de verdad: el estado se lee y se escribe por HTTP, y el websocket solo notifica que algo cambió.
- Una reconexión debe poder recuperar lo perdido sin depender del canal: al abrir, el cliente relee el recurso.
- Eventos en alcance: mensaje nuevo en una conversación habilitada, solicitud de contacto recibida, aceptada, rechazada o caducada, propuesta de acuerdo creada o respondida, e intercambio confirmado por la contraparte.
- El canal respeta el consentimiento del ADR 0003: no se emite ningún evento hacia quien no tendría acceso al recurso por HTTP. Un bloqueo corta también los eventos.
- Sin notificaciones fuera de la aplicación. Correo y push quedan fuera, como fija el alcance de #25.

## Consecuencias positivas

- Los pendientes del inicio autenticado dejan de ser una foto: el contador y los indicadores de sin leer se corrigen solos.
- Resuelve el requisito de concurrencia sin inventar un mecanismo distinto por pantalla.
- Evita el coste constante del *polling* en clientes inactivos, que en esta aplicación son la mayoría.
- Permite distinguir en la interfaz un mensaje informal de una propuesta formal en el momento en que llega, sin recargar.

## Costes y riesgos

- El backend deja de ser sin estado: hay conexiones vivas, y escalar a más de una instancia exige un canal compartido entre ellas.
- Autorización en cada suscripción, no solo en cada petición. Un fallo aquí filtra mensajes a quien no tiene acceso.
- Redes móviles cortan conexiones: la reconexión con relectura es obligatoria, no una mejora.
- Un entorno de desarrollo y un despliegue más complicados que con HTTP puro.
- Mitigación: el canal solo transporta avisos. Si se cae, la aplicación sigue siendo usable recargando, y volver a *polling* sería un cambio de cliente, no del modelo de datos.

## Alternativas consideradas

- ***Polling* periódico:** el más simple y sin estado en el servidor. Descartado por el retardo percibido en una conversación y por el coste de preguntar en vacío.
- **Server-sent events:** más barato que websockets y suficiente para empujar avisos en un solo sentido. Descartado por el coste de sostener dos transportes cuando la conversación acabe necesitando el sentido cliente a servidor.
- **Sin tiempo real, solo recarga manual:** descartado. Deja al miembro actuando sobre estado obsoleto justo donde hay créditos comprometidos.
