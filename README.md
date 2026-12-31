# Comprecio Backend

Express 4 + TypeScript + Prisma 6 + PostgreSQL. Reglas en [AGENTS.md](AGENTS.md).

## Levantar en local

Requiere Node 22 o más nuevo y PostgreSQL 17 (Homebrew). No hace falta ningún archivo de variables.

```sh
npm install
npm run db:start              # base propia en .pgdata/, puerto 5440, solo localhost
npm run prisma:migrate:deploy
npm run prisma:generate
npm run dev                   # http://localhost:4000
```

`npm run db:stop` la apaga. Si PostgreSQL está en otra ruta: `PG_BIN=/ruta/bin npm run db:start`.

## Variables de entorno

| Variable            | Local (por defecto)                                         | Fuera de local               |
| ------------------- | ----------------------------------------------------------- | ---------------------------- |
| `COMPRECIO_ENV`     | `local`                                                     | `development` o `production` |
| `PORT`              | `4000`                                                      | opcional                     |
| `DATABASE_URL`      | `postgresql://<tu usuario>@localhost:5440/comprecio`        | obligatoria                  |
| `FRONTEND_URL`      | `http://localhost:3000` (y además `:3005`)                  | obligatoria                  |
| `DATABASE_URL_TEST` | `.../comprecio_test` (solo pruebas, debe acabar en `_test`) | no se usa                    |

El frontend usa `NEXT_PUBLIC_API_URL` (por defecto `http://localhost:4000`).

## Endpoints

Las respuestas van en `{ data }` y los errores en `{ error: { statusCode, code, message } }`.

| Método y ruta                               | Qué hace                                                                                     |
| ------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `GET /health`                               | Estado del servidor                                                                          |
| `POST /api/v1/tickets`                      | Guarda un ticket (`x-device-token`); repetir el mismo `clientId` no duplica                  |
| `GET /api/v1/tickets`                       | Los tickets de ese teléfono, para recuperarlos (`x-device-token`)                            |
| `POST /api/v1/tickets/check`                | Renglones con el precio cambiado de lugar; no guarda nada (`x-device-token`)                 |
| `DELETE /api/v1/tickets/:id`                | Borra un ticket propio por `clientId`; repetirlo no falla (`x-device-token`)                 |
| `GET /api/v1/tickets/:id/review`            | Ahorro contra el promedio de la ciudad, qué estaba más barato (y cuánto) y qué subió (token) |
| `GET /api/v1/usual`                         | Lo comprado en 2 o más tickets, hasta 30 (`x-device-token`)                                  |
| `GET /api/v1/home`                          | Mes actual, `firstMonth`, `lastMonth`, compras y precios (`x-device-token`)                  |
| `GET /api/v1/home/month?month=`             | Resumen de un mes `AAAA-MM` no futuro (`x-device-token`)                                     |
| `GET /api/v1/products/popular`              | Los 5 más escaneados en 60 días; `?category=<slug>` y `?near=1&city=` (ver abajo)            |
| `GET /api/v1/products/search?q=`            | Búsqueda por nombre, también a medias o con una letra mal                                    |
| `GET /api/v1/products/categories`           | Categorías que tienen productos                                                              |
| `GET /api/v1/products/categories/:slug`     | Productos de una categoría                                                                   |
| `GET /api/v1/products/:id/prices`           | Último precio por tienda, ciudad y canal, con `people` y `freshDays`; hasta 5 parecidos      |
| `GET /api/v1/products/cities`               | Ciudades con precios. `popular`, `search` y categorías aceptan `?city=`                      |
| `GET /api/v1/products/names?store=`         | Nombres aprendidos de una tienda                                                             |
| `POST /api/v1/products/basket`              | Total de una lista en cada tienda, con lo que falta                                          |
| `GET /api/v1/moderation/readings`, `/words` | Cadenas que quizá cambiaron su ticket y nombres aprendidos; pide permiso                     |
| `/api/v1/account`                           | Crear, ver, entrar, salir, recuperar, cambiar contraseña y borrar                            |
| `POST /api/v1/reports`                      | Reporta un precio (`x-device-token`)                                                         |
| `/api/v1/moderation`                        | Reportes, acciones, deshacer y cuentas; pide permiso                                         |

`x-device-token` son 32 bytes aleatorios en base64url que genera el teléfono.

## Cuentas y moderación

La cuenta es opcional y junta los tickets de varios teléfonos. No pide correo: se recupera con un código
que se muestra una sola vez. `MODERATOR` oculta precios y productos; solo `ADMIN` ignora a una persona o
cambia cuentas. Nada se borra: toda acción se puede deshacer. La primera cuenta administradora:

```sh
npm run accounts:rol -- tu_usuario ADMIN   # USER, MODERATOR o ADMIN
```

`popular` cuenta tickets distintos subidos en los últimos 60 días (hora del servidor, no la del
ticket). `category=<slug>` deja una categoría (400 si no existe) y `near=1` con `city` cuenta solo
los de esa ciudad (400 sin una ciudad válida); sin `near`, `city` solo cambia el precio. Cada producto trae `category` y
`tickets`.

Un precio muy distinto del conocido espera a que lo confirme el doble de personas, en 3 días distintos.

## El mismo producto escrito distinto

Cada tienda abrevia a su manera. `productKey` junta abreviaturas sin doble lectura
(`domain/abbreviations.ts`), plurales, conectores y empaque, ordena las palabras y trata lo
pesado sin medida como precio por kilo. Tamaños, sabores y variantes nunca se juntan; ante la
duda se sugieren como parecidos.

Cada renglón guarda el nombre original. Al aplicar la migración (y cada vez que cambien las
reglas) se reagrupa lo ya guardado. Es repetible y no borra productos:

```sh
npm run prisma:migrate:deploy
npm run prisma:generate
npm run products:regroup -- --dry-run   # solo muestra qué juntaría
npm run products:regroup
```

Si dos productos quedaron juntos por error, se separan (y se pueden volver a juntar):

```sh
npm run products:separar -- "COCA-COLA SIN AZUCAR 600ML"
npm run products:separar -- "COCA-COLA SIN AZUCAR 600ML" --volver
```

## Ofertas y contenido

Un renglón puede traer `promo` (`2x1`, `3x2`, `4x3`, `segundo`, `socio`, `mayoreo` o `combo`) además de
`regularPrice`. Los precios responden `offer` y `promo`, y el producto `content` (`amount` y `unit`:
litro, kilo o pieza) cuando el nombre dice el tamaño.

Publica esta API **antes** que la web: la versión anterior rechaza `promo`.

## Datos de prueba de las rondas

Se cargan desde la web (`docs/rondas.md`). Solo en una base local:

```sh
npm run rondas:quitar                # cuenta lo que quitaría
npm run rondas:quitar -- --aplicar   # lo quita; no toca otros teléfonos
```

## Comprobaciones

```sh
npm run typecheck && npm run lint && npm run format:check && npm test && npm run build
```

Sin la base levantada, las pruebas de integración se saltan con un aviso.
