/**
 * Un cliente nuevo — nombre y correo. La contraseña temporal la pone el sistema
 * y se muestra una sola vez para compartirla.
 */
import { useRouter } from 'expo-router';
import { useState } from 'react';

import { Boton, Campo, Marcar, Nota, Partes, Paso } from '@/components/admin/paso';
import { useLifeFlow } from '@/hooks/use-lifeflow';
import { createUserProfile } from '@/lib/admin/actions';

/** 12 caracteres al azar, sin los que se confunden al dictarlos (0/O, 1/l/I).
 * null si el equipo no tiene azar seguro (app nativa): ahí la escribe quien crea. */
function claveTemporal(): string | null {
  if (typeof globalThis.crypto?.getRandomValues !== 'function') return null;
  const abc = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';
  return Array.from(globalThis.crypto.getRandomValues(new Uint8Array(12)), (b) => abc[b % abc.length]).join('');
}

export default function AgregarScreen() {
  const router = useRouter();
  const { userId: adminId } = useLifeFlow();
  const [nombre, setNombre] = useState('');
  const [correo, setCorreo] = useState('');
  const [clave, setClave] = useState(() => claveTemporal() ?? '');
  const [escribeClave] = useState(!clave);
  const [conAcceso, setConAcceso] = useState(true);
  const [creando, setCreando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [creado, setCreado] = useState<{ id: string; clave: string; confirmar: boolean } | null>(null);

  if (creado) {
    return (
      <Paso
        volver={false}
        titulo="Cuenta creada."
        detalle={creado.confirmar
          ? 'Le llega un correo para confirmar. Después entra con estos datos.'
          : 'Compártele estos datos por un canal privado. La contraseña no se vuelve a mostrar aquí.'}>
        <Partes partes={[['Correo', correo.trim()], ['Contraseña temporal', creado.clave]]} />
        <Boton label="VER SU FICHA" onPress={() => router.replace(`/admin/cliente/${creado.id}` as never)} />
      </Paso>
    );
  }

  const crear = async () => {
    if (!adminId) return;
    if (!nombre.trim()) { setError('Falta el nombre.'); return; }
    if (!/^\S+@\S+\.\S+$/.test(correo.trim())) { setError('Ese correo no parece completo.'); return; }
    if (clave.length < 8) { setError('La contraseña necesita al menos 8 caracteres.'); return; }
    setCreando(true); setError(null);
    const res = await createUserProfile({
      adminId, email: correo, name: nombre.trim(), password: clave, tier: conAcceso ? 'premium' : undefined,
    });
    setCreando(false);
    if (!res.success || !res.userId) { setError(res.error ?? 'No se pudo crear. Inténtalo de nuevo.'); return; }
    setCreado({ id: res.userId, clave, confirmar: !!res.needsConfirm });
  };
  return (
    <Paso titulo="Un cliente nuevo.">
      <Campo label="Nombre" value={nombre} onChangeText={setNombre} autoComplete="off" />
      <Campo label="Correo" value={correo} onChangeText={setCorreo} autoComplete="off" autoCapitalize="none" autoCorrect={false} keyboardType="email-address" />
      {escribeClave && <Campo label="Contraseña temporal" ayuda="Mínimo 8 caracteres." value={clave} onChangeText={setClave} autoComplete="off" autoCapitalize="none" autoCorrect={false} />}
      <Marcar items={[{
        key: 'acceso', titulo: 'Darle acceso completo desde hoy', detalle: 'Membresía Premium', hecho: conAcceso, onPress: () => setConAcceso((v) => !v),
      }]} />
      {error && <Nota error>{error}</Nota>}
      <Boton label={creando ? 'CREANDO…' : 'CREAR CUENTA'} busy={creando} onPress={crear} />
    </Paso>
  );
}
