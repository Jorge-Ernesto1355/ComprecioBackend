# Casos del seed

Revisado el 30 de diciembre de 2026 en la web y la API locales. Los 16 arreglos ya están hechos, y también
categorías, historial de precios, tiendas cercanas y foto propia.

## Arreglado

La tabla de casos conserva lo que pasaba **antes**. Esto pasa ahora:

| Arreglo                       | Antes                                                     | Ahora                                                                                                                   |
| ----------------------------- | --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| 1 y 2. Precios mal capturados | Ahorro de $1,970.59 (usuario 30)                          | $17.29. Con pocos precios muy distintos no se recomienda ninguno. El formulario avisa si ya compraste eso a otro precio |
| 3. Tiendas duplicadas         | La galleta salía en 12 tiendas                            | Sale en 6                                                                                                               |
| 4. Lo que no es producto      | TOTAL, IVA, CAMBIO y un teléfono salían                   | No salen. Siguen en el ticket de quien los guardó                                                                       |
| 5. Recuperar tickets          | Un ticket dañado impedía traer todos                      | Trae 12 y avisa que 2 venían dañados                                                                                    |
| 6. Otro nombre                | Aceite, huevo, papel y detergente repetidos               | Se unen. Los nombres incompletos quedan aparte                                                                          |
| 7. Fechas                     | Una fecha de 2001 o de 2027 se guardaba sin preguntar     | El formulario pide confirmar. El inicio retrocede máximo 2 años                                                         |
| 8. Ticket repetido            | Con otra fecha no avisaba; tres teléfonos eran tres votos | Avisa si 3 o más productos son idénticos. El mismo ticket cuenta un voto                                                |
| 9. Kilo o pieza               | Dos aguacates iguales, a $14 y $52                        | Dicen "por pieza" y "por kilo". La guayaba de 1 kg y la de 0.855 kg son una                                             |
| 10. Limpieza                  | Se veían etiquetas y acentos rotos                        | Se limpian. Con letras perdidas (`PI�A`) no se compara. El ticket propio conserva lo escrito                            |
| 11. 3x2 y ofertas             | Proponía $42 donde se pagó $28                            | Botón "Sí, era 3x2". La comparación dice "En oferta"                                                                    |
| 12. Letras confundidas        | —                                                         | El formulario ya proponía LALA, COCA y ACEITE; faltaba Foca. Lo ya guardado mal sigue aparte                            |
| 13. API                       | Aceptaba nombre vacío y cantidad 0                        | Los rechaza                                                                                                             |
| 14. Tiempo                    | "hace 6777 días"                                          | "hace 18 años"                                                                                                          |
| 15. Dibujos                   | Un huevo para el Kinder                                   | Dibujo de su categoría                                                                                                  |
| 16. Detalles                  | `1/6L` era 0.167 L; ofrecía la light como igual           | Son 6 L; ya no la ofrece. Los nombres largos se recortan en las listas                                                  |
| Búsqueda                      | "choclate" y "refresco" no daban nada                     | "choclate" da chocolates; "refresco" da Coca, Fanta y otras                                                             |

Siguen aparte a propósito: `coca de 600`, `Nutrioli 850`, `CC REF 600`, `leche lala roja`, `atun dolores`,
`pan bimbo grande`, `papel de baño petalo 4`, `DETERGENTE EN POLVO FOCA` y `33.8 OZ`. Tampoco se une
`Abarrotes la eskina`: no es una cadena conocida. La frase de 120 letras (C8) sigue saliendo.

Para aplicar las reglas nuevas a lo ya guardado: `npm run products:regroup -- --dry-run` y luego sin
`--dry-run`. No borra nada. Ya se corrió en la base local.

## Cómo cargarlo

Desde `ComprecioBackend`, con la base local encendida:

| Comando                 | Qué carga                                                    |
| ----------------------- | ------------------------------------------------------------ |
| `npm run seed`          | Todo                                                         |
| `npm run seed:normales` | 600 precios, 150 productos, 15 tiendas, 30 usuarios, 90 días |
| `npm run seed:sucios`   | 244 precios raros (29 % del total)                           |

- Se detiene si la base no está en `localhost` o `127.0.0.1`.
- Repetirlo agrega 0 tickets. No borra nada.
- Las fechas parten del 30 de diciembre de 2026. Si lo miras semanas después, los precios se verán viejos.

## Cómo verlo

Las rutas son de `http://localhost:3005`. La búsqueda y los productos se ven igual para todos.
El inicio y los tickets dependen del usuario. **Abre estos enlaces en una ventana privada**: cambian
los tickets de ese navegador por los del usuario de prueba.

- Usuario 30, casos sucios: `/tickets/recuperar#aCu5aVBAMJGrn6RUS72oomE0ShOVh55Thq2FmJ5QmF4`
- Usuario 01, normal: `/tickets/recuperar#JMEkNxmKUDiNm0LxFvnYI1R9Z9ElnxqclmbXEiYk6fo`
- Usuario 29, precio negativo: `/tickets/recuperar#xvgOaxj9j6pLLwHWEJfVtF8Al67b5EmDnH_ePvJcE_8`

## Lo que pediste y no existía

No cambié el esquema de la base.

| Pediste                        | Qué hay hoy                                                                                                                                                        |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Ubicación de tiendas           | 12,978 sucursales de 17 cadenas, de OpenStreetMap, en `Comprecio/public/tiendas.json`. Pueden faltar o estar cerradas. El ticket no dice en qué sucursal se compró |
| Usuarios con nombre            | Un usuario es un teléfono anónimo                                                                                                                                  |
| Categorías                     | `/categorias`: 9 y "Otros". Se deducen del nombre, no se guardan                                                                                                   |
| Fotos                          | Cada quien puede ponerle foto a un producto; solo la ve en su teléfono. No hay fotos compartidas                                                                   |
| Historial de precios           | En la ficha del producto: gráfica por tienda y lista, hasta un año                                                                                                 |
| Tiendas cercanas               | `/tiendas`: la sucursal más cercana de cada cadena, a 30 km o menos. La ubicación no sale del teléfono                                                             |
| Comparación en pantalla propia | Está dentro del detalle del producto                                                                                                                               |

Para actualizar las sucursales, desde `Comprecio`: `node scripts/tiendas.mjs`. La licencia (ODbL) obliga a
decir que los datos son de OpenStreetMap; la pantalla ya lo dice.

## Tabla de casos

Gravedad: **alta** = la app dice algo falso sobre dinero o deja al usuario sin sus datos;
**media** = confunde o ensucia; **baja** = detalle; **bien** = funciona.

### A. El mismo producto con otro nombre

| Caso | Dato exacto                                                                | Dónde verlo           | Qué debería pasar                                       | Qué pasa hoy                                                         | Gravedad |
| ---- | -------------------------------------------------------------------------- | --------------------- | ------------------------------------------------------- | -------------------------------------------------------------------- | -------- |
| A1   | `Coca Cola 600ml`, `COCA-COLA 600 ML`, `coca de 600`, `CC REF 600`         | `/` buscar "coca"     | Un producto                                             | Las dos primeras se unen. `coca de 600` y `CC REF 600` quedan aparte | alta     |
| A2   | `LALA ENTERA 1L`, `LCHE LALA ENT 1LT`, `leche lala roja 1 litro`           | buscar "leche lala"   | Un producto                                             | Solo se une la primera                                               | alta     |
| A3   | `ACTE NUTRIOLI 850ML`, `Nutrioli 850`, `ACEITE COMESTIBLE NUTRIOLI 850 ML` | buscar "nutrioli"     | Un producto                                             | Salen 4 productos                                                    | alta     |
| A4   | `PAN BCO BIMBO 680G`, `BIMBO BLANCO GDE 680G`, `pan bimbo grande`          | buscar "bimbo"        | Unir los dos primeros; el tercero no dice el peso       | Solo se une el primero                                               | alta     |
| A5   | `HVO SAN JUAN 18PZ`, `HUEVO SAN JUAN C/18`, `Huevos San Juan 18 piezas`    | buscar "huevo"        | Un producto                                             | Ninguno se une. `HVO` ni aparece                                     | alta     |
| A6   | `PAP HIG PETALO 4R`, `PAPEL HIG PETALO 4 ROLLOS`, `papel de baño petalo 4` | buscar "petalo"       | Un producto                                             | Salen 4 productos                                                    | alta     |
| A7   | `DET FOCA 1KG`, `FOCA 1 KG`, `DETERGENTE EN POLVO FOCA 1KG`                | buscar "foca"         | Un producto                                             | Salen 4 productos                                                    | alta     |
| A8   | `ATUN DOL AGUA 140G`, `ATUN DOLORES EN AGUA 140GR`, `atun dolores`         | buscar "atun dolores" | Unir los dos primeros; el tercero no dice si es en agua | Solo se une el segundo                                               | alta     |
| A9   | `JAM PAVO FUD 250G`, `JMON FUD PAVO 250 G`, `jamon de pavo fud 1/4`        | buscar "jamon"        | Un producto (1/4 de kilo = 250 g)                       | Solo se une el primero                                               | alta     |

### B. Parecidos que no se deben unir

| Caso | Dato exacto                                                          | Dónde verlo                    | Qué debería pasar                  | Qué pasa hoy                                                          | Gravedad |
| ---- | -------------------------------------------------------------------- | ------------------------------ | ---------------------------------- | --------------------------------------------------------------------- | -------- |
| B1   | Coca `600ML`, `SIN AZUCAR 600ML`, `LIGHT 600ML`                      | `/productos/seed-041cc396f093` | Separados                          | Separados. Se ofrecen como "Puede ser el mismo producto", y no lo son | baja     |
| B1   | `COCA COLA S/A 600ML`                                                | buscar "coca"                  | Unir con `SIN AZUCAR`              | Queda aparte                                                          | media    |
| B2   | Lala entera, deslactosada y deslactosada light, 1 L                  | buscar "lala"                  | Separadas                          | Separadas                                                             | bien     |
| B3   | `AGUA BONAFONT 1/6L` (garrafón de 6 L), $45                          | `/productos/seed-559e26bac52a` | Contar 6 litros                    | Se guarda como 0.167 litros. El nombre se ve bien                     | baja     |
| B4   | `YOGURT LALA FRESA 220G` dos veces en un ticket: $13 y $10 de oferta | `/productos/seed-9c0fa5b052fe` | Mostrar $10 y avisar que es oferta | Muestra $10 sin decir que es oferta                                   | media    |

### C. Nombres que no van

| Caso | Dato exacto             | Dónde verlo                    | Qué debería pasar                | Qué pasa hoy                                                | Gravedad |
| ---- | ----------------------- | ------------------------------ | -------------------------------- | ----------------------------------------------------------- | -------- |
| C1   | `asdf` $10              | `/` usuario 30                 | No salir en comparaciones        | Sale en "Lo que más compras" y "Más barato en…"             | media    |
| C2   | `producto` $25          | buscar "producto"              | Igual                            | Sale como producto, con tienda más barata                   | media    |
| C3   | `TOTAL` $356.50         | buscar "total"                 | No ser un producto               | Sale: "Desde $356.50 en Walmart"                            | alta     |
| C4   | `IVA` $48.20            | `/` usuario 30                 | No ser un producto               | Sale en "Más barato en…"                                    | alta     |
| C5   | `CAMBIO` $143.50        | `/` usuario 30                 | No ser un producto               | Sale en las dos listas del inicio                           | alta     |
| C6   | `669 555 0123` $15      | `/` usuario 30                 | No publicar un teléfono          | Es el primero de las dos listas y cualquiera puede buscarlo | alta     |
| C7   | `🍅🥑🔥` $32            | `/tickets` usuario 30          | Pedir un nombre                  | Se guarda. Buscar 🍅 no encuentra nada                      | baja     |
| C8   | Una frase de 120 letras | `/productos/seed-8feaeb9f437f` | Recortar el nombre en las listas | No rompe la pantalla, pero ocupa 8 líneas en el inicio      | baja     |

### D. Errores de lectura de la cámara

| Caso | Dato exacto                                                             | Dónde verlo         | Qué debería pasar          | Qué pasa hoy                                      | Gravedad |
| ---- | ----------------------------------------------------------------------- | ------------------- | -------------------------- | ------------------------------------------------- | -------- |
| D1   | `LECHE LA1A 1L`, `LECH3 LALA ENTERA 1L`                                 | buscar "la1a"       | Proponer "LALA"            | Productos aparte                                  | media    |
| D2   | `C0CA COLA 600ML`, `ACElTE NUTRI0LI 850ML`                              | buscar "c0ca"       | Unir o proponer corrección | Productos aparte                                  | media    |
| D3   | `JAMÃ“N PAVO FUD 250G`, `AZÃšCAR ESTANDAR 1KG`, `PI�A MIEL`             | buscar "miel"       | Reparar o pedir revisión   | Se guardan rotos. Buscar "piña" no encuentra nada | media    |
| D4   | `ALLETAS MARIAS GAMESA 432G`, `LECHE LALA DESLACTOSA`, `DETERGENTE FOC` | buscar "deslactosa" | Pedir revisión             | Productos aparte                                  | media    |

### E. Precios raros

| Caso        | Dato exacto                                            | Dónde verlo                       | Qué debería pasar        | Qué pasa hoy                                                                           | Gravedad |
| ----------- | ------------------------------------------------------ | --------------------------------- | ------------------------ | -------------------------------------------------------------------------------------- | -------- |
| E1          | $0 en `DULCE PULPARINDO 14G`                           | `/productos/seed-b1c1a23831aa`    | No comparar              | No compara. El formulario pide el precio; la API sí lo acepta                          | bien     |
| E2          | `DESCUENTO CLUB` −$35 y `SALSA HUICHOL` −$21           | `/tickets/recuperar#…` usuario 29 | Recuperar lo demás       | **"No se pudo recuperar"**: pierde el acceso a todos sus tickets y culpa a la conexión | alta     |
| E2          | Lo mismo, por la API y el formulario                   | "Corregir"                        | Rechazarlo               | La API y el formulario lo bloquean. La BD lo acepta                                    | bien     |
| E3          | `COCA COLA 600ML` a $1,850                             | `/productos/seed-041cc396f093`    | Ocultar el precio        | Se oculta, porque hay muchos precios normales                                          | bien     |
| E3          | `PALETA PAYASO 45G`: $18.50 y $1,850                   | `/productos/seed-562ba46b4e6f`    | No comparar              | "Ahorras $1,831.50"                                                                    | alta     |
| E3          | El ticket de $1,850 en "Corregir"                      | `/tickets` usuario 30             | Preguntar si es correcto | "Todo listo para guardar"                                                              | alta     |
| E4          | `CREMA DE CACAHUATE ALADINO 425G`: $72 y $7.20         | `/productos/seed-48615fa47bd4`    | No recomendar $7.20      | Oxxo es "El más barato" con $7.20                                                      | alta     |
| E5          | `AGUACATE HASS`: $14 por pieza y $52 por kilo          | `/productos/seed-dbf5818ef2db`    | Decir "pieza" o "kilo"   | No los mezcla, pero los dos se llaman igual y no dicen la unidad                       | media    |
| E6          | `GUAYABA`: 1 kg a $39 y 0.855 kg a $42                 | buscar "guayaba"                  | Un producto por kilo     | Dos productos iguales, sin compararse                                                  | media    |
| E7          | 3x2: `JUGO JUMEX MANZANA 335ML`, 3 × $14 = $28         | `/tickets` usuario 30             | Aceptar la promoción     | El formulario dice que no cuadra y propone $42. El precio no se compara                | media    |
| E8          | `YOGURT GRIEGO OIKOS 150G`: 1 × $17 y 1 × $68 (eran 4) | `/productos/seed-e8cca788069f`    | Dudar del $68            | Lo compara: $68 contra $17                                                             | alta     |
| E9          | `SALSA HUICHOL 190ML`, cantidad 0, $21                 | `/productos/seed-0149ebb160a3`    | No contarlo              | La API lo acepta y sale como precio de Walmart. El formulario lo bloquea               | baja     |
| E3, E4 y E8 | Los tres precios juntos                                | `/` usuario 30                    | Ahorro cercano a $23     | **"Ahorro estimado $1,970.59"**; $1,947.30 son falsos                                  | alta     |

### F. Unidades mezcladas

| Caso | Dato exacto                                    | Dónde verlo                    | Qué debería pasar     | Qué pasa hoy                             | Gravedad |
| ---- | ---------------------------------------------- | ------------------------------ | --------------------- | ---------------------------------------- | -------- |
| F1   | `LECHE SELLO ROJO` con `1L`, `1000 ml`, `1 lt` | `/productos/seed-68dca704f5d7` | Un producto           | Se unen                                  | bien     |
| F1   | Con `1 LTO` y `33.8 OZ`                        | mismo                          | Un producto           | Quedan aparte; se ofrecen como parecidos | media    |
| F1   | Sin medida                                     | mismo                          | Aparte, como parecido | Así pasa                                 | bien     |

### G. Tiendas duplicadas

| Caso | Dato exacto                                              | Dónde verlo                    | Qué debería pasar | Qué pasa hoy                                                        | Gravedad |
| ---- | -------------------------------------------------------- | ------------------------------ | ----------------- | ------------------------------------------------------------------- | -------- |
| G1   | `WALMART`, `Wal-Mart`, `Wal Mart Supercenter`, `wlamart` | `/productos/seed-292a0f55a2d0` | Una tienda        | Cuatro tiendas                                                      | alta     |
| G2   | `BODEGA AURRERÁ`, `Aurrera`, `Bodega Aurera`             | mismo                          | Una tienda        | Tres tiendas                                                        | alta     |
| G3   | `Casa Ley`, `LEY`, `Oxxo.`, `Abarrotes la eskina`        | mismo                          | Ley una sola vez  | Ley sale dos veces. `Oxxo.` sí se une a Oxxo, pero muestra el punto | alta     |
| G4   | `***` y sin tienda                                       | mismo                          | No comparar       | No se comparan                                                      | bien     |

La galleta dice "Lo encontramos en 12 tiendas"; en realidad son 6.

### H. Categoría y foto

| Caso | Dato exacto                                                        | Dónde verlo                    | Qué debería pasar   | Qué pasa hoy                                           | Gravedad |
| ---- | ------------------------------------------------------------------ | ------------------------------ | ------------------- | ------------------------------------------------------ | -------- |
| H1   | `CHOCOLATE HUEVO KINDER 20G`                                       | `/productos/seed-c16eb67b53f0` | No dibujar un huevo | Dibuja un huevo                                        | baja     |
| H1   | `JABON DE LECHE GRISI`, `MOLDE PARA PAN`, `SHAMPOO MANZANA SAVILE` | buscar cada uno                | Dibujo neutro       | Por código, dibujan leche, pan y manzana (no los abrí) | baja     |

### I. Fechas

| Caso | Dato exacto                             | Dónde verlo                    | Qué debería pasar            | Qué pasa hoy                                                                       | Gravedad |
| ---- | --------------------------------------- | ------------------------------ | ---------------------------- | ---------------------------------------------------------------------------------- | -------- |
| I1   | Ticket del 15/03/2027                   | `/tickets` usuario 30          | Avisar que es futura         | El formulario dice "Todo listo para guardar". Luego cuenta el día en que se guardó | media    |
| I2   | Ticket del 01/01/2001                   | `/` usuario 30, flecha de mes  | Avisar que es vieja          | El formulario no avisa. El inicio deja retroceder mes por mes hasta 2001           | media    |
| I3   | `CHICLE TRIDENT CANELA 30G`, 10/06/2008 | `/productos/seed-9da8fd7b49fb` | "Hace 18 años"               | "Precio de hace 6777 días"                                                         | baja     |
| I4   | Ticket del 31/12/1899, directo en la BD | `/productos/seed-3e0630865954` | Rechazarlo                   | La API y el formulario lo bloquean. La BD lo acepta: "hace 46385 días"             | baja     |
| I5   | Ticket sin fecha                        | mismo                          | Usar el día en que se guardó | Así pasa                                                                           | bien     |

### J. El mismo ticket dos veces

| Caso | Dato exacto                                         | Dónde verlo                    | Qué debería pasar | Qué pasa hoy                                                                                                       | Gravedad |
| ---- | --------------------------------------------------- | ------------------------------ | ----------------- | ------------------------------------------------------------------------------------------------------------------ | -------- |
| J1   | Soriana $110, enviado dos veces con el mismo id     | `/tickets` usuario 30          | Contar una vez    | Cuenta una vez                                                                                                     | bien     |
| J2   | El mismo ticket, escaneado otra vez con fecha 19/12 | `/tickets` usuario 30          | Avisar            | El gasto suma $110 de más. Por código, el aviso exige la misma fecha si ambas se leyeron (no lo probé en pantalla) | media    |
| J3   | El mismo ticket desde otros dos teléfonos           | `/productos/seed-877d3dd108d7` | Un voto           | Por código, son tres votos (no se nota en pantalla)                                                                | media    |

### K. HTML, comillas y caracteres invisibles

| Caso | Dato exacto                                                     | Dónde verlo                                                    | Qué debería pasar     | Qué pasa hoy                               | Gravedad |
| ---- | --------------------------------------------------------------- | -------------------------------------------------------------- | --------------------- | ------------------------------------------ | -------- |
| K1   | `<script>…</script>` y `<img src=x onerror=…>`                  | `/productos/seed-8ff2c90811a5`, `/productos/seed-91d7aa272b13` | No ejecutarse         | Se muestran como texto. No se ejecuta nada | bien     |
| K2   | `<b>Galleta</b> &amp; leche`                                    | buscar "galleta"                                               | Limpiar las etiquetas | Se ven las etiquetas                       | baja     |
| K3   | `"Queso 'Oaxaca' del rancho"`, `PAN'); DROP TABLE "Product";--` | buscar "queso oaxaca", "drop"                                  | Texto normal          | Texto normal; la tabla sigue ahí           | bien     |
| K4   | `100% NATURAL_50% {{7*7}}`                                      | buscar "100%"                                                  | Encontrar solo ese    | Encuentra solo ese                         | bien     |
| K5   | `CHO​CO​MILK 350G` con espacios invisibles                      | buscar "chocomilk"                                             | Encontrarlo           | No lo encuentra                            | media    |
| K5   | `AGUA …OCOC ED 1L` con el texto invertido                       | `/tickets` usuario 30                                          | Quitar el carácter    | Se guarda y puede mostrar otra cosa        | baja     |
| K6   | Tienda `<b>Tienda</b> "La 'Güera'" & Hijos`                     | `/`, lista de más escaneados                                   | Limpiar el nombre     | Las etiquetas se ven en el inicio de todos | media    |

## Bloqueado por la BD o la API

Cada prueba se deshace al terminar.

| Prueba | Dato                        | BD                      | API        | Formulario          |
| ------ | --------------------------- | ----------------------- | ---------- | ------------------- |
| X1     | Precio $99,999,999,999      | **bloqueado por la BD** | bloquea    | no probado          |
| X2     | Carácter nulo en el nombre  | **bloqueado por la BD** | bloquea    | no probado          |
| X3     | Fecha 30 de febrero         | **bloqueado por la BD** | bloquea    | no probado          |
| X4     | Nombre de más de 120 letras | acepta                  | bloquea    | el campo admite 120 |
| X5     | Precio negativo             | acepta                  | bloquea    | bloquea             |
| X6     | Nombre vacío                | acepta                  | **acepta** | bloquea             |

## Qué se revisó

| Parte                                   | Resultado                                                                                                                                            |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Inicio                                  | Usuarios 01, 29, 30 y visitante nuevo. El 01 se ve razonable                                                                                         |
| Búsqueda                                | Funciona. No tolera errores ("choclate") ni sinónimos ("refresco")                                                                                   |
| Detalle y comparación                   | 14 productos, sin desbordes a 390 px                                                                                                                 |
| Categorías, historial, tiendas cercanas | No existen                                                                                                                                           |
| Escaneo                                 | Las 6 fotos de `tickets_test` se leyeron, entre 10 y 19 s. En 5 pidió revisar algo. Un ticket falso hecho por mí no lo reconoció; no prueba un error |

Se revisó con Chrome sin ventana en tamaño de teléfono, no en un teléfono real.

## Arreglos propuestos

Ya están hechos. Cada uno tiene su prueba, salvo el recorte de nombres largos, que es solo visual.

| #   | Gravedad | Arreglo                                                                                              | Casos           |
| --- | -------- | ---------------------------------------------------------------------------------------------------- | --------------- |
| 1   | alta     | Con pocos precios, si uno es 2.5 veces mayor que otro, no recomendar ni sumar ahorro                 | E3, E4, E8      |
| 2   | alta     | Avisar en el formulario cuando un precio es muy distinto al conocido                                 | E3, E4, E8      |
| 3   | alta     | Unir las tiendas conocidas aunque estén mal escritas                                                 | G1, G2, G3      |
| 4   | alta     | Dejar fuera de búsqueda, inicio y comparación lo que no es producto: TOTAL, IVA, CAMBIO, teléfonos   | C1 a C7         |
| 5   | alta     | Al recuperar, saltar el ticket dañado y traer los demás                                              | E2              |
| 6   | alta     | Agregar abreviaturas: HVO, HIG, C/18, R, LTO, OZ, S/A. Los nombres incompletos, solo como sugerencia | A1 a A9, B1, F1 |
| 7   | media    | Avisar si la fecha es futura o tiene más de un año, y limitar los meses del inicio                   | I1, I2          |
| 8   | media    | Avisar del ticket repetido aunque cambie la fecha                                                    | J2, J3          |
| 9   | media    | Mostrar "por kilo" o "por pieza", y unir el kilo exacto                                              | E5, E6          |
| 10  | media    | Limpiar etiquetas, caracteres invisibles y acentos rotos al guardar                                  | D3, K2, K5, K6  |
| 11  | media    | Entender el 3x2 y marcar las ofertas en la comparación                                               | E7, B4          |
| 12  | media    | Proponer corrección de letras confundidas (0/O, 1/L)                                                 | D1, D2, D4      |
| 13  | baja     | Rechazar en la API el nombre vacío y la cantidad 0                                                   | X6, E9          |
| 14  | baja     | Decir "hace 18 años", no "hace 6777 días"                                                            | I3, I4          |
| 15  | baja     | No dibujar huevo, leche, pan o manzana si el producto es otra cosa                                   | H1              |
| 16  | baja     | Leer `1/6L` como 6 litros, recortar nombres largos y no ofrecer light como igual a regular           | B1, B3, C8      |

El 5 es alto por su efecto, pero hoy es poco probable: la API y el formulario impiden guardar negativos.

## De dónde salen los precios

En `normales.ts` cada producto lleva `C` (precio con fuente) o `E` (**estimado**).

**Estimado, sin confirmar:**

- Los precios marcados `E`, que son la mayoría.
- Cuánto más cara o barata es cada tienda, y las fechas y ofertas.
- Las zonas de Mazatlán. No confirmé que haya sucursal en cada una.
- **Las abreviaturas de los tickets.** No encontré tickets reales publicados. Salen de los tickets de
  prueba del proyecto ("CAFE LATA NESCA", "GALLETA CANELIT") y de mi estimación.

**Fuentes de los precios `C`:**

- [Nutrioli 850 ml](https://www.walmart.com.mx/ip/aceite-nutrioli-dha-puro-de-soya-850-ml/00750103912674),
  [Maseca 1 kg](https://www.walmart.com.mx/ip/harina-de-maiz-maseca-nixtamalizado-1-kg/00750107740005),
  [Zote 400 g](https://www.walmart.com.mx/ip/jabon-zote-en-barra-blanco-400-g/00750102600537),
  [Nescafé 200 g](https://www.walmart.com.mx/ip/cafe-soluble-nescafe-clasico-200-g/00750105922482),
  [Pepsi 2.5 L](https://www.walmart.com.mx/ip/refresco-pepsi-regular-2-5-l/00750103131025),
  [Coca-Cola](https://www.walmart.com.mx/content/tiendas-oficiales/coca-cola/6759652_9356611) y
  [abarrotes](https://www.walmart.com.mx/content/abarrotes/120005), en Walmart.
- [Nescafé 400 g](https://www.bodegaaurrera.com.mx/ip/cafe-soluble-nescafe-clasico-400-g/00750105862020),
  [galletas](https://www.bodegaaurrera.com.mx/content/abarrotes/galletas/120005_120075) y
  [leche](https://www.bodegaaurrera.com.mx/content/lacteos/leche/120006_120096), en Bodega Aurrera.
- [Coca-Cola 2.5 L](https://super.walmart.com.mx/ip/refresco-coca-cola-sabor-original-2-5-l/00750105530524).
- [Precio del jitomate, Profeco](https://www.chilango.com/noticias/precio-jitomate-kilo-donde-comprar-mas-barato-profeco/).
- [Precios de Coca-Cola 2026](https://www.liderempresarial.com/estos-son-los-precios-de-la-coca-cola-2026-en-mexico/)
  y [su aumento](https://expansion.mx/empresas/2026/08/05/coca-cola-aumenta-de-precios-2026).
- Crónica (leche, Profeco, 25 de agosto de 2026; canasta básica, 2 de diciembre de 2026) e Infobae
  (tortilla, 21 de abril de 2026).
