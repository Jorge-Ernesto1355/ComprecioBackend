# Reglas de arquitectura de Comprecio

## Arquitectura

- El backend usa Hexagonal Architecture (Ports & Adapters) organizada por módulos.
- Cada módulo vive en `src/modules/<modulo>` y puede contener `domain`, `application`, `infrastructure` y `presentation`.
- `domain` contiene reglas y modelos del dominio sin depender de Express, Prisma ni otros adaptadores.
- `application` contiene casos de uso y puertos (interfaces); depende del dominio, nunca de infraestructura.
- `infrastructure` implementa puertos y encapsula Prisma y detalles técnicos.
- `presentation` contiene controladores, rutas y validación de entrada/salida.
- `shared` solo contiene piezas realmente transversales; no usarlo para esconder lógica de un módulo.
- Módulos: `tickets` (guardar tickets e inicio del teléfono) y `products` (claves, búsqueda y precios).

## Dependencias

- La dirección de dependencias debe apuntar hacia el dominio.
- No importar desde `infrastructure` o `presentation` dentro de `domain`.
- No acceder a Prisma directamente desde controladores o casos de uso.
- Usar aliases `@/*` para imports desde `src` y extensiones `.js` en imports ESM.

## API, errores y privacidad

- Validar entradas externas con Zod en los adaptadores de presentación.
- Traducir errores a respuestas `{ error: { statusCode, code, message } }` en el manejador global.
- El token del teléfono solo se guarda como SHA-256. Nunca registrar el token ni el cuerpo de los tickets.
- Ninguna respuesta puede identificar quién compró.
- No añadir endpoints, modelos o casos de uso sin una necesidad funcional explícita.

## Persistencia y pruebas

- Mantener Prisma detrás de repositorios definidos por puertos. Dinero en `Decimal`, nunca `Float`.
- Las pruebas unitarias deben aislar el dominio y los casos de uso.
- Las pruebas de integración usan PostgreSQL real en `comprecio_test`.
- Mantener lint, typecheck, formato y tests verdes antes de entregar cambios.
