/** El buscador entiende cómo habla la gente y nunca manda a una pantalla que no existe. */
import { existsSync } from 'fs';
import { join } from 'path';

import { buscar, DESTINOS } from '@/lib/buscadorLogic';

const primero = (t: string) => {
  const r = buscar(t);
  return r.tipo === 'lista' ? r.items[0]?.titulo : r.tipo;
};

describe('buscar', () => {
  it.each([
    ['no puedo dormir', 'Sueño'],
    ['Estoy muy ansioso', 'Respirar'],
    ['tengo ESTRÉS', 'Respirar'],
    ['cuándo es mi mentoría', 'Mentoría'],
    ['quiero escribir', 'Diario'],
    ['qué dicen mis exámenes', 'Exámenes'],
    ['cerrar sesión', 'Ajustes'],
    ['borrar mis datos', 'Mis datos'],
    ['modo oscuro', 'Apariencia'],
    ['nutrición', 'Nutrición'],
    ['racha', 'Calendario'],
  ])('«%s» → %s', (texto, titulo) => expect(primero(texto)).toBe(titulo));

  it('vacío o solo muletillas: propone cinco o ninguno, sin romperse', () => {
    const vacio = buscar('   ');
    expect(vacio.tipo === 'lista' && vacio.items).toHaveLength(5);
    expect(buscar('no me el la')).toEqual({ tipo: 'lista', items: [] });
    expect(buscar('xyzzy')).toEqual({ tipo: 'lista', items: [] });
    expect(buscar('(((  ***')).toMatchObject({ tipo: 'lista' });
  });

  it.each([
    'me quiero suicidar', 'pienso en el suicidio', 'quiero morir', 'no quiero vivir más',
    'quitarme la vida', 'hacerme daño', 'NO QUIERO SEGUIR VIVIENDO', 'quiero matarme',
  ])('crisis: «%s» muestra ayuda, no una práctica', (t) => expect(buscar(t)).toEqual({ tipo: 'crisis' }));

  it('no confunde cansancio con crisis', () => {
    expect(buscar('estoy muerto de cansancio').tipo).toBe('lista');
  });

  it('cada destino es una pantalla que existe', () => {
    const app = join(__dirname, '../../app');
    for (const d of DESTINOS.filter((x) => x.route !== 'leccion')) {
      const ok = existsSync(join(app, `${d.route}.tsx`)) || existsSync(join(app, d.route, 'index.tsx'));
      expect(`${d.titulo}: ${ok}`).toBe(`${d.titulo}: true`);
    }
  });
});
