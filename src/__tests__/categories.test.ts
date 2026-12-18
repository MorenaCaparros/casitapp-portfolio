import { filterItems, normalize, usedCategories } from '@/features/categories/categories';

const items = [
  { name: 'Lavar los platos', category: 'kitchen' },
  { name: 'Limpiar el baño', category: 'cleaning' },
  { name: 'Salida al cine', category: null },
  { name: 'Cocinar', category: 'kitchen' },
];

describe('categorías y búsqueda', () => {
  it('busca sin importar mayúsculas ni acentos', () => {
    expect(normalize('  Baño ')).toBe('bano');
    expect(filterItems(items, 'BANO', null).map((i) => i.name)).toEqual(['Limpiar el baño']);
    expect(filterItems(items, 'cine', null)).toHaveLength(1);
  });

  it('filtra por categoría y combina con el texto', () => {
    expect(filterItems(items, '', 'kitchen')).toHaveLength(2);
    expect(filterItems(items, 'coc', 'kitchen').map((i) => i.name)).toEqual(['Cocinar']);
    expect(filterItems(items, 'coc', 'cleaning')).toEqual([]);
  });

  it('lo que no tiene categoría cuenta como "other"', () => {
    expect(filterItems(items, '', 'other').map((i) => i.name)).toEqual(['Salida al cine']);
  });

  it('sin texto ni categoría muestra todo', () => {
    expect(filterItems(items, '  ', null)).toHaveLength(4);
  });

  it('solo ofrece las categorías que tienen algo, en el orden de la lista', () => {
    expect(usedCategories(items, ['cleaning', 'kitchen', 'laundry', 'other'] as const)).toEqual([
      'cleaning',
      'kitchen',
      'other',
    ]);
  });
});
