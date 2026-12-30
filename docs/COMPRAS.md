# Compras en la app (StoreKit 2)

La app compra en el App Store y el servidor decide el acceso. La app nunca se concede Premium a sí misma.

## Recorrido

1. `comprar` abre la hoja de Apple con `appAccountToken` = id de la cuenta de Audite.
2. La transacción firmada (JWS) va a `POST /api/compras/verificar` con el token de la sesión.
3. El servidor comprueba firma, app, producto y cuenta, y escribe `public.subscription_status`.
4. Solo con un 200 la app llama a `finishTransaction`. Si algo falla, StoreKit vuelve a entregar la transacción.
5. Renovaciones, cancelaciones y reembolsos llegan a `POST /api/compras/notificaciones`.

`EscuchaCompras` reenvía las suscripciones activas al arrancar, al entrar en la cuenta y al volver a la app tras un fallo de red.

## Regla de acceso

`status = 'active'`, sin caducar (`expires_at` nulo o futuro) y sin revocar (`revoked_at` nulo). Está en `esPremium` (`apps/web/src/lib/es-premium.ts`) y repetida en la función SQL `libros_capitulo_contenido` y en `packages/data`.

Una fila activa sin `expires_at` cuya `source` no es `apple` es una concesión manual. Apple no la puede retirar.

## Respuestas de `/api/compras/verificar`

| Código | Motivo |
|---|---|
| 200 | Verificada. `activo` dice si da acceso: una suscripción caducada también responde 200 |
| 400 | Firma no válida, otra app, otro producto o petición mal formada |
| 401 | Sin sesión, sesión no válida o cuenta anónima |
| 403 | La compra se hizo con otra cuenta de Audite, o solo llega un número de transacción sin cuenta firmada |
| 404 | Apple no conoce esa transacción |
| 409 | La suscripción ya abre otra cuenta |
| 503 | No se puede comprobar ahora, o falta `APPLE_IAP_*` y no se ha enviado el JWS |

## Puesta en marcha, en este orden

1. Aplicar `20261230140000_suscripciones_apple.sql`. **Antes que la web**: sin esas columnas, las lecturas fallan y nadie tiene Premium, tampoco las concesiones manuales.
2. Definir en el servidor las variables `APPLE_IAP_*` (opcionales, ver `.env.example`) y desplegar la web.
3. En App Store Connect, poner `https://audite.tv/api/compras/notificaciones` como URL de notificaciones V2 de Production y de Sandbox, y enviar el aviso de prueba.
4. Compilar la app y probar en un iPhone con Sandbox: compra, cancelación, restauración, renovación y caducidad.

## Cuenta de revisión

`POST /api/auth/revision` solo existe con `APPLE_REVIEW_EMAIL` y `APPLE_REVIEW_CODE`. Hay que crear antes la cuenta con ese correo. Necesita la función `consumir_limite` (`20261110241000_consumir_limite.sql`): sin ella responde 503. Tope: 20 intentos por hora. Al terminar la revisión, vaciar las variables.
