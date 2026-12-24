// ─── Claude Sonnet 4.6 — primario de Norman, SOLO vía ai-proxy ────────────────
// La clave de Anthropic vive exclusivamente como secret del servidor
// (supabase/functions/ai-proxy). NO existe camino directo client-side:
// deliberado — la clave jamás se inline-a en el bundle.
//
// El proxy traduce el SSE del Messages API de Anthropic al formato OpenAI,
// así que el parseSSEStream compartido funciona sin cambios.

import { ENV } from '@/app/config/env';
import type { ChatMessage } from './nvidia';
import { parseSSEStream, createStreamGuard } from './nvidia';

/**
 * Hace streaming de la respuesta de Claude (claude-sonnet-4-6) vía ai-proxy.
 * Lanza si el proxy no está configurado — el caller (mentor.ts) cae al
 * siguiente proveedor de la cadena.
 */
export async function streamAnthropic(
  messages: ChatMessage[],
  onChunk: (delta: string) => void,
  signal?: AbortSignal,
  /** Tope total. El de siempre alcanza para un chat, no para un texto largo. */
  totalMs?: number,
): Promise<string> {
  if (!ENV.aiProxyUrl) {
    throw new Error('Claude requiere ai-proxy (EXPO_PUBLIC_AI_PROXY_URL no configurada).');
  }
  const guard = createStreamGuard(signal, { totalMs });
  try {
    const { proxyChatFetch } = await import('./aiProxy');
    const response = await proxyChatFetch('anthropic', messages, guard.signal);
    const text = await parseSSEStream(response, onChunk, guard.signal, guard.activity);
    // También con texto a medias: una respuesta cortada no puede pasar por completa.
    if (guard.timedOut) throw new Error('Claude stream timeout');
    // 200 sin una sola palabra es un fallo: antes quedaba guardado un «…» como respuesta.
    if (!text.trim() && !signal?.aborted) throw new Error('Claude respondió vacío');
    return text;
  } catch (err) {
    if (guard.timedOut && !signal?.aborted) throw new Error('Claude stream timeout');
    throw err;
  } finally {
    guard.dispose();
  }
}
