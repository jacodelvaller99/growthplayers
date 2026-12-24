/** Contenido — leer, escribir con IA y mover las piezas (tabla content_pieces, solo el equipo). */
import type { PerfilCliente } from '@/data/fabrica';
import { mensajesParaPieza, leerPieza, type Estado, type Pieza } from '@/lib/admin/contenidoLogic';
import { ANUNCIO, leerLunes, LUNES, mensajesParaLunes } from '@/lib/admin/prepararLogic';
import type { LoHablado } from '@/lib/admin/queries';
import { streamAnthropic } from '@/lib/anthropic';
import { supabase } from '@/lib/supabase';

// Tabla nueva, sin tipos generados.
const db: any = supabase;
const tabla = () => db.from('content_pieces');

/** Lanza si no carga: «no hay piezas» y «no se pudieron leer» se dicen distinto. */
export async function fetchPiezas(): Promise<Pieza[]> {
  const { data } = await tabla().select('*').neq('estado', 'descartada').not('tema', 'like', `${LUNES}%`).order('created_at', { ascending: false }).limit(200).throwOnError();
  return data ?? [];
}

// ponytail: el lunes adaptado vive en la misma tabla con «Lunes. » en el tema y nunca avanza de paso,
// así que Claude Code no lo lee. Columna propia si llega a haber un tercer tipo.
export async function fetchLunes(): Promise<Pieza[]> {
  const { data } = await tabla().select('*').neq('estado', 'descartada').like('tema', `${LUNES}%`).order('created_at', { ascending: false }).limit(60).throwOnError();
  return data ?? [];
}

/** Con `anterior` (el de esta misma semana) se escribe encima; si no, uno nuevo. */
export async function escribirLunes(tema: string, hablado: LoHablado, anterior?: Pieza): Promise<Pieza> {
  const guion = leerLunes(await streamAnthropic(
    mensajesParaLunes(tema, hablado.sesiones), () => {}, undefined, 120_000));
  if (!guion) throw new Error('la IA respondió incompleto');
  const { data } = await (anterior ? tabla().update({ guion }).eq('id', anterior.id) : tabla().insert({ tema: LUNES + tema, titulo: tema, guion }))
    .select('*').single().throwOnError();
  return data;
}

/** Escribe una pieza nueva sobre un tema y la deja por aprobar. Con `anuncio`, le habla a ese perfil. */
export async function crearPieza(
  tema: string, hablado: LoHablado, piezas: Pieza[], anuncio?: { perfil: PerfilCliente; llamadas: { summary: string; nombre?: string | null }[] },
): Promise<Pieza> {
  const guardarComo = anuncio ? ANUNCIO + anuncio.perfil.nombre : tema;
  const salida = await streamAnthropic(mensajesParaPieza({
    tema,
    sesiones: hablado.sesiones.filter((s) => s.key_topics?.includes(tema)),
    nombres: Object.values(hablado.nombres),
    usados: piezas.filter((p) => p.tema === guardarComo).map((p) => p.titulo),
    anuncio,
  }), () => {}, undefined, 120_000);
  const pieza = leerPieza(salida);
  if (!pieza) throw new Error('la IA respondió incompleto');
  const { data } = await tabla().insert({ ...pieza, tema: guardarComo }).select('*').single().throwOnError();
  return data;
}

/** Avanza solo si sigue en el paso que se está viendo: dos personas a la vez no la saltan. */
export async function moverPieza(p: Pieza, estado: Estado, cambios: Partial<Pick<Pieza, 'material' | 'enlace'>> = {}): Promise<Pieza> {
  const { data } = await tabla()
    .update({ ...cambios, estado, ...(estado === 'publicada' ? { publicada_at: new Date().toISOString() } : {}) })
    .eq('id', p.id).eq('estado', p.estado).select('*').maybeSingle().throwOnError();
  if (!data) throw new Error('alguien ya la movió');
  return data;
}

/** Comando que deja la conexión guardada en el computador donde corre Claude Code. */
export async function comandoClaude(nueva = false): Promise<string> {
  const { data } = await db.rpc('contenido_token', { p_nueva: nueva }).throwOnError();
  const conexion = JSON.stringify({
    url: process.env.EXPO_PUBLIC_SUPABASE_URL, anon: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY, token: data,
  });
  return `New-Item -ItemType Directory -Force "$HOME\\.polaris" | Out-Null; '${conexion}' | Set-Content -Encoding ascii "$HOME\\.polaris\\contenido.json"`;
}
