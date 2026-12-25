/**
 * Buscar — escribes y aparece. Aquí vive todo lo que no se usa a diario.
 * Un mentor (o un admin sin panel completo) solo encuentra lo que puede abrir.
 */
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';

import { Campo, Lista, Nota, Paso } from '@/components/admin/paso';
import { useAdminRole, useFullPanel } from '@/hooks/use-admin-role';
import { DESTINO_RIESGO, DESTINOS_FABRICA } from '@/lib/admin/fabricaLogic';
import { buscarDestinos, norm, type Destino } from '@/lib/admin/flujoLogic';
import { fetchMentorBoard } from '@/lib/admin/queries';

type Quien = 'todos' | 'admin' | 'completo';
type Item = Destino & { quien: Quien; /** Sale en la lista sin haber escrito nada. */ aLaVista?: boolean };

const ITEMS: Item[] = [
  { titulo: 'Agregar un cliente', claves: 'nuevo cuenta crear alta', ruta: '/admin/agregar', quien: 'completo', aLaVista: true },
  { titulo: 'El equipo', claves: 'mentor asignar quién atiende rol', ruta: '/admin/equipo', quien: 'completo', aLaVista: true },
  { titulo: 'Permisos del equipo', claves: 'rol administrador superadmin mentor closer acceso panel quién puede abrir', ruta: '/admin/permisos', quien: 'completo', aLaVista: true },
  { titulo: 'Invitaciones', claves: 'código enlace invitar', ruta: '/admin/codigos', quien: 'completo', aLaVista: true },
  { titulo: 'Cursos', claves: 'lecciones módulos contenido', ruta: '/admin/cursos', quien: 'completo', aLaVista: true },
  { titulo: 'Textos y videos', claves: 'contenido app', ruta: '/admin/contenido', quien: 'completo', aLaVista: true },
  { titulo: 'Reportes de la comunidad', claves: 'bloquear publicación', ruta: '/admin/comunidad', quien: 'completo', aLaVista: true },
  { titulo: 'Claves', claves: 'conexiones ia correo', ruta: '/admin/claves', quien: 'admin', aLaVista: true },
  { titulo: 'Historial', claves: 'cambios auditoría', ruta: '/admin/auditoria', quien: 'completo', aLaVista: true },
  { titulo: 'Conectar mis grabaciones', claves: 'google meet gemini sesiones agenda', ruta: '/admin/conectar', quien: 'todos', aLaVista: true },
  { titulo: 'Personalizar', claves: 'tema claro oscuro color fondo apariencia', ruta: '/perfil/apariencia', quien: 'todos', aLaVista: true },
  { titulo: 'De qué se está hablando', claves: 'fábrica contenido temas ideas semana mes año', ruta: '/admin/fabrica', quien: 'todos' },
  { titulo: 'Videos en camino', claves: 'contenido grabar editar publicar aprobar tomas b-roll broll reel instagram cámara', ruta: '/admin/fabrica?u=camino', quien: 'todos' },
  { titulo: 'Conectar con Claude', claves: 'contenido claude code clave video broll', ruta: '/admin/fabrica?u=claude', quien: 'completo' },
  { titulo: 'La sesión del lunes', claves: 'guion mentalidad clase', ruta: '/admin/fabrica?u=lunes', quien: 'todos' },
  { titulo: 'Preparar una mentoría', claves: 'guion perfil fábrica preguntas', ruta: '/admin/fabrica?u=mentoria', quien: 'todos' },
  { titulo: 'Un anuncio', claves: 'ads publicidad', ruta: '/admin/fabrica?u=anuncio', quien: 'todos' },
  { titulo: 'La semana', claves: 'temas brief clase resumen', ruta: '/admin/semana', quien: 'completo' },
  { titulo: 'Grabaciones', claves: 'plaud sesiones por revisar audio', ruta: '/admin/plaud', quien: 'completo' },
  { titulo: 'Niveles', claves: 'programa método core premium mastery membresía compró dar subir plan', ruta: '/admin/niveles', quien: 'completo' },
  { titulo: 'Puertas', claves: 'espacio abrir cerrar candado avalon comunidad solicitudes entrada acceso', ruta: '/admin/puertas', quien: 'completo' },
  { titulo: 'El ciclo de un cliente', claves: 'venta contrato cuenta nivel mentor renovar proceso pasos', ruta: '/admin/niveles?v=ciclo', quien: 'completo' },
  { titulo: 'Accesos por vencer', claves: 'dinero membresía pago renovar', ruta: '/admin/accesos', quien: 'completo' },
  { titulo: 'Membresías', claves: 'dinero pago plan acceso', ruta: '/admin/membresias', quien: 'completo' },
  { titulo: 'Uso de la app', claves: 'tracción activos quién entra', ruta: '/admin/traccion', quien: 'completo' },
  { titulo: 'Tablero de ventas', claves: 'embudo campañas vendido cobrado dinero', ruta: '/admin/tablero', quien: 'completo' },
  { titulo: 'Volver a llamar', claves: 'seguimiento seguimientos llamadas pendientes agenda reserva excel', ruta: '/admin/tablero?v=llamadas', quien: 'completo' },
  { titulo: 'Cerrar una llamada de venta', claves: 'closer colgar oferta resultado', ruta: '/admin/tablero?v=llamada', quien: 'completo' },
  { titulo: 'Cobros', claves: 'cuotas pendientes vencidas por cobrar dinero', ruta: '/admin/tablero?v=cobros', quien: 'completo' },
  { titulo: 'Contratos', claves: 'contrato acuerdo firma firmado cliente pdf', ruta: '/admin/tablero?v=contratos', quien: 'completo' },
  { titulo: 'Closers', claves: 'vendedores ventas acceso rango permisos equipo comercial', ruta: '/admin/closers', quien: 'completo' },
  { titulo: 'Qué decir en una venta', claves: 'guion closer objeciones guía llamada', ruta: '/admin/tablero?v=guia', quien: 'completo' },
  { titulo: 'Ventas', claves: 'llamadas objeciones', ruta: '/admin/ventas', quien: 'completo' },
  { titulo: 'Lista completa de clientes', claves: 'usuarios cuentas rol correo', ruta: '/admin/usuarios', quien: 'completo' },
  { titulo: 'Quién podría irse', claves: 'riesgo retención', ruta: '/admin/mission-control', quien: 'completo' },
  { titulo: 'Tareas de los clientes', claves: 'ejecución seguimiento vencidas', ruta: '/admin/mentores/ejecucion', quien: 'completo' },
  { titulo: 'Riesgo y compromiso', claves: 'inteligencia', ruta: '/admin/inteligencia', quien: 'completo' },
  { titulo: 'Cómo duermen', claves: 'relojes sueño biometría', ruta: '/admin/biometria', quien: 'completo' },
  { titulo: 'Lo que Norman recuerda', claves: 'memoria', ruta: '/admin/memoria', quien: 'completo' },
  { titulo: 'Ranking', claves: 'puntaje posiciones', ruta: '/admin/ranking', quien: 'completo' },
  { titulo: 'Pregúntale a la IA', claves: 'copiloto', ruta: '/admin/copilot', quien: 'completo' },
];

export default function BuscarScreen() {
  const router = useRouter();
  const esAdmin = useAdminRole() === 'admin';
  const completo = useFullPanel();
  const [q, setQ] = useState('');
  const [clientes, setClientes] = useState<{ id: string; nombre: string }[]>([]);
  useEffect(() => {
    fetchMentorBoard().then((cs) => setClientes(cs.map((c) => ({ id: c.user_id, nombre: c.name?.trim() || 'Cliente' }))));
  }, []);

  const permitidos = useMemo(
    () => ITEMS.filter((x) => x.quien === 'todos' || (x.quien === 'admin' && esAdmin) || (x.quien === 'completo' && completo)),
    [esAdmin, completo],
  );
  const destinos = useMemo(() => [
    ...clientes.flatMap((c): Destino[] => [
      { titulo: c.nombre, claves: 'cliente', ruta: `/admin/cliente/${c.id}` },
      ...(esAdmin ? [{ titulo: `Contraseña de ${c.nombre}`, claves: 'clave acceso entrar cuenta', ruta: `/admin/cliente/${c.id}?v=cuenta` }] : []),
      ...(completo ? [{ titulo: `Nivel de ${c.nombre}`, claves: 'programa membresía acceso', ruta: `/admin/cliente/${c.id}?v=nivel` }] : []),
      ...(completo ? [{ titulo: `Qué puede abrir ${c.nombre}`, claves: 'puertas espacios permiso acceso', ruta: `/admin/cliente/${c.id}?v=puertas` }] : []),
      { titulo: `Mentorías de ${c.nombre}`, claves: 'sesiones notas fichas', ruta: `/admin/cliente/${c.id}?v=mentorias` },
    ]),
    ...permitidos,
    ...DESTINOS_FABRICA,
  ], [clientes, permitidos, esAdmin, completo]);

  const vacio = !q.trim();
  // En una urgencia, la hoja de riesgo va primero; salvo que se esté escribiendo un nombre («Cris» está en «crisis»).
  const hallados = buscarDestinos(q, destinos);
  const esNombre = clientes.some((c) => norm(c.nombre).split(/\s+/).some((w) => w.startsWith(norm(q)))) ? 1 : 0;
  const lista = vacio
    ? permitidos.filter((x) => x.aLaVista)
    : [...hallados.slice(0, esNombre), ...buscarDestinos(q, [DESTINO_RIESGO]), ...hallados.slice(esNombre)];
  return (
    <Paso volver={false} titulo="¿Qué necesitas?">
      <Campo
        label="Un nombre, contraseña, cursos…"
        value={q}
        onChangeText={setQ}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        onSubmitEditing={() => { if (!vacio && lista[0]) router.push(lista[0].ruta as never); }}
      />
      {lista.length === 0
        ? <Nota>No aparece. Prueba con un nombre o con otra palabra.</Nota>
        : <Lista items={lista.map((d) => ({ key: d.ruta + d.titulo, titulo: d.titulo, onPress: () => router.push(d.ruta as never) }))} />}
    </Paso>
  );
}
