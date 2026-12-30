import { PRODUCTOS } from '../../../../scripts/seed/normales.js';
import { CATEGORY_LABELS, categoryOf } from './categories.js';

describe('categoría por nombre', () => {
  it.each([
    ['LECHE LALA ENTERA 1L', 'lacteos-huevo'],
    ['LALA ENTERA 1L', 'lacteos-huevo'],
    ['coca de 600', 'bebidas'],
    ['JITOMATE SALADET', 'frutas-verduras'],
    ['PAN BIMBO BLANCO 680G', 'pan-tortillas'],
    ['HVO SAN JUAN 18PZ', 'lacteos-huevo'],
    // Lo que se vende va primero: ni leche, ni huevo, ni pan, ni manzana, ni agua.
    ['JABON DE LECHE GRISI 125G', 'higiene-bebe'],
    ['CHOCOLATE HUEVO KINDER 20G', 'botanas-dulces'],
    ['MOLDE PARA PAN 1PZ', 'limpieza-hogar'],
    ['SHAMPOO MANZANA SAVILE 750ML', 'higiene-bebe'],
    ['ATUN DOLORES EN AGUA 140G', 'despensa'],
    ['CREMA DE CACAHUATE ALADINO 425G', 'despensa'],
    ['CREMA NIVEA 200ML', 'higiene-bebe'],
    ['CREMA LALA 426ML', 'lacteos-huevo'],
    ['PASTEL DE CHOCOLATE', 'pan-tortillas'],
    ['LOMO DE CERDO KG', 'carnes-pescados'],
    ['PILA DURACELL AA 4PZ', 'limpieza-hogar'],
    ['PAPEL ALUMINIO 20M', 'limpieza-hogar'],
    ['JUGO MAGGI 100ML', 'despensa'],
    ['PARACETAMOL 500MG 10 TABS', 'farmacia'],
    ['JARABE AMBROXOL 120ML', 'farmacia'],
    ['CROQUETAS PEDIGREE POLLO 2KG', 'mascotas'],
    ['ALIMENTO PARA GATO WHISKAS ATUN 85G', 'mascotas'],
    ['JABON DE AVENA 120G', 'higiene-bebe'],
    ['XYZ RARO', 'otros'],
  ])('%s es %s', (name, category) => expect(categoryOf(name)).toBe(category));

  it('casi todo el catálogo de prueba tiene categoría', () => {
    const other = PRODUCTOS.map((p) => p.nombre).filter((name) => categoryOf(name) === 'otros');
    expect(other).toEqual([]);
    for (const { nombre } of PRODUCTOS) expect(CATEGORY_LABELS.has(categoryOf(nombre))).toBe(true);
  });
});
