/**
 * Admin CMI Layout
 *
 * Wraps all /admin/* screens with:
 * - is_admin guard (redirects non-admins to /(tabs)/comando)
 * - Persistent sidebar navigation (web) / bottom nav (mobile)
 */

import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { BlurView } from 'expo-blur';
import { Slot, useRouter, usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { palette, spacing, typography, radii, Fonts } from '@/constants/theme';
import { alpha } from '@/constants/themeColors';

import { PolarisLogo } from '@/components/PolarisLogo';
import { PressableScale } from '@/components/polaris';
import { ModeSwitch } from '@/components/ModeSwitch';
import { AiConsentBanner } from '@/components/AiConsentBanner';
import { DESKTOP_MIN, useBreakpoint } from '@/hooks/use-breakpoint';
import { useAppTheme } from '@/hooks/use-app-theme';
import { leerCloser } from '@/hooks/use-closer';
import { useLifeFlow } from '@/hooks/use-lifeflow';
import { AdminRoleProvider } from '@/hooks/use-admin-role';
import { intel } from '@/lib/supabase';
import { logSilentError } from '@/lib/observability';

// Chrome en web = fondo SÓLIDO del tema. BlurView de expo-blur pinta en web un
// rgba fijo por `tint` (no variable CSS) → velo gris oscuro en tema claro.
// Mismo arreglo que DesktopSidebar.tsx y (tabs)/_layout.tsx.
const IS_WEB = Platform.OS === 'web';
const CHROME_BG = IS_WEB ? palette.graphite : alpha(palette.graphite, '99');
const CHROME_BG_STRONG = IS_WEB ? palette.graphite : alpha(palette.graphite, 'cc');

type IconName = React.ComponentProps<typeof MaterialIcons>['name'];

interface NavItem {
  route: string;
  label: string;
  /** En la barra del teléfono, si el nombre completo no cabe. */
  corto?: string;
  icon: IconName;
  /** Rutas que cuelgan de esta sección: la mantienen encendida. */
  incluye?: string[];
  /** Solo con el panel completo (profiles.full_admin_panel). */
  completo?: boolean;
}

// Cinco lugares, los mismos en el computador y en el teléfono. Lo que no se usa
// a diario no está en el menú: se escribe en Buscar (app/admin/buscar.tsx), y
// los análisis de fondo cuelgan de Negocio.
const NAV: NavItem[] = [
  { route: '/admin', label: 'Hoy', icon: 'today', incluye: ['/admin/grabacion/'] },
  {
    route: '/admin/clientes', label: 'Clientes', icon: 'people',
    incluye: ['/admin/cliente/', '/admin/mentor/', '/admin/usuarios', '/admin/agregar'],
  },
  { route: '/admin/fabrica', label: 'Contenido y mentorías', corto: 'Contenido', icon: 'edit-note' },
  {
    route: '/admin/negocio', label: 'Negocio', icon: 'insights', completo: true,
    incluye: [
      '/admin/accesos', '/admin/niveles', '/admin/puertas', '/admin/permisos', '/admin/closers', '/admin/tablero', '/admin/ventas', '/admin/traccion', '/admin/membresias', '/admin/semana', '/admin/mission-control',
      '/admin/mentores', '/admin/inteligencia', '/admin/biometria', '/admin/memoria', '/admin/ranking', '/admin/copilot',
    ],
  },
  { route: '/admin/buscar', label: 'Buscar', icon: 'search' },
];

// El rango closer: en el admin, esto y nada más. Lo que no esté aquí ni se dibuja.
const NAV_VENTAS: NavItem = { route: '/admin/tablero', label: 'Ventas', icon: 'insights' };
const NAV_CLOSER: NavItem[] = [NAV_VENTAS, { route: '/admin/conectar', label: 'Mis reuniones', corto: 'Reuniones', icon: 'mic' }];

/** Lo que abre quien no tiene panel completo (la base impone los datos; esto, las pantallas). */
const RUTAS_SIMPLES = ['/admin/cliente/', '/admin/mentor/', '/admin/grabacion/', '/admin/conectar'];
const PANTALLAS_SIMPLES = NAV.filter((n) => !n.completo).map((n) => n.route);

function seccionDe(pathname: string, items: NavItem[]): string {
  const n = items.find((x) => x.route === pathname || (x.incluye ?? []).some((r) => pathname.startsWith(r)));
  return n?.route ?? '/admin/buscar';
}

function Sidebar({ items, collapsed, onToggle }: { items: NavItem[]; collapsed: boolean; onToggle: () => void }) {
  const pathname = usePathname();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { mode } = useAppTheme();

  const activa = seccionDe(pathname, items);

  return (
    <View style={[
      s.sidebar,
      collapsed ? s.sidebarCollapsed : s.sidebarExpanded,
      { paddingTop: insets.top + spacing.md },
    ]}>
      {/* Chrome estructural, no un botón — blur pesado igual que el sidebar
          de la app cliente (audit "Fluidez Polaris" §Fase 5, commit 41e060d).
          El admin no heredaba nada de eso; ahora reusa el mismo patrón. */}
      {!IS_WEB && <BlurView intensity={100} tint={mode === 'light' ? 'light' : 'dark'} style={StyleSheet.absoluteFill} />}

      {/* Logo / toggle */}
      <Pressable
        style={s.sidebarLogo}
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityLabel={collapsed ? 'Expandir menú' : 'Contraer menú'}>
        <PolarisLogo size={22} color={palette.goldText} />
        {!collapsed && <Text style={s.sidebarTitle}>POLARIS</Text>}
      </Pressable>
      {collapsed ? (
        <Pressable
          style={s.navItem}
          onPress={() => router.replace('/(tabs)/comando' as never)}
          accessibilityRole="button"
          accessibilityLabel="Pasar a modo cliente">
          <MaterialIcons name="swap-horiz" size={20} color={palette.goldText} />
        </Pressable>
      ) : <View style={s.sidebarSwitch}><ModeSwitch current="staff" /></View>}

      <View style={{ flex: 1 }}>
        {items.map((n) => {
          const on = n.route === activa;
          return (
            <PressableScale
              key={n.route}
              style={[s.navItem, on && s.navItemActive]}
              onPress={() => router.push(n.route as never)}
              accessibilityRole="link"
              accessibilityState={{ selected: on }}
              accessibilityLabel={n.label}>
              <MaterialIcons name={n.icon} size={20} color={on ? palette.goldText : palette.ash} />
              {!collapsed && <Text style={[s.navLabel, on && s.navLabelActive]}>{n.label}</Text>}
            </PressableScale>
          );
        })}
      </View>

      {/* Personalizar — mismo atajo que ya tiene DesktopSidebar del cliente
          (commit 985c859). El operador ajusta fondo/señal sin salir del
          panel; aplica en vivo porque el eje de tema es global
          (<html data-theme/data-signal>), no hace falta recargar. */}
      <PressableScale
        style={s.navItem}
        onPress={() => router.push('/perfil/apariencia' as never)}
        accessibilityRole="button"
        accessibilityLabel="Personalizar la app — modo, fondo y color">
        <MaterialIcons name="tune" size={18} color={palette.goldText} />
        {!collapsed && <Text style={s.navLabel}>Personalizar</Text>}
      </PressableScale>
      {/* "Volver a la App" se fue: el interruptor CLIENTE | ADMIN de arriba
          hace eso mismo y es el mismo control que hay del lado del cliente. */}
    </View>
  );
}

// ─── Barra inferior fija (móvil) ──────────────────────────────────────────────
function AdminBottomNav({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { mode } = useAppTheme();
  const activa = seccionDe(pathname, items);
  return (
    <View style={[s.bottomNav, { paddingBottom: Math.max(insets.bottom, spacing.xs) }]}>
      {!IS_WEB && <BlurView intensity={80} tint={mode === 'light' ? 'light' : 'dark'} style={StyleSheet.absoluteFill} />}
      {items.map((n) => {
        const on = n.route === activa;
        return (
          <Pressable
            key={n.route}
            style={s.bottomTab}
            onPress={() => router.push(n.route as never)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={n.label}>
            <MaterialIcons name={n.icon} size={22} color={on ? palette.goldText : palette.smoke} />
            <Text style={[s.bottomTabLabel, on && s.bottomTabLabelActive]} numberOfLines={1}>{n.corto ?? n.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Estado honesto del portero: nunca una pantalla en negro sin explicacion. */
function AdminGateState({
  texto, detalle, accion,
}: {
  texto: string;
  detalle?: string;
  accion?: { label: string; onPress: () => void };
}) {
  return (
    <View style={s.gate}>
      <Text style={s.gateText}>{texto}</Text>
      {detalle ? <Text style={s.gateDetalle}>{detalle}</Text> : null}
      {accion ? (
        <Pressable
          onPress={accion.onPress}
          accessibilityRole="button"
          accessibilityLabel={accion.label}
          style={s.gateBtn}
        >
          <Text style={s.gateBtnText}>{accion.label}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Barra superior del teléfono: la marca y el interruptor CLIENTE | EQUIPO. */
function StaffTopBar({ topInset }: { topInset: number }) {
  const { mode } = useAppTheme();
  return (
    <View style={[s.mentorBar, { paddingTop: topInset + spacing.sm }]}>
      {!IS_WEB && <BlurView intensity={80} tint={mode === 'light' ? 'light' : 'dark'} style={StyleSheet.absoluteFill} />}
      <PolarisLogo size={20} color={palette.goldText} />
      <View style={{ flex: 1 }} />
      <ModeSwitch current="staff" />
    </View>
  );
}

// 'admin' = panel completo (profiles.full_admin_panel); 'simple' = admin sin
// el flag, trabaja como mentor (vista de mentorías) con permisos de admin.
type GateState = 'loading' | 'denied' | 'admin' | 'simple' | 'mentor' | 'closer';

export default function AdminLayout() {
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { userId, isLoaded } = useLifeFlow();
  const [gate, setGate] = useState<GateState>('loading');
  // Un mentor o admin sin panel completo también puede vender: gana Ventas en su menú.
  const [vende, setVende] = useState(false);
  // "Verificando" eterno es un callejon sin salida con mejor letra. Si a los
  // 12s no se resolvio -- token caducado, red caida, RLS mal aplicada -- hay
  // que DECIRLO y dar salida, no dejar a alguien mirando la misma linea.
  const [tardando, setTardando] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const { isDesktop } = useBreakpoint();
  const isWeb = Platform.OS === 'web';
  // Sidebar solo en web ancho; móvil (nativo o web angosto) usa barra inferior.
  // En web lee el ancho real (sincrónico) para evitar el flash del default 375 del hook.
  const showSidebar = isWeb && (typeof window !== 'undefined' ? window.innerWidth >= DESKTOP_MIN : isDesktop);

  useEffect(() => {
    let cancelled = false;
    // profiles.id = auth.uid() (standard Supabase pattern).
    // Robusto: maybeSingle (no lanza si 0 filas). Ante error NO expulsamos al
    // admin (era la causa de "a veces entro, a veces no" en un hiccup de red):
    // reintentamos una vez y, si sigue fallando, quedamos en loading (null →
    // no renderiza, pero tampoco rebota). El acceso SOLO se concede con
    // is_admin/is_mentor === true confirmado — sin regresión de seguridad (RLS manda).
    const check = async (attempt = 0): Promise<void> => {
      // "La sesion todavia no cargo" NO es "no eres admin".
      //
      // Sin esta distincion, entrar directo a cualquier URL de admin -- un
      // marcador, un enlace compartido, recargar la pagina -- rebotaba a
      // Comando: en carga fria `userId` aun no existe, el guard lo leia como
      // denegacion y hacia `router.replace`. Medido: /admin/membresias pintaba
      // una pantalla en negro con los nodos de Comando a altura cero.
      //
      // `isLoaded` es la senal que ya usa el guard de (tabs); aqui faltaba.
      if (!isLoaded) return;
      if (!userId) { if (!cancelled) setGate('denied'); return; }
      const { data, error } = await intel.profiles()
        .select('is_admin, is_mentor, full_admin_panel')
        .eq('id', userId)
        .maybeSingle();
      if (cancelled) return;
      if (error) {
        logSilentError('admin._layout.role', error);
        if (attempt < 1) setTimeout(() => { if (!cancelled) check(attempt + 1); }, 1200);
        return; // mantener loading; nunca conceder acceso ante error
      }
      const row = data as { is_admin?: boolean; is_mentor?: boolean; full_admin_panel?: boolean } | null;
      if (row?.is_admin === true && row.full_admin_panel === true) { setGate('admin'); return; }
      const equipo = row?.is_admin === true ? 'simple' : row?.is_mentor === true ? 'mentor' : null;
      if (equipo) setGate(equipo);
      let closer = false;
      try { closer = await leerCloser(userId); } catch (e) {
        logSilentError('admin._layout.closer', e);
        if (!cancelled && attempt < 1) setTimeout(() => { if (!cancelled) check(attempt + 1); }, 1200);
        return; // sin confirmar no se concede ni se niega
      }
      if (cancelled) return;
      setVende(closer);
      if (equipo) return;
      if (closer) { setGate('closer'); return; }
      setGate('denied');
      router.replace('/(tabs)/comando' as never);
    };
    check();
    const reloj = setTimeout(() => { if (!cancelled) setTardando(true); }, 12000);
    return () => { cancelled = true; clearTimeout(reloj); };
  }, [userId, isLoaded, router]);

  // Sin panel completo (mentores y admins en vista simple) solo se abren las
  // pantallas de trabajo; cualquier otra ruta admin vuelve a Hoy. Efecto
  // SEPARADO del de arriba: reacciona a cada cambio de `pathname` (Expo Router
  // mantiene este _layout montado, solo cambia lo que pinta <Slot/>).
  const pantallaDeCloser = NAV_CLOSER.some((n) => n.route === pathname);
  useEffect(() => {
    if (gate === 'closer' && !pantallaDeCloser) { router.replace('/admin/tablero' as never); return; }
    if (gate !== 'mentor' && gate !== 'simple') return;
    const allowed = (vende && pantallaDeCloser) || PANTALLAS_SIMPLES.includes(pathname) || RUTAS_SIMPLES.some((r) => pathname.startsWith(r))
      || (gate === 'simple' && pathname === '/admin/claves'); // Claves: admins, nunca mentores
    if (!allowed) router.replace('/admin' as never);
  }, [gate, pathname, router, vende, pantallaDeCloser]);

  // Ni una ni otra puede ser una pantalla en negro.
  //
  // Eran dos `return null` mudos. Ante un fallo de red el codigo mantiene
  // `null` a proposito -- correcto, el acceso solo se concede con
  // is_admin === true confirmado -- pero eso dejaba al mentor mirando un
  // rectangulo negro sin saber si carga, si esta roto o si le denegaron.
  // La postura de seguridad no cambia; lo que cambia es que ahora se dice.
  if (gate === 'loading') {
    return tardando
      ? (
        <AdminGateState
          texto="NO PUDIMOS VERIFICAR TU ACCESO"
          detalle="Puede ser tu conexión o una sesión caducada. Vuelve a entrar."
          accion={{ label: 'IR A COMANDO', onPress: () => router.replace('/(tabs)/comando' as never) }}
        />
      )
      : <AdminGateState texto="VERIFICANDO ACCESO" />;
  }
  if (gate === 'denied') return <AdminGateState texto="SIN ACCESO · VOLVIENDO A COMANDO" />;

  const completo = gate === 'admin';
  const items = gate === 'closer' ? NAV_CLOSER
    : [...NAV.filter((n) => completo || !n.completo), ...(vende && !completo ? [NAV_VENTAS] : [])];
  return (
    <AdminRoleProvider role={gate === 'mentor' || gate === 'closer' ? gate : 'admin'} fullPanel={completo}>
      <View style={showSidebar ? s.webRoot : s.mobileRoot}>
        {showSidebar
          ? <Sidebar items={items} collapsed={sidebarCollapsed} onToggle={() => setSidebarCollapsed((c) => !c)} />
          : <StaffTopBar topInset={insets.top} />}
        <View style={showSidebar ? s.webContent : s.mobileContent}>
          {gate !== 'closer' && <AiConsentBanner />}
          {(gate !== 'closer' || pantallaDeCloser) && <Slot />}
        </View>
        {!showSidebar && <AdminBottomNav items={items} />}
      </View>
    </AdminRoleProvider>
  );
}

const SIDEBAR_W = 220;
const SIDEBAR_W_COLLAPSED = 56;

const s = StyleSheet.create({
  gate: {
    flex: 1,
    backgroundColor: palette.black,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  gateDetalle: {
    ...typography.caption,
    color: palette.smoke,
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
    marginTop: spacing.sm,
    maxWidth: 320,
  },
  gateBtn: {
    marginTop: spacing.xl,
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: palette.lineGold,
  },
  gateBtnText: { ...typography.label, color: palette.goldText, fontSize: 10, letterSpacing: 1.6 },
  gateText: {
    ...typography.label,
    color: palette.smoke,
    fontSize: 11,
    letterSpacing: 2,
    textAlign: 'center',
  },
  webRoot: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: palette.black,
  },
  sidebar: {
    backgroundColor: CHROME_BG_STRONG,
    borderRightWidth: 1,
    borderRightColor: palette.line,
    paddingHorizontal: spacing.sm,
    paddingBottom: spacing.xl,
    overflow: 'hidden',
  },
  sidebarExpanded: { width: SIDEBAR_W },
  sidebarCollapsed: { width: SIDEBAR_W_COLLAPSED },
  webContent: {
    flex: 1,
    overflow: 'hidden' as const,
  },

  // ── Móvil: contenido + barra inferior ──
  mobileRoot: { flex: 1, backgroundColor: palette.black },
  mobileContent: { flex: 1, overflow: 'hidden' as const },

  // ── Chrome del mentor restringido ──
  mentorBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
    backgroundColor: CHROME_BG,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: palette.line,
    overflow: 'hidden',
  },
  sidebarSwitch: { paddingHorizontal: spacing.xs, marginBottom: spacing.md },
  bottomNav: {
    flexDirection: 'row',
    backgroundColor: CHROME_BG,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: palette.line,
    paddingTop: spacing.xs,
    overflow: 'hidden',
  },
  bottomTab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    minHeight: 48,
    paddingVertical: 4,
  },
  bottomTabLabel: { fontFamily: Fonts.sans, fontSize: 12, color: palette.ash },
  bottomTabLabelActive: { color: palette.goldText },

  sidebarLogo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xs,
    marginBottom: spacing.xs,
  },
  sidebarTitle: {
    ...typography.section,
    color: palette.ivory,
    fontSize: 12,
  },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.sm,
    borderRadius: radii.sm,
    marginVertical: 1,
  },
  navItemActive: {
    backgroundColor: palette.goldLight,
  },
  navLabel: {
    fontFamily: Fonts.sans,
    fontSize: 16,
    color: palette.ash,
  },
  navLabelActive: {
    color: palette.goldText,
  },
});
