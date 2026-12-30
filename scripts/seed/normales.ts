/**
 * Datos normales: 15 tiendas, 30 usuarios, 150 productos y 600 precios en 90 días.
 * El precio base viene de una fuente (`C`, ver docs/casos-seed.md) o es estimado (`E`).
 */
import { azar, type Envio, type Renglon } from './comun.js';

const GIROS = [
  'abarrote',
  'bebida',
  'botana',
  'lacteo',
  'fruta',
  'carne',
  'tortilla',
  'hogar',
  'higiene',
] as const;
type Giro = (typeof GIROS)[number];

interface Tienda {
  nombre: string;
  /** Colonia de Mazatlán (estimada). La base no tiene dónde guardarla: solo da coherencia. */
  zona: string;
  /** Qué tan cara es frente al precio base (estimado). */
  factor: number;
  vende: readonly Giro[];
}

const TIENDITA: Giro[] = ['abarrote', 'bebida', 'botana', 'lacteo', 'tortilla', 'hogar', 'higiene'];
const PASO: Giro[] = ['bebida', 'botana', 'lacteo'];

export const TIENDAS: Tienda[] = [
  { nombre: 'Walmart', zona: 'Marina', factor: 1, vende: GIROS },
  { nombre: 'Bodega Aurrera', zona: 'Jacarandas', factor: 0.95, vende: GIROS },
  { nombre: 'Soriana', zona: 'Palos Prietos', factor: 1.03, vende: GIROS },
  { nombre: 'Chedraui', zona: 'Zona Dorada', factor: 0.99, vende: GIROS },
  { nombre: 'Ley', zona: 'Palos Prietos', factor: 1.02, vende: GIROS },
  { nombre: 'Merza', zona: 'Centro', factor: 0.93, vende: ['abarrote', 'bebida', 'hogar'] },
  { nombre: 'Oxxo', zona: 'Centro', factor: 1.16, vende: PASO },
  { nombre: 'Kiosko', zona: 'Olas Altas', factor: 1.14, vende: PASO },
  { nombre: 'Farmacia Guadalajara', zona: 'Centro', factor: 1.09, vende: ['bebida', 'higiene'] },
  { nombre: 'Abarrotes La Esquina', zona: 'Montuosa', factor: 1.1, vende: TIENDITA },
  { nombre: 'Abarrotes Doña Chuy', zona: 'Juárez', factor: 1.08, vende: TIENDITA },
  { nombre: 'Miscelánea Lupita', zona: 'Benito Juárez', factor: 1.12, vende: TIENDITA },
  { nombre: 'Frutería El Güero', zona: 'Centro', factor: 0.88, vende: ['fruta'] },
  { nombre: 'Carnicería La Sonorense', zona: 'Centro', factor: 1.04, vende: ['carne'] },
  { nombre: 'Tortillería San José', zona: 'Montuosa', factor: 0.96, vende: ['tortilla'] },
];

/** «nombre|precio base|C o E». Lo de fruta, carne y tortilla es por kilo. */
const CATALOGO: Record<Giro, string> = {
  abarrote: `
    ACEITE NUTRIOLI 850ML|54|C
    ACEITE 1-2-3 1L|46|E
    ACEITE CAPULLO 840ML|58|E
    ARROZ VERDE VALLE 900G|36|E
    ARROZ SOS 1KG|34|E
    FRIJOL PINTO VERDE VALLE 900G|42|E
    FRIJOL PERUANO VERDE VALLE 900G|52|E
    FRIJOL REFRITO LA COSTENA 580G|29|E
    AZUCAR ESTANDAR 1KG|29|E
    AZUCAR ZULKA 2KG|64|E
    HARINA MASECA 1KG|24|C
    HARINA TRES ESTRELLAS 1KG|27|E
    SAL LA FINA 1KG|19|E
    ATUN DOLORES AGUA 140G|21|C
    ATUN DOLORES ACEITE 140G|21.5|E
    ATUN TUNY AGUA 140G|19|E
    SARDINA CALMEX TOMATE 425G|44|E
    NESCAFE CLASICO 200G|160|C
    NESCAFE CLASICO 400G|227|C
    CAFE LEGAL 200G|58|E
    CHOCOLATE ABUELITA 540G|98|E
    MAYONESA MCCORMICK 390G|49|E
    MOSTAZA MCCORMICK 210G|22|E
    CATSUP DEL MONTE 370G|27|E
    SALSA VALENTINA 370ML|19|E
    SALSA HUICHOL 190ML|21|E
    CHILE JALAPENO LA COSTENA 220G|18|E
    CHILE CHIPOTLE LA MORENA 200G|25|E
    PURE TOMATE DEL FUERTE 210G|9|E
    SOPA MODERNA FIDEO 200G|9.5|E
    SOPA MODERNA CODO 200G|9.5|E
    PASTA BARILLA SPAGHETTI 500G|34|E
    SOPA MARUCHAN CAMARON 64G|17|E
    CALDO KNORR POLLO 100G|29|E
    AVENA QUAKER 800G|52|E
    CEREAL CORN FLAKES 500G|62|E
    CEREAL ZUCARITAS 490G|79|E
    PAN BIMBO BLANCO 680G|47|C
    PAN BIMBO INTEGRAL 675G|54|E
    TORTILLINAS TIA ROSA 22PZ|45|E
    ELOTE HERDEZ 220G|19|E
    MOLE DONA MARIA 235G|56|E
    GELATINA DGARI FRESA 120G|14|E`,
  bebida: `
    COCA COLA 600ML|21.5|C
    COCA COLA SIN AZUCAR 600ML|20|C
    COCA COLA 2.5L|40|C
    COCA COLA 355ML|15.5|C
    COCA COLA 3L|48|E
    PEPSI 600ML|18|E
    PEPSI 2.5L|40.5|C
    SPRITE 600ML|20|E
    FANTA NARANJA 600ML|20|E
    SIDRAL MUNDET 600ML|20|E
    SQUIRT 2L|35|E
    AGUA CIEL 1L|15|E
    AGUA BONAFONT 1.5L|18|E
    AGUA EPURA 1L|13|E
    JUGO JUMEX MANGO 1L|31|E
    JUGO JUMEX DURAZNO 1L|31|E
    JUGO DEL VALLE MANZANA 1L|33|E
    GATORADE NARANJA 600ML|27|E
    ELECTROLIT COCO 625ML|29|E
    CERVEZA PACIFICO 355ML|22|E
    CERVEZA TECATE LIGHT 355ML|20|E
    CERVEZA CORONA 355ML|22|E`,
  botana: `
    SABRITAS ORIGINAL 42G|20|E
    SABRITAS ADOBADAS 42G|20|E
    DORITOS NACHO 58G|20|E
    RUFFLES QUESO 50G|20|E
    CHEETOS TORCIDITOS 52G|16|E
    TAKIS FUEGO 56G|19|E
    TAKIS BLUE HEAT 240G|52|C
    GALLETAS CANELITAS MARINELA 240G|36|C
    GALLETAS MARIAS GAMESA 432G|38|C
    GALLETAS EMPERADOR CHOCOLATE 303G|37|C
    GALLETAS CHOKIS GAMESA 228G|39|C
    GALLETAS SALADITAS GAMESA 186G|24|E
    GANSITO MARINELA 50G|22|C
    PINGUINOS MARINELA 80G|27|E
    CACAHUATE MAFER SALADO 65G|24|E
    MAZAPAN DE LA ROSA 28G|7|E`,
  lacteo: `
    LECHE LALA ENTERA 1L|34|C
    LECHE LALA DESLACTOSADA 1L|36|C
    LECHE LALA LIGHT 1L|34.5|E
    LECHE ALPURA ENTERA 1L|29|C
    LECHE ALPURA DESLACTOSADA 1L|35|C
    LECHE SANTA CLARA ENTERA 1L|41|E
    LECHE CONDENSADA LA LECHERA 375G|33|E
    LECHE EVAPORADA CARNATION 360G|24|E
    CREMA LALA 426ML|42|E
    YOGURT LALA FRESA 220G|13|E
    YOGURT YOPLAIT DURAZNO 242G|15|E
    YOGURT DANONE NATURAL 900G|49|E
    QUESO PANELA FUD 400G|79|E
    QUESO OAXACA LALA 400G|92|E
    QUESO MANCHEGO NOCHE BUENA 400G|118|E
    MANTEQUILLA GLORIA 90G|29|E
    JAMON PAVO FUD 250G|44|E
    SALCHICHA PAVO FUD 500G|48|E
    TOCINO KIR 250G|62|E
    HUEVO SAN JUAN 18PZ|56|E
    HUEVO BACHOCO 12PZ|41|E`,
  fruta: `
    JITOMATE SALADET|50|C
    CEBOLLA BLANCA|28|E
    LIMON COLIMA|38|E
    AGUACATE HASS|52|C
    PLATANO CHIAPAS|24|E
    PAPA BLANCA|34|E
    ZANAHORIA|17|E
    CHILE SERRANO|46|E
    CHILE POBLANO|48|E
    MANZANA GALA|49|E
    NARANJA VALENCIA|22|E
    PAPAYA MARADOL|33|E
    PEPINO|21|E
    MANGO ATAULFO|45|E
    CALABACITA ITALIANA|32|E`,
  carne: `
    PECHUGA POLLO CON HUESO|98|E
    PIERNA Y MUSLO POLLO|56|E
    MOLIDA RES|178|E
    BISTEC RES|205|E
    CHULETA CERDO AHUMADA|138|E
    CHORIZO RANCHERO|124|E
    CARNE ASADA DIEZMILLO|232|E`,
  tortilla: `
    TORTILLA MAIZ|24|C
    TORTILLA HARINA|62|E`,
  hogar: `
    DETERGENTE FOCA 1KG|42|E
    DETERGENTE ARIEL 850G|48|E
    DETERGENTE ROMA 1KG|41|E
    JABON ZOTE BLANCO 400G|28|C
    JABON ZOTE ROSA 400G|28|E
    SUAVITEL FRESCA PRIMAVERA 850ML|29|E
    CLORALEX 950ML|19|E
    FABULOSO LAVANDA 1L|31|E
    PINOL ORIGINAL 828ML|32|E
    SALVO LIMON 750ML|44|E
    PAPEL HIGIENICO PETALO 4 ROLLOS|36|E
    PAPEL HIGIENICO REGIO 12 ROLLOS|124|E
    SERVILLETAS PETALO 420PZ|57|C`,
  higiene: `
    PASTA COLGATE TRIPLE ACCION 75ML|29|E
    SHAMPOO HEAD SHOULDERS 375ML|84|E
    SHAMPOO SEDAL CERAMIDAS 620ML|54|E
    JABON PALMOLIVE NEUTRO 150G|21|E
    JABON ESCUDO 150G|20|E
    DESODORANTE REXONA 45G|42|E
    RASTRILLO PRESTOBARBA 2PZ|46|E
    TOALLAS SABA NOCTURNAS 10PZ|39|E
    PANALES HUGGIES ETAPA 5 40PZ|399|C
    PANALES HUGGIES ETAPA 6 40PZ|349|C
    CREMA NIVEA 200ML|69|E`,
};

export const PRODUCTOS = Object.entries(CATALOGO).flatMap(([giro, texto]) =>
  texto
    .trim()
    .split('\n')
    .map((linea) => {
      const [nombre, base, fuente] = linea.trim().split('|');
      return { nombre: nombre!, base: Number(base), giro: giro as Giro, estimado: fuente === 'E' };
    }),
);

const PRECIOS = 600;
const TICKETS = 150;
const POR_KILO = new Set<Giro>(['fruta', 'carne', 'tortilla']);
/** Los 15 que más se compran: se llevan los precios que sobran tras dar 3 a cada producto. */
const FRECUENTES =
  /^(COCA COLA 600ML|COCA COLA 2.5L|LECHE LALA E|HUEVO SAN|TORTILLA MAIZ|JITOMATE|PAN BIMBO B|AZUCAR EST|ACEITE NUT|FRIJOL PINTO|LECHE LALA D|PLATANO|AGUA CIEL|SABRITAS O|DETERGENTE FOCA)/;

/** Al medio peso, como se etiqueta. */
const alMedio = (valor: number) => Math.max(1, Math.round(valor * 2) / 2);
const centavos = (valor: number) => Math.round(valor * 100) / 100;

export function enviosNormales(): Envio[] {
  const { entre, elige, numero } = azar(20261230);

  const boletas = Array.from({ length: TICKETS }, (_, i) => ({
    // Todos tienen al menos uno; los primeros usuarios son los constantes.
    usuario: i < 30 ? i + 1 : 1 + Math.floor(numero() ** 2 * 30),
    // Cada tienda sale al menos 6 veces; los súper, más.
    tienda: i < 90 ? TIENDAS[i % TIENDAS.length]! : elige(TIENDAS.slice(0, 5)),
    // De ayer a hace 89 días, sin que el orden dependa de la tienda ni del usuario.
    hace: 1 + ((i * 37) % 89),
    renglones: [] as Renglon[],
    lleva: new Set<string>(),
  }));

  /** El precio de cada producto en cada tienda cambia una vez en el periodo, casi siempre sube. */
  const etiquetas = new Map<string, { antes: number; ahora: number; cambio: number }>();
  const etiqueta = (producto: (typeof PRODUCTOS)[number], tienda: Tienda, hace: number) => {
    const clave = `${producto.nombre}@${tienda.nombre}`;
    let precio = etiquetas.get(clave);
    if (!precio) {
      const antes = producto.base * tienda.factor * entre(0.97, 1.03);
      // Lo fresco se mueve más que lo empacado.
      const alza = producto.giro === 'fruta' ? entre(0.85, 1.25) : entre(0.99, 1.07);
      precio = { antes: alMedio(antes), ahora: alMedio(antes * alza), cambio: entre(15, 70) };
      etiquetas.set(clave, precio);
    }
    return hace > precio.cambio ? precio.antes : precio.ahora;
  };

  const frecuentes = PRODUCTOS.filter((p) => FRECUENTES.test(p.nombre));
  const pendientes = [
    ...PRODUCTOS.flatMap((p) => [p, p, p]),
    ...Array.from(
      { length: PRECIOS - PRODUCTOS.length * 3 },
      (_, i) => frecuentes[i % frecuentes.length]!,
    ),
  ];
  const conocido = new Set<string>();
  for (const producto of pendientes) {
    const caben = boletas.filter(
      (b) => b.tienda.vende.includes(producto.giro) && !b.lleva.has(producto.nombre),
    );
    // Primero las tiendas donde aún no se sabe su precio; luego, los tickets más cortos.
    const nuevas = caben.filter((b) => !conocido.has(`${producto.nombre}@${b.tienda.nombre}`));
    const posibles = nuevas.length ? nuevas : caben;
    const menos = Math.min(...posibles.map((b) => b.renglones.length));
    const boleta = elige(posibles.filter((b) => b.renglones.length <= menos + 1));
    const normal = etiqueta(producto, boleta.tienda, boleta.hace);
    const oferta = numero() < 0.12;
    const precio = oferta ? alMedio(normal * entre(0.75, 0.9)) : normal;
    // Nunca kilos exactos: una cantidad entera se lee como pieza (ese es el caso sucio E6).
    const cantidad = POR_KILO.has(producto.giro)
      ? Math.round((Math.floor(entre(0.3, 2.2) * 100) / 100 + 0.005) * 1000) / 1000
      : numero() < 0.8
        ? 1
        : 2;
    boleta.lleva.add(producto.nombre);
    conocido.add(`${producto.nombre}@${boleta.tienda.nombre}`);
    boleta.renglones.push({
      name: producto.nombre,
      quantity: cantidad,
      unitPrice: precio,
      regularPrice: precio < normal ? normal : null,
      total: centavos(cantidad * precio),
      needsReview: false,
    });
  }

  return boletas
    .filter((b) => b.renglones.length)
    .map(({ usuario, tienda, hace, renglones }, i) => ({
      id: `seed-n-${String(i + 1).padStart(3, '0')}`,
      usuario,
      tienda: tienda.nombre,
      hace,
      renglones,
    }));
}
