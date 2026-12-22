/**
 * useStaffRole / useIsAdmin — flags de staff robustos y cacheados.
 *
 * Lee `profiles.is_admin` + `profiles.is_mentor` (nunca hardcoded). Antes este
 * chequeo vivía inline en varias pantallas con `.single()` y SIN manejo de
 * error: un hiccup de red o una carrera dejaba el flag en `false` esa sesión,
 * y el botón "Cuadro de Mando" (app/(tabs)/progreso.tsx) aparecía/desaparecía
 * de forma intermitente.
 *
 * `is_mentor` se sumó después (audit Espacio del Mentor): un mentor puro
 * (is_mentor=true, is_admin=false) no tenía NINGÚN botón hacia su Escritorio —
 * los dos accesos a /admin en progreso.tsx estaban gateados solo por isAdmin,
 * así que solo llegaba escribiendo la URL a mano.
 *
 * Robustez:
 *  - `.maybeSingle()` no lanza si hay 0 filas (a diferencia de `.single()`).
 *  - Ante error, CONSERVA el último valor conocido (no degrada a `false`) y lo
 *    registra vía logSilentError — un fallo transitorio nunca oculta el botón a
 *    un staff confirmado.
 *  - Cache por `userId` a nivel de módulo: los remounts no parpadean a `false`
 *    mientras la query vuela.
 *  - Último rol confirmado guardado en el dispositivo: al abrir la app sin red
 *    el botón ya está.
 *  - "Sin fila" NO es "no eres staff": con la sesión a medio restaurar RLS
 *    devuelve null sin error. Se trata como fallo y se reintenta; antes se
 *    cacheaba como `false` y el botón desaparecía hasta reiniciar la app.
 *
 * Es solo UX: la autorización real la imponen RLS (servidor) + el guard de
 * `app/admin/_layout.tsx`. Mostrar el botón nunca concede acceso por sí mismo.
 */
import { useEffect, useState } from 'react';

import { useLifeFlow } from '@/hooks/use-lifeflow';
import { intel } from '@/lib/supabase';
import { logSilentError } from '@/lib/observability';
import { readLocalSync, writeLocal } from '@/storage/local';

export interface StaffRole {
  isAdmin: boolean;
  isMentor: boolean;
}

const NO_ROLE: StaffRole = { isAdmin: false, isMentor: false };
const RETRY_MS = [1500, 4000, 10000, 30000];
const staffCache = new Map<string, StaffRole>();

function knownRole(userId: string): StaffRole {
  return staffCache.get(userId) ?? readLocalSync<StaffRole>(`staff-role-${userId}`) ?? NO_ROLE;
}

export function useStaffRole(): StaffRole {
  const { userId } = useLifeFlow();
  const [role, setRole] = useState<StaffRole>(
    () => (userId ? knownRole(userId) : NO_ROLE),
  );

  useEffect(() => {
    if (!userId) {
      setRole(NO_ROLE);
      return;
    }
    // Siembra inmediata con lo último confirmado (evita parpadeo en remount).
    setRole(knownRole(userId));

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const retry = (attempt: number, why: unknown) => {
      if (cancelled) return;
      logSilentError('useStaffRole', why);
      if (attempt < RETRY_MS.length) timer = setTimeout(() => load(attempt + 1), RETRY_MS[attempt]);
    };
    const load = (attempt: number) => intel.profiles()
      .select('is_admin, is_mentor')
      .eq('id', userId)
      .maybeSingle()
      .then(({ data, error }: { data: any; error: any }) => {
        if (cancelled) return;
        // Conserva el valor previo y reintenta: solo una fila real cambia el rol.
        if (error || !data) {
          retry(attempt, error ?? new Error('perfil sin fila'));
          return;
        }
        const next: StaffRole = {
          isAdmin: data.is_admin === true,
          isMentor: data.is_mentor === true,
        };
        staffCache.set(userId, next);
        void writeLocal(`staff-role-${userId}`, next).catch(() => {});
        setRole(next);
      }, (e: unknown) => retry(attempt, e));
    void load(0);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [userId]);

  return role;
}

/** Wrapper de compatibilidad — los llamadores existentes no cambian. */
export function useIsAdmin(): boolean {
  return useStaffRole().isAdmin;
}
