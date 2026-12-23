/**
 * Un aviso de sesión async (o que espere a la base) bloquea a supabase-js: con
 * la sesión vencida la app abría sin leer ni guardar nada. Ver use-lifeflow.
 */
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

const RAIZ = join(__dirname, '..', '..');
const archivos = (dir: string): string[] =>
  readdirSync(join(RAIZ, dir), { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? archivos(join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [join(dir, e.name)] : []);

it('ningún onAuthStateChange recibe una función async', () => {
  const usos = ['app', 'hooks', 'lib', 'components'].flatMap(archivos)
    .map((f) => [f, readFileSync(join(RAIZ, f), 'utf8')] as const)
    .filter(([, s]) => s.includes('.onAuthStateChange('));
  expect(usos.length).toBeGreaterThan(0);
  expect(usos.filter(([, s]) => /\.onAuthStateChange\(\s*async\b/.test(s)).map(([f]) => f)).toEqual([]);
});
