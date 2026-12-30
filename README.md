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

| Método y ruta                           | Qué hace                                                                     |
| --------------------------------------- | ---------------------------------------------------------------------------- |
| `GET /health`                           | Estado del servidor                                                          |
| `POST /api/v1/tickets`                  | Guarda un ticket (`x-device-token`); repetir el mismo `clientId` no duplica  |
| `GET /api/v1/tickets`                   | Los tickets de ese teléfono, para recuperarlos (`x-device-token`)            |
| `DELETE /api/v1/tickets/:id`            | Borra un ticket propio por `clientId`; repetirlo no falla (`x-device-token`) |
| `GET /api/v1/home`                      | Mes actual, `firstMonth`, `lastMonth`, compras y precios (`x-device-token`)  |
| `GET /api/v1/home/month?month=`         | Resumen de un mes `AAAA-MM` no futuro (`x-device-token`)                     |
| `GET /api/v1/products/popular`          | Los 5 más escaneados                                                         |
| `GET /api/v1/products/search?q=`        | Búsqueda por nombre, también a medias o con una letra mal                    |
| `GET /api/v1/products/categories`       | Categorías que tienen productos                                              |
| `GET /api/v1/products/categories/:slug` | Productos de una categoría                                                   |
| `GET /api/v1/products/:id/prices`       | Último precio por tienda y hasta 5 parecidos (`similar`)                     |

`x-device-token` son 32 bytes aleatorios en base64url que genera el teléfono.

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
