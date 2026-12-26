# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**Polaris Growth Institute** — a React Native / Expo app (iOS, Android, Web PWA) for personal high-performance coaching. Users follow a 90-day "Protocolo Soberano", interact with an AI mentor named Norman, and track biometrics + wellness.

## Commands

```bash
# Development
npm run start           # Expo dev server (choose platform interactively)
npm run web             # Web only (localhost:8081)
npm run ios             # iOS simulator
npm run android         # Android emulator

# Quality
npm run lint            # ESLint via expo lint
npx tsc --noEmit        # TypeScript check (no build output)

# Quality gates
npm run typecheck       # tsc --noEmit — debe salir 0

# Tests — suite real en __tests__/unit/ (1.777 tests, 173 suites):
#   utils · mentorship · themeColors (paridad dark/light + cv) · moderation (filtro UGC)
#   mentor (fallback + honestidad/crisis) · sse · memory · mentorExecution · biometric
#   confrontationLogic · wearablesNative · observability (logSilentError) · subscription (resolveEntitlement)
npm test                              # Jest — all tests
npm run test:watch                    # Watch mode
npm run test:coverage                 # Coverage report
npx jest __tests__/unit/mentor.test.ts   # Single test file
# CI (.github/workflows/ci.yml): lint + typecheck + test + export web en cada push/PR

# Web build & deploy
npx expo export --platform web        # Outputs to dist/
# Deployed to Vercel automatically on push to main
# vercel.json: buildCommand = "npx expo export --platform web"

# Native builds (EAS)
# eas init ya se corrió (2026-08-11, commit f55aa45) — projectId real vinculado
# a la cuenta polaris-growth-institute. Build nativo desbloqueado.
eas build --profile preview --platform ios
eas build --profile production --platform all

# Supabase edge functions
supabase functions deploy calculate-intelligence
supabase functions deploy generate-embeddings
supabase functions deploy smart-notifications
supabase functions deploy sync-wearables
supabase functions deploy delete-account        # GDPR account deletion
supabase functions deploy create-user           # admin crea usuario real (service-role, gate is_admin)
supabase functions deploy ml-dashboard
supabase functions deploy notify-7-llaves --no-verify-jwt   # Las 7 Llaves → correo (Resend) por cada respuesta nueva
supabase functions deploy clickup-onboarding --no-verify-jwt # Alta automática de cliente al firmar en ClickUp (deployed)
```

## Environment Variables (`.env.local`)

```
EXPO_PUBLIC_SUPABASE_URL=
EXPO_PUBLIC_SUPABASE_ANON_KEY=
EXPO_PUBLIC_AI_PROXY_URL=          # ⚠ REQUERIDA — sin ella NO hay IA (ver abajo)
EXPO_PUBLIC_REVENUECAT_KEY=        # Subscriptions
```

All are `EXPO_PUBLIC_*` (inlined at build time, client-side only). Defined in `app/config/env.ts`.

> **Ya NO existen `EXPO_PUBLIC_{NVIDIA,GROQ,OPENAI}_API_KEY`.** Eran claves de
> pago inlineadas en el bundle: cualquiera abría devtools en la PWA y facturaba
> contra la cuenta del dueño. Se eliminaron de `app/config/env.ts` y de los
> cuatro proveedores; el patrón es ahora el de `lib/anthropic.ts` — sin
> `aiProxyUrl` el eslabón simplemente no existe, no hay camino client-side.
>
> **Consecuencia de release:** sin `EXPO_PUBLIC_AI_PROXY_URL` en Vercel/EAS la
> app entra en **simulación pre-programada**, no en IA real. Antes las claves
> client-side tapaban ese agujero. El handoff pasa de "recomendado" a
> **bloqueante**: secrets `ANTHROPIC_API_KEY`/`NVIDIA_API_KEY`/`GROQ_API_KEY`/
> `OPENAI_API_KEY` en Supabase + la env var en Vercel, y **rotar las tres claves
> viejas** — siguen vivas en los bundles ya desplegados.

> **Install note:** always use `npm install --legacy-peer-deps` (required by peer dep conflicts in react-native-purchases + expo 54).

## Architecture

### Routing — Expo Router (file-based)

```
app/
  _layout.tsx          # Root: fonts, auth guard, ThemeProvider, ErrorBoundary, BarraSuperior
  (auth)/              # Login / register / welcome — redirected to when unauthenticated
  (onboarding)/        # Profile wizard + CONSENT GATE (términos/privacidad/salud) — redirected to when !onboardingCompleted
  (tabs)/              # Barra (2026-11-04): HOY (comando) · NORMAN (mentor) · PROGRESO · YO (yo: perfil + cuenta); norte y programas son rutas ocultas (href:null)
  bienestar/           # Wellness hub (see "Wellness integral system" below):
                       #   prácticas:           binaurales, meditacion, respiracion, sueno, diario, biblioteca
                       #   sistema integral:    habitos, ayuno, nutricion, cuerpo, suplementacion, biometrics
                       #   liberación emocional: grito, tapping, consciencia · comunidad (feed)
  mentoria/            # Weekly mentorship journey + voice session recording → AI notes/plan
  comunidad/           # Internal DM: mensajes (inbox), chat/[id] (1-a-1)
  legal/               # privacidad, terminos, salud (health disclaimer)
  perfil/              # wearables (WHOOP / Oura connect)
  oauth/               # whoop/callback, oura/callback
  admin/               # Admin panel: usuarios, membresías, cursos, codigos, inteligencia, contenido, auditoria, comunidad
  lesson/[id].tsx      # Individual lesson player
  module/[id].tsx      # Module overview
  checkin.tsx          # Daily check-in modal
  paywall.tsx          # Subscription upsell modal · pricing.tsx — plans
```

**Auth guards (3 capas):** `app/index.tsx` redirige al entrar (no auth → `/(auth)`, sin onboarding → `/(onboarding)`); `app/(tabs)/_layout.tsx:143` repite el check para el grupo de tabs; y `MainStack` en `app/_layout.tsx` envuelve TODAS las rutas privadas en `<Stack.Protected guard={…}>` — un deep link sin sesión nunca renderiza contenido privado (verificado E2E en prod). Públicas: `index`, `(auth)`, `(onboarding)`, `legal/*`, `pricing`, `oauth/*/callback`.

Desktop (web ≥1024px): `BarraSuperior` (HOY · NORMAN · PROGRESO · YO + buscador, tecla `/`) va encima del stack; la barra inferior se oculta. Controlled by `useBreakpoint()`. Ya no existe `DesktopSidebar`.

**Rediseño del cliente (2026-12-22): una idea y una cosa viva por pantalla.**
- Pantalla nueva = `components/pantalla.tsx` (`Pantalla` con `viva`, `BotonOro`, `Pliegue`). Las figuras viven en `components/viva.tsx`; la estrella crece con los días (`lib/estrellaLogic.ts`).
- **Buscador** (`components/Buscador.tsx`, `lib/buscadorLogic.ts`, `app/buscar.tsx`): se escribe la necesidad («no puedo dormir»). Una frase de crisis muestra ayuda humana, nunca resultados.
- **Entradas animadas: usar `components/Aparece.tsx`, no `entering` directo.** En web, `entering` de reanimated oculta el contenido hasta que arranca la animación, y si la pantalla se redibuja justo entonces se queda en negro.
- **El día es el local**: `localDateKey`/`dayKeyOf` de `lib/utils.ts`. Nunca `toISOString().slice(0, 10)`: en Colombia, después de las 7 p. m. da el día siguiente.
- Cuenta y preferencias viven en `app/perfil/ajustes.tsx`.

**Todo con reloj, todo se guarda (2026-12-22).** Una práctica solo habla con `store/wellnessStore` (`startSession`/`stopSession({ seconds, completed })`); **el único que guarda es `components/RegistroPracticas.tsx`**, en la raíz, también si la persona paró a la mitad (`metadata.completed: false`) o si la app se cerró (copia local cada 10 s). Ninguna pantalla llama a `saveWellnessSession`. Práctica nueva sin reproductor → `usePracticaMedida`. El tiempo por área (`components/MiTiempo.tsx`, `lib/tiempoLogic.ts`) sale de las prácticas + `user_events.screen_leave`; no hay tabla nueva. supabase-js **no lanza**: leer siempre `{ error }`.

**Guardar de verdad (2026-12-22).** La migración `20261222010000_app_db_contract.sql` (aplicada) alineó la base con lo que la app escribe. **Un `onAuthStateChange` nunca es `async` ni espera a la base**: con la sesión vencida bloqueaba a supabase-js y la app abría sin leer ni guardar nada. Reglas: toda escritura lee `{ error }` o termina en `.throwOnError()`; una lectura fallida **nunca** es «vacío» (`loadUserData` lanza, y al abrir no se pisa lo local); lo pendiente en `lib/offlineQueue.ts` se sigue viendo (`conPendientes`) y sube solo: al volver a la app, al volver la red y cada minuto. `profiles.expo_push_token` falta **a propósito**: crearla haría que el cron empiece a notificar a clientes.

**Contenido y mentorías (2026-12-23, antes «Fábrica»; la ruta sigue siendo `/admin/fabrica`).** Ciclo: mentoría → temas → pieza → grabar → editar → publicar. La portada dice los 3 temas de la semana, el mes o el año (`temasHablados` en `lib/memoryLogic.ts`: cuenta personas, mínimo 2, y siempre completa tres con el periodo mayor o un tema base; el duelo nunca es relleno). «Ver todo lo que se habló» (`?u=todo`, `conteoHablado`) da las cifras de los 12 temas: una persona en un día es una mentoría, y solo salen conteos. Una mentoría cuenta desde que `plaud-sync` la procesa, sin esperar a que aprueben la ficha. Piezas en `content_pieces` (`lib/admin/contenidoLogic.ts` pura, `lib/admin/contenido.ts` IO, `components/admin/contenido.tsx` pantallas). A la IA van resúmenes sin nombres y solo si son de 3 personas o más. **Puente con Claude Code:** skill `.claude/skills/contenido` + RPC `contenido_para_claude` / `contenido_de_claude` con una clave propia (`content_link`): lee solo lo aprobado, deja enlaces, nunca aprueba ni publica. Migración `20261223000000_content_pieces.sql`.

**Preparar con lo que ya sabemos (2026-12-24):** mentoría, lunes y anuncio abren con una propuesta (`lib/admin/prepararLogic.ts` pura, `components/admin/preparar.tsx`). *Mentoría:* se elige a la persona y `/admin/cliente/[id]?v=prep` trae 60 min armados con sus acuerdos, temas y semana (`armarSesion`, sin IA). *Lunes:* propone el tema más repetido que no se dio en el mes; Claude escribe cinco partes. **Al lunes nunca le llegan resúmenes, solo conteos de temas que comparten 3 o más**: con resúmenes calcaba a una persona de la sala aunque se le prohibiera. Se guarda en `content_pieces` con `tema = 'Lunes. …'`, que `fetchPiezas` excluye. *Anuncio:* perfil según el tema + llamadas de venta sin nombres (desde 3); es una pieza más, con `tema = 'Anuncio. …'`.

**Rango closer (2026-12-24, `sales_closers`):** usa la app como cualquier mentee y, en el admin, solo `NAV_CLOSER` (`/admin/tablero` y `/admin/conectar`); cualquier otra ruta de `/admin` lo devuelve a Ventas y ni se dibuja. Lo impone la base: ve y anota solo llamadas con su `closer_id`, no ve lo invertido en campañas, no confirma cobros ni firma contratos, y nunca lee grabaciones. Se dan y quitan accesos en `/admin/closers`; `activo=false` corta también sus reuniones. `solo_closer` = la cuenta nació para vender y no cuenta como cliente. **«Qué decir»** (`sales_guides`, `lib/admin/guiaVentasLogic.ts`): la IA la escribe con las llamadas anteriores sin nombres (mínimo 3 personas), el panel completo la corrige y aprueba, y el closer solo ve lo aprobado. **Sus reuniones:** `meetScript` manda solo citas de una persona con «venta» o «Polaris» en el título; `plaud-sync` las guarda como `kind='sale'`, nunca las une a un cliente, y las resume sin nombres para la Fábrica y la guía. Migración `20261224040000_closers.sql`.

**Niveles y permisos (2026-12-24):** el *nivel* es lo que la persona compró; el *permiso*, lo que abre del panel. Cuentas puras en `lib/admin/nivelesLogic.ts`, IO en `lib/admin/niveles.ts`, pantallas `/admin/niveles` (`?v=ciclo`), `/admin/permisos` y `/admin/cliente/[id]?v=nivel|permiso`; solo panel completo. Los niveles son los programas activos de `sales_programs` (nombres y precios viven en la base, nunca en el código) y se anotan en `user_memberships` con `activated_by='nivel'` y el nombre en `notes`. `admin_set_user_role` con `premium`/`inicial` reinicia las membresías: para cambiar un permiso usar `cambiarPermiso`, que devuelve el nivel. Closer se suma al permiso, no lo reemplaza (`sales_closers.activo`).

**Puertas y Avalon (2026-12-24):** cada espacio (Norman, Mentoría, Programa, Bienestar, Comunidad, Avalon) es una fila de `access_doors`. Orden de `puede_abrir`: administrador, excepción de la persona (`access_door_people`), abierta para todos, nivel vigente. Todas nacen abiertas salvo Avalon, así nadie pierde lo que usa. Se manejan en `/admin/puertas` y en la ficha (`?v=puertas`); solo panel completo. Las salas de comunidad se cierran con `community_spaces.puerta` (RLS); las rutas de cada espacio están en `lib/puertasLogic.ts` (`GuardaPuertas`). Cada cambio lo anota un disparador en `admin_audit_log` (`acceso_*`): no anotarlo también desde el cliente. Las respuestas del filtro nunca van al historial. **Avalon** (`/avalon`): tres preguntas para pedir entrada, 21 días de tres victorias y grupo que solo muestra a quien eligió compartir (nace apagado). Sus salas no aceptan fotos hasta tener un bucket privado. Aplicar `20261225000000_puertas_avalon.sql` y desplegar `delete-account` **antes** de publicar el código. Pruebas de la migración: `scripts/probar-puertas.mjs` (esquema reconstruido, no el de producción).

**Semana y detalle del cliente (2026-12-24):** `/admin/semana` y `/admin/usuarios/[id]` usan la gramática de `paso.tsx`. La clase del lunes recibe SOLO conteos de temas que comparten tres personas o más (`temasDeLaClase`): nunca un resumen, un nombre ni un tema de menos personas. El detalle del cliente son cinco pliegues (`?tab=prep|sessions|client|account`); nivel, permiso y contraseña viven en `/admin/cliente/[id]`.

**Fábrica (2026-12-22):** textos en `data/fabrica.ts` (perfiles, 4 temas del lunes), `fabricaLunes.ts` (los otros 8), `fabricaMentorias.ts` (10 semanas, guiones de 60 min, momentos difíciles, preguntas) y `fabricaAnuncios.ts`. `lib/admin/fabricaLogic.ts` los convierte en `HOJAS` iguales; la pantalla y Buscar salen de ahí. Toda hoja de mentoría lleva el pliegue «Si hay riesgo o violencia». Hoy nunca propone el lunes de duelo: exige avisar antes y otra persona del equipo.

**Cómo piensas — metacognición (2026-12-22):** `app/bienestar/pensar.tsx` = una pregunta al día + apuesta de energía para mañana, comparada con el check-in. Vive en `journal_entries` con `entry_type:'freeform'` (sin tabla nueva). El día de la pregunta es `diaDePregunta` (antes de las 4 a. m. sigue siendo la noche anterior). Se guarda **primero en la cola y luego en la base**: no volver al upsert directo, una copia vieja pisaba la apuesta. Lo que alguien escribe de sí nunca va en la URL (`llevarANorman`). Norman tiene el modo `metacognition`.

**Avisos:** son locales, del teléfono (`services/notifications.ts`): check-in 7:00, hábitos y una pregunta por noche (14 días, renovados al abrir la app con `renovarAviso`). Cada uno se cancela por lo suyo; nunca cancelar todo. El push remoto sigue apagado a propósito.

**Tablero de ventas (2026-12-24, `/admin/tablero?v=resumen|llamadas|llamada|cobros|contratos`, cuelga de Negocio; solo panel completo):** cuentas puras en `lib/admin/ventasLogic.ts` (en centavos), IO en `lib/admin/ventas.ts`, vistas en `components/admin/tableroVentas.tsx`. **`null` es «sin dato» y nunca se muestra como cero** (`sumar`). Una llamada se guarda con su cuota en una sola RPC (`cerrar_llamada`; repetir con el mismo id corrige, no duplica) y se deshace con `deshacer_llamada`. Un saldo sin cuota anotada sale igual en Cobros, para que cuadre con Resumen. `armar_cuotas` reparte el saldo en cuotas mensuales (la última lleva los centavos). **Contratos:** `lib/admin/contratoLogic.ts` llena la plantilla y el navegador la guarda como PDF; el texto legal y los programas viven en la base (`sales_contract_template`, `sales_programs`), **nunca en el código, que es público**. Un contrato guardado no cambia de texto y bloquea corregir la venta. **Conexiones:** `sales_calls.user_id` une la venta con la cuenta del cliente (`unirCuenta`, desde un contrato firmado; no envía correos); su ficha muestra «Su compra» y Hoy avisa la cuota vencida más vieja, solo con panel completo. **Llamadas:** un seguimiento o una reserva sigue abierto (`abierta`): cualquiera del panel completo lo vuelve a anotar sobre la misma llamada y deshacer lo devuelve a como estaba. Las tasas con llamadas sin anotar salen como rango (`tasas`), y en un periodo la inversión es «sin dato». No se conecta con Go High Level. Migraciones `20261224000000_sales_board.sql` , `20261224020000_sales_followups.sql` y `20261224030000_sales_attempts.sql` (intentos de cobro).

### Global State — `useLifeFlow` hook

The **single source of truth** is a React Context in `hooks/use-lifeflow.tsx`. It holds:
- `state: LifeFlowState` — profile, northStar, checkIns, mentorMessages, completedLessons, subscriptionTier
- Supabase auth + real-time sync
- Local persistence via `storage/local.ts` (SecureStore on native, localStorage on web) under namespace `lifeflow:v2`

Access anywhere: `const { state, updateProfile, addCheckIn, ... } = useLifeFlow()`.

Wellness-player state (mini-player across tabs) lives separately in `store/wellnessStore.ts` (Zustand).

Other domain state lives in dedicated hooks: `hooks/use-mentorship.tsx` (mentorship sessions + AI action plan), `hooks/use-app-theme.tsx` (light/dark toggle + persistence), `hooks/useSubscription.ts`, `hooks/useUserIntelligence.ts`. `state.profile.consents` records accepted términos/privacidad/salud (onboarding consent gate).

### AI Mentor — `lib/mentor.ts`

**Solo Anthropic (2026-11-04, decisión del dueño):** Norman, el copiloto del equipo y el internista usan únicamente Claude vía ai-proxy; si falla, simulación local honesta. NVIDIA/Groq/OpenAI se retiraron de las cadenas (en prod no tenían clave o tenían una equivocada y solo sumaban espera). Los módulos `lib/nvidia.ts`/`groq.ts`/`openai.ts` siguen en el repo (createStreamGuard vive en nvidia.ts). Whisper (transcripción) sigue usando `OPENAI_API_KEY`, que hoy contiene una clave de Groq → la transcripción falla hasta corregir ese secret.

Histórico — Streaming chat with a **4-level fallback chain**:
1. **Claude Sonnet 4.6** (`claude-sonnet-4-6`) — PRIMARY. Solo vía ai-proxy (la clave
   `ANTHROPIC_API_KEY` es secret del servidor; NO existe camino client-side — deliberado).
   Sin `EXPO_PUBLIC_AI_PROXY_URL`, este eslabón se salta.
2. **NVIDIA NIM** (`deepseek-ai/deepseek-v4-pro`)
3. **Groq** (`llama-3.3-70b-versatile`)
4. **OpenAI** (`gpt-4o-mini`) — final fallback

**Los CUATRO eslabones pasan por ai-proxy.** Ya no hay camino client-side para
ninguno: sin `aiProxyUrl` la cadena entera se salta y `streamMentorResponse`
cae a la simulación local. Es deliberado — una clave de pago en el bundle es
dinero de otro.

**ai-proxy (server-side keys):** `supabase/functions/ai-proxy` (deployed) proxies chat (SSE passthrough) + Whisper with JWT auth and server-held provider keys. The client opts in via `EXPO_PUBLIC_AI_PROXY_URL`; without it, the direct client-key path runs unchanged (transitional). Activation requires the `NVIDIA_API_KEY`/`GROQ_API_KEY`/`OPENAI_API_KEY` secrets in the Supabase dashboard + the env var in Vercel, then rotate the old client keys.

`MentorContext` passed to each call includes the user's northStar, recent check-ins, completed lessons, biometric data, and ML scores (engagement, churn risk, next action) from Supabase's `user_intelligence` table.

Each provider has its own module — `lib/nvidia.ts`, `lib/groq.ts`, `lib/openai.ts` — orchestrated by the fallback chain in `lib/mentor.ts`. Mentor memory (embedding retrieval) is read via `hooks/useMentorMemory.ts`.

**Explicit modes:** `MentorContext.mode?: MentorMode` (`'diagnosis' | 'decision' | 'accountability' | 'reflection'`) lets the operator choose how Norman accompanies. `modePromptBlock(mode)` (pure, tested) injects a focus block into `buildSystemPrompt` (default = adaptive). Mode never overrides the SEGURIDAD/crisis routing. UI: chip selector above the input in `app/(tabs)/mentor.tsx`.

**Voice transcription — `lib/transcription.ts`:** records a mentorship session (audio) and POSTs it to OpenAI Whisper (`whisper-1`); the transcript is then fed back through `streamMentorResponse` so Norman drafts structured session notes + a 3–5 item action plan, persisted to `mentorship_sessions` (see Mentorship below). Va por `ai-proxy` (Whisper server-side); sin `EXPO_PUBLIC_AI_PROXY_URL` la transcripción no está disponible y `use-mentorship` abre el editor de notas manuales — la sesión nunca se pierde.

> **AI disclosure & safety:** Norman discloses it is AI and routes crisis/self-harm topics to professional help — keep these guardrails when editing the mentor prompt.

### Memory OS — `lib/memory.ts`, `lib/memoryLogic.ts`, `lib/memorySummarizer.ts`

Per-user memory that lets Norman remember across sessions + gives admins a coaching dossier. **Reuses** existing infra (`mentor_memories` + pgvector + `search_mentor_memories`, `mentor_conversations`, `mentor_threads`) and adds **4 new tables** (migration `20260615000000_memory_system.sql`): `user_memory_profile` (living synthesized profile — owner+admin RLS), `memory_summaries` (unified chat/mentorship/plaud summaries — owner+admin), `admin_briefings` + `admin_notes` (**admin-only** RLS).

- **Pure logic** (`lib/memoryLogic.ts`, unit-tested): `mergeMemoryProfile` (synthesizes, doesn't bloat — dedup + per-field caps + open→completed commitments), `parseSummaryBlocks`/`extractSection`/`splitList` (tolerant parsing of Norman's `===LABEL===` blocks), `assembleMentorMemory`, `clientSafeProfile`.
- **IO** (`lib/memory.ts`): all reads degrade to empty if tables absent. `buildMentorMemoryContext()` feeds the "MEMORIA DEL CLIENTE" block in `buildSystemPrompt` (`lib/mentor.ts`) — Norman confronts only from stored `commitments_open`.
- **IA generation** (`lib/memorySummarizer.ts`, client-side via `streamMentorResponse`): `summarizeConversation`, `updateProfileFromSummary`, `generateAdminBriefing`. Triggered on chat blur (`app/(tabs)/mentor.tsx`, throttled ≥4 new turns) and on `confirmDraft` (`hooks/use-mentorship.tsx`).
- **UI:** admin section in `app/admin/usuarios/[id].tsx` + cross-client dashboard `app/admin/memoria.tsx`; client view `app/perfil/cliente.tsx`; transcript import `components/PlaudImport.tsx`; cards in `components/memory.tsx`.
- **Privacy:** admin briefings/notes never enter Norman's context or the client view (RLS + `clientSafeProfile`).

### Mentor Execution OS — `lib/mentorExecution.ts`, `lib/mentorExecutionLogic.ts`

Operational coaching layer: turns client tasks into evaluable objects + gives mentors scoring, review, intervention queue and pre-session prep. **Reuses** existing task sources (mentorship action plans, `mentorship_tasks`, Memory OS `commitments_open`) by **normalizing** them into a unified `mentor_tasks` object — does not duplicate. Migration `20260616000000_mentor_execution.sql` adds 4 tables: `mentor_tasks` (owner+admin RLS), `mentor_task_reviews` / `mentor_client_scores` / `mentor_intervention_queue` (**admin-only** RLS).

- **Pure logic** (`lib/mentorExecutionLogic.ts`, 29 unit tests): `deriveStatus` (overdue is time-derived, not stored), 6 explainable scores (`scoreAdherence`/`scoreExecutionQuality`/`scoreFollowThrough`/`scoreFriction`/`scoreMentorAttention`/`momentumState` → `computeClientScores` with `drivers`), `buildInterventions`, `assembleMentorPrep`, `tierDepth`, `clientSafeTasks`/`clientProgress`. Friction/attention: **higher = worse/more urgent**.
- **IO + automation** (`lib/mentorExecution.ts`): `normalizeSources` (mentorship_tasks + Norman commitments → `mentor_tasks`, insert-if-missing), `createTasksFromActionPlan` (on `confirmDraft`), `suggestTasksFromCommitments` (chat blur → `ai_suggested`), `computeAndPersistScores` (+ regenerates intervention queue), `generateMentorPrep`, `fetchUserExecution` (admin bundle), `fetchExecutionDashboard` (live cross-client). AI **proposes** tasks; **mentor approves** (`mentor_task_reviews` is authoritative, admin-only).
- **UI:** review rubric + score/intervention/prep cards in `components/mentor-execution.tsx`; "EJECUCIÓN" section in `app/admin/usuarios/[id].tsx`; cross-client dashboard `app/admin/mentores/ejecucion.tsx`; client-safe tasks in `app/perfil/cliente.tsx` (gated by `isSubscribed`/`tierDepth`).
- **Tier differential:** free → light; premium → full; premium_plus/polaris/growthplayers → deep. Client never sees raw scores/reviews.

### Admin "una cosa por pantalla" (2026-12-22) — reemplaza el Focus Desk de abajo

Menú único para todos los roles: **Hoy · Clientes · Contenido y mentorías · Negocio (solo panel completo) · Buscar**. Todo lo demás se alcanza desde Buscar (`buscarDestinos`, filtrado por rol).

- **Gramática compartida** `components/admin/paso.tsx` (`Paso`, `Renglon`, `Pliegue`, `Partes`…): un título, una acción dorada, el resto plegado. Pantalla nueva de admin = estas piezas.
- **Lógica pura** `lib/admin/flujoLogic.ts` (testeada): decisiones de Hoy, ficha fija de 8 partes por mentoría (`armarFicha`), acuerdos, buscador.
- **Cliente** `app/admin/cliente/[id].tsx?v=prep|mentorias|ficha|acuerdos|como|quien|cuenta`. El dossier completo sigue en `usuarios/[id].tsx`.
- **Aprobar la ficha** = pasar `action_plan` de `source:'auto'` a `'manual'`; sin cambio de esquema.
- **Fábrica** `data/fabrica.ts`: 4 perfiles de cliente y guiones (mentoría, clase del lunes, anuncio). Son borradores: nada se publica sin revisión.
- `daily_checkins` sigue sin RLS para mentores a propósito (dato de salud).
- Ya no existen `lib/admin/deskLogic.ts`, `components/mentor-board.tsx` ni los 3 lentes.

### Focus Desk & rango de mentor (histórico; el rango `is_mentor` y su RLS siguen vigentes) — `app/admin/index.tsx`, `app/admin/mentor/[id].tsx`, `hooks/use-admin-role.tsx`

Home nuevo del admin (reemplaza Mission Control): asignar mentor por cliente + un espacio simple para que el mentor trabaje sin la complejidad del panel completo.

- **Rango restringido `is_mentor`** (migración `20260822000000_mentor_role.sql`): un usuario puede ser `is_mentor` sin ser `is_admin` — acceso solo a sus propios clientes, impuesto por **RLS real** vía `public.is_mentor_of(target_user)` (chequea `mentor_assignments`), no cosmético en la UI. Extiende 8 policies existentes (`mentor_tasks`, `mentor_client_scores`, `mentorship_sessions`, `admin_briefings`, `memory_summaries`, `user_memory_profile`, etc.) + 2 policies SELECT-only nuevas (`mentor_assignments`, `user_profiles`). `admin_set_user_role` acepta `'mentor'` como 5to rol (junto a superadmin/admin/premium/inicial), gate = `caller_admin`. Selector de rol en `app/admin/usuarios/[id].tsx`; badge en `usuarios/index.tsx`.
- **`hooks/use-admin-role.tsx`** — `AdminRoleProvider`/`useAdminRole()`: una sola query `is_admin, is_mentor` en `app/admin/_layout.tsx`, consumida por las pantallas hijas sin repetirla. Un mentor logueado ve un chrome liviano (`MentorChrome`, sin el sidebar de 16 secciones) y queda confinado a `/admin` + `/admin/mentor/*` — redirect automático si intenta otra ruta.
- **Focus Desk** (`app/admin/index.tsx`): para admin, 3 lentes (Mi cartera / Asignación / Equipo); para mentor, una sola vista "Mis clientes" con sus propios números (`desk.mine`) — sin las queries org-wide (`fetchUsers`/`fetchMentorsList` se saltan para un mentor). Lógica pura en `lib/admin/deskLogic.ts` (`buildDesk`, testeada) — excluye a los mentores dedicados del universo de "clientes" que ve un admin.
- **Espacio del Mentor** (`app/admin/mentor/[id].tsx`) — modo simple: notas de sesión en un textarea grande con autosave debounced (`adminUpsertSessionNote`), el plan de acción, copiloto IA (`streamClientDesk`), y `ProfileSynopsisCard` + `ConversationTimeline` (reusados de `components/memory.tsx`, vía `fetchUserMemory`) para ver el perfil sintetizado y el resumen de sesiones anteriores sin salir de la pantalla. El link "DOSSIER →" (panel completo) solo se muestra a `role==='admin'`.
- **Copiloto + briefing, resilientes**: `lib/adminCopilot.ts` tiene ahora el mismo fallback tipeado que Norman (`streamDevFallback`/`COPILOT_FALLBACK`) en vez de un string de error crudo cuando los 4 proveedores de IA fallan. `generateAdminBriefing` (`lib/memorySummarizer.ts`) ya no retorna `null` en silencio si la salida del modelo no trae los bloques `===LABEL===` esperados — degrada a usar el texto crudo como resumen; el botón "GENERAR" siempre deja rastro (tarjeta con contenido o mensaje de error visible, no un giro infinito).

### Biometric Intelligence Layer — `lib/biometric.ts`, `lib/biometricLogic.ts`, `lib/biometricSimulator.ts`

Turns raw wearable signal into an **interpretable read of the body** — coaching intelligence, NOT clinical diagnosis. **Reuses** the existing `wearable_daily`/`wearable_timeseries`/`wearable_connections` + `journal_entries` (no duplication); migration `20260617000000_biometric_intelligence.sql` extends them (adds `respiratory_rate`/`signal_confidence`, provider `'synthetic'`, richer sync status, reflection columns, `memory_summaries` source_type `'wellness'`) and adds **one** new table `biometric_insights` (owner+admin RLS).

- **Pure logic** (`lib/biometricLogic.ts`, 31 unit tests): `sleepState`/`recoveryState`/`coherenceState` (HRV+RHR vs baseline)/`fatigueRisk`/`trendState` (7d window)/`interventionLevel` → `computeInsight` (with explicit `drivers` + `coach_safe_summary` + `client_safe_summary`), `reflectionMismatch` (subjective energy vs objective recovery), `computeBaseline`. Coherence/fatigue/intervention: **higher disturbance = more urgent**.
- **Deterministic simulator** (`lib/biometricSimulator.ts`): seeded PRNG (mulberry32, **no `Math.random`/`Date`**) → 7 narrative scenarios (`good_week`/`burnout_week`/`recovery_week`/`unstable_sleep`/`post_travel`/`high_strain`/`low_recovery`). Same seed → same series (testable). For demo/sales/QA without a physical wearable.
- **IO** (`lib/biometric.ts`, degrades to empty): `fetchDailySeries`/`fetchInsights`, `computeAndPersistInsight` (`interpretSeries` = last day + rolling baseline), `saveReflection`→`ingestReflectionToMemory` (wellness reflection → `memory_summaries` source_type `'wellness'`, read by Norman), `seedSyntheticData`/`clearSyntheticData`, `fetchBiometricSnapshot` (per-user), `fetchBiometricDashboard` (cross-client, sorted by intervention severity, names from `user_progress`).
- **UI:** cards in `components/biometric.tsx` (`BiometricInsightCard` variant admin/client, `BiometricSparkline`, `ConnectionStatusCard`, `SeedSyntheticControls` admin demo, `ReflectionComposer`); "K. BIOMÉTRICOS" section in `app/admin/usuarios/[id].tsx`; cross-client dashboard `app/admin/biometria.tsx`; "Tu cuerpo hoy" + reflection capture in `app/perfil/cliente.tsx`.
- **Audience differential:** mentor sees technical states + drivers + `coach_safe_summary`; client sees only the supportive `client_safe_summary` (no jargon/alarm). `biometric_insights` owner+admin by RLS; client UI never renders `coach_safe_summary`. Insight generation from **real** wearable data runs client-side on-read today (cron in `sync-wearables` = handoff, like execution scoring).

### Design System — `constants/theme.ts`

**Brand font:** GrandisExtended (Manual de Marca Polaris — Orgánico Studio 2024)
- Native: loaded via `useFonts` from `expo-font` using local TTF files in `assets/fonts/`
- Web: `@font-face` declarations in `app/+html.tsx`
- Font token names: `Fonts.display` (Bold), `Fonts.displayMedium`, `Fonts.displayRegular`, `Fonts.displayLight`, `Fonts.displayBlack`

**Color tokens:** use `palette.*` for raw colors, `Colors.dark.*` for semantic tokens. Never use raw hex in components — always reference tokens.

**Theming (light/dark) — `constants/themeColors.ts`:** neutral/text/border tokens are theme-aware via the `cv(varName, nativeHex)` helper.
- On **web**, `cv()` returns `var(--c-*)`; `themeColors.ts` injects a `<style>` (`injectThemeVars()`) holding the dark + light values of ~17 `--c-*` variables, and the active theme is selected by the `data-theme` attribute on `<html>`. Every screen re-themes instantly — no per-screen refactor.
- On **native**, `cv()` returns the real dark hex (static StyleSheet). The light/dark toggle is a **web/desktop feature**; native stays dark. Toggle + persistence live in `hooks/use-app-theme.tsx`.

**Color rules (critical — prevents the "black background in light mode" bug):**
- `palette.gold` + its opacity variants are **CONSTANT** (brand accent). Use for **fills** (`backgroundColor` / `borderColor`).
- `palette.goldText` (`--c-gold-text`: dark `#FFC804` / light `#8A6500` deep amber) is **theme-aware** — use for gold **text/icons** (`color:`), NOT fills.
- `palette.ink` = **CONSTANT `#0A0A0A`**, only for text/icons sitting **on gold or light surfaces** (e.g. button labels on gold). Never use it as a background — use `palette.black` / `Colors.dark.background`, which adapt to the theme.

**Button system** (5 unified variants — enforced across all screens):
- `btn-primary`: gold fill, 52px height, r:10px, GrandisExtended Bold, uppercase
- `btn-secondary`: gold outline, 44px, r:10px
- `btn-ghost`: small header button, 36px, r:8px
- `btn-chip`: pill selector (999px), 36px, active=gold fill / inactive=tinted
- `btn-icon`: circular 44×44px, primary=gold / secondary=surface

**Layout:** 8pt spacing grid (`spacing.xs=4 … spacing.xxxl=48`). Border radius: `radii.sm=8, radii.md=12, radii.lg=16`. Touch targets minimum 44×44pt everywhere.

**Reusable UI:** `components/polaris.tsx` — exports `PolarisMark`, `AppHeader`, `PremiumCard`, `GoldAccentCard`, `PrimaryButton`, `EditorialPanel`, `MetricCard`, `SovereignScore`, etc.

**Logo:** `components/PolarisLogo.tsx` — uses official SVG from `assets/images/logo-responsive.svg` (8-pointed compass star). Use `<PolarisLogo size={32} color={palette.gold} />` everywhere instead of the old CSS-based `PolarisMark`.

### Intelligence Engine (Supabase)

ML pipeline runs server-side in Supabase Edge Functions:
- `calculate-intelligence` — engagement score, churn risk (0–1), behavioral DNA, cohort clustering
- `generate-embeddings` — pgvector embeddings for mentor memory retrieval
- `smart-notifications` — personalized push notification content
- `sync-wearables` — WHOOP + Oura Ring biometric sync

Results are read client-side via `hooks/useUserIntelligence.ts` (Supabase Realtime subscription to `user_intelligence` table).

### Data

Static content lives in `data/`:
- `modules.ts` — program modules and lessons (ACTIVE_MODULE drives the current 90-day program)
- `tasks.ts` — lesson completion tasks
- `wellness.ts` — binaural / meditation session catalog
- `mentorship.ts` — weekly mentorship journey + per-week date ranges
- `habits.ts` — morning / evening habit routines (points, guides, sequence order)
- `moderation.ts` — community content filters + zero-tolerance EULA copy
- `sleep.ts` — sleep practice catalog · `live-sessions.ts` — scheduled live sessions

### Analytics

`lib/analytics.ts` — singleton that batches behavioral events and flushes to `supabase.user_events`. Respects `ml_consent` flag. Zero-latency: all writes are fire-and-forget.

### Mentorship — `app/mentoria/`, `hooks/use-mentorship.tsx`

90-day journey split into weeks with real date ranges (`weekDateRange` in `data/mentorship.ts`). Each session supports an optional **voice recording → Whisper → Norman notes + action plan** (see `lib/transcription.ts`), persisted to the `mentorship_sessions` table (local cache via the offline queue as fallback). Admin sees per-user progress — notes, action plan, completed `mentorship_tasks` — in `app/admin/usuarios/[id].tsx`. Native recording depends on `expo-av` (pending install — handoff; web shows a "grabación disponible en la app móvil" notice).

### Community & Moderation — `app/comunidad/`, `app/bienestar/comunidad.tsx`

Feed with UGC moderation (App Store requirement 1.2): report posts (`community_reports`), block users (`user_blocks` → filters the feed), zero-tolerance EULA acceptance, basic content filter (`data/moderation.ts`). Admin moderation queue in `app/admin/comunidad`. Internal 1-a-1 **direct messages** via the `direct_messages` table (`comunidad/mensajes` inbox + `comunidad/chat/[id]`), respecting blocks — distinct from the Norman AI chat. Reactivation gated by the `COMMUNITY_ENABLED` flag.

El Círculo (`app/comunidad`: hub, eventos, espacios, conexiones, perfil) usa `components/pantalla.tsx` + `components/circulo-piezas.tsx`. Las lecturas de pantalla de `lib/circle.ts` (bloqueos y comentarios incluidos) LANZAN; `useCarga` distingue «no cargó» de «no hay». Confirmaciones con `showAlert`, nunca `Alert.alert` (en web no hace nada). Los enlaces que escribe un miembro solo se abren si son http(s).

### Wellness integral system — `app/bienestar/`

Beyond the audio practices: **habits** (morning/evening routines with check + points + guide, deep-linked from notifications), **fasting** timer with 24/48/72h presets + prep/break-fast guide (`ayuno`), **nutrition** plan upload to Storage (`nutricion`), **body** measurements (`cuerpo`), a structured **supplement** stack with dose/timing (`suplementacion`), and the **Hawkins consciousness scale** weekly calibration (`consciencia`). Emotional release: `grito`, `tapping` (EFT). Practice screens keep their `SafetyWarning` guards.

### Compliance & Robustness

- **Consent gate** in onboarding (términos/privacidad/salud) → `state.profile.consents`; legal screens in `app/legal/`.
- **GDPR account deletion** via the `delete-account` edge function — explicitly purges **all** PII tables (core loop, wellness, wearables, Memory OS, Mentor Execution OS, Biometric, mentorship, community/DM/blocks) as defense-in-depth on top of `ON DELETE CASCADE`. When adding a new user-scoped table, add its delete here too.
- **`components/ErrorBoundary.tsx`** — root render-crash fallback (brand screen + retry), independent of any context/theme.
- **Offline write queue** — `lib/offlineQueue.ts` enqueues non-critical writes and retries on reconnect.
- **ml_consent es opt-in explícito (RGPD)** — `profiles.ml_consent` DEFAULT `false` (migración `…_ml_consent_opt_in.sql`); el onboarding tiene un checkbox **opcional separado** que NO bloquea el gate. `analytics.track()` ya es no-op sin consentimiento/userId.

### Cierre de acabado — 10 sesiones (2026-07-29)

Estado del registro: **`docs/launch/RUNBOOK_DUENO_2026-07-29.md` manda.** Los docs
de junio (`00_EXECUTIVE_LAUNCH_VERDICT`, `OWNER_HANDOFF_PACKET`) están marcados
como supersedidos porque daban por abiertos problemas ya cerrados.

- **`sync-wearables` lanzaba `ReferenceError` en cada connect.** `connectOura` y
  `connectWhoop` usaban el shorthand `user_id,` con el parámetro llamado `userId`.
  Los wearables **nunca funcionaron** en producción; no era falta de credenciales.
  Arreglado + `getValidToken` pasa de ternario a switch (cualquier proveedor no-Oura
  iba al refresh de WHOOP) + los upserts planos pasan por `merge_wearable_daily`
  (mandaban varios días en un array y PostgREST rellenaba con NULL las claves que
  faltaban, **borrando** datos ya sincronizados).
- **Fallos silenciosos del loop central:** `norte.tsx` guardaba sin `catch`;
  `checkin`/`onboarding` tenían catch vacío; `progreso.tsx` rellenaba las
  sparklines con ceros (un usuario nuevo veía siete días de línea plana en cero).
  Todos con mensaje al usuario + `logSilentError`.
- **`EmptyState`/`ErrorState` estaban escritos y con CERO usos** en todo el repo.
  Ahora se usan en el golden path.
- **Honestidad:** el paywall renderizaba testimonios `verified:false` atribuidos
  por rol; el filtro vive ahora en la capa de datos (`VERIFIED_TESTIMONIALS`), no
  en la pantalla, con test que fija el invariante. Se corrigieron dos claims
  falsos: "tokens cifrados" (son texto plano) y el consentimiento de grabación,
  que decía que el audio iba a "tu espacio cifrado" cuando va a OpenAI.
- **Módulos 5–10 desbloqueados** vía el `skoolUrl` del módulo padre; el guard
  `prev.lessons.length === 0` habría dejado cerrado para siempre todo lo posterior
  a un módulo sin lecciones.
- **Subida de exámenes médicos (PHI) ya funciona en móvil** — `expo-document-picker`
  con import dinámico, así que no entra al bundle web.
- **`useReducedMotion`** (`hooks/use-reduced-motion.ts`) — extendido en la
  auditoría "Fluidez Polaris" §Fase 2 (`promptfixfluidezpolaris.md`) más allá
  de `AnimatedNumber`/`SkeletonBar`/`HomeSkeleton`: ahora también gatea el
  `TypingBubble` de `mentor.tsx`, el wizard de onboarding (transición
  direccional de `step`), el dial/barra de engagement de `comando.tsx`, los
  pulsos idle de `respiracion.tsx`/`meditacion.tsx`/`tapping.tsx`/`grito.tsx`,
  el ecualizador de `binaurales.tsx` y la entrada de
  `LessonCelebrationModal`. La respiración guiada ACTIVA se deja igual: ahí el
  movimiento es el ejercicio, no decoración.
- **Nuevo flag `EXPO_PUBLIC_AGGREGATOR_ENABLED`** (default `false`): la tarjeta
  del agregador era el CTA "RECOMENDADO" y sin infraestructura siempre acababa en
  "Integración en activación".

**Pendiente de correr (no es código):** el SQL de P1-7, la migración
`20260729010000`, `supabase functions deploy sync-wearables`, y `eas init`.

### Launch hardening — fiabilidad (2026-06-17)

- **AI stream guard** — `createStreamGuard` (en `lib/nvidia.ts`, reusado por groq/openai/anthropic): timeout total 45s + **watchdog de inactividad 8s**; un proveedor que se estanca hace failover (avanza la cadena) en vez de colgar; cancelación de usuario devuelve el parcial. La UI de mentor ya tenía botón Detener + timeout total (WAVE 3).
- **Whisper resiliente** — `lib/transcription.ts` con retry exponencial (3×, sin reintentar abort/4xx); si falla, `hooks/use-mentorship.tsx` abre el editor de **notas manuales** (`SessionDraft.transcriptionFailed`) — la sesión nunca se pierde.
- **Outbox idempotente para inserts no-idempotentes** — `persistMentorMessages` (en `use-lifeflow.tsx`) usa `client_id` (migración `…_client_id_outbox.sql`): upsert-on-client_id post-migración (exactamente-una-vez), insert simple pre-migración (sin regresión), encola en fallo de red. Reusa `offlineQueue`.
- **Observabilidad** — `lib/observability.ts` `logSilentError(context, error)` reemplaza catches ciegos en las capas IO (memory/biometric/confrontation/mentorExecution); punto único para Sentry. `lib/schemaHealth.ts` `checkCriticalSchema()` corre tras login y deja rastro si falta una migración crítica (en vez de degradar en silencio).
- **Suscripción reconciliada** — `lib/subscription.ts` `resolveEntitlement({ dbTier, expiresAt, rcActive })` (puro, testeado): DB = nivel, RevenueCat = recibo, **enforce `expiresAt > now`**. `isSubscribed` (use-lifeflow) y `useSubscription` lo usan — fin del split-brain RC↔DB.
- **Recuperación de contraseña web** — `detectSessionInUrl: true` en web (`lib/supabase.ts`) + ruta `app/(auth)/reset-password.tsx` (maneja `PASSWORD_RECOVERY` → `updateUser`). El email de reset pasa `redirectTo` en web.

### Recuperación de contraseña — ciclo completo (2026-09-07)

Antes: la pantalla decía SIEMPRE "te enviamos un enlace", aunque Supabase
rechazara el envío por límite de correos; en nativo el `redirectTo` era
`undefined`, así que el enlace abría el navegador y dejaba al cliente fuera de
la app; y el admin no tenía nada que hacer cuando un cliente escribía "no puedo
entrar". Lo que hay ahora:

- **Lógica pura** `lib/authRecovery.ts` (15 tests): `describeRecoveryError`
  traduce el 429 de Supabase a mensaje + espera real (respeta el "after N
  seconds" que dicta el servidor; el tope del proyecto da 300s con salida a
  correo humano), `maskEmail` (conserva largo y dominio, para detectar typos sin
  revelar si la cuenta existe), `recoverySentMessage` (condicional: "Si … tiene
  cuenta"), `parseRecoveryTokens` (lee el deep link nativo).
- **`app/(auth)/index.tsx`**: `redirectTo` nativo = `Linking.createURL('/reset-password')`;
  cuenta regresiva visible en el botón (`REENVIAR EN NNs`, deshabilitado de
  verdad); el fallo de envío se dice en vez de fingir éxito.
- **`app/(auth)/reset-password.tsx`**: en nativo canjea el deep link a mano
  (`Linking.useURL` → `setSession`) porque `detectSessionInUrl` está apagado
  ahí; el enlace vencido ahora muestra su motivo en vez del texto genérico.
- **Admin**: botón "ENVIAR ENLACE DE CONTRASEÑA" en el modal de identidad de
  `app/admin/usuarios/[id].tsx` → `sendPasswordRecovery` (`lib/admin/actions.ts`).
  Usa el endpoint público, **no** requiere service-role ni edge function nueva.
- **`user_profiles.email` estaba vacío** para quien se registraba solo (solo lo
  escribían `create-user` y `clickup-onboarding`) → la búsqueda por email del
  admin era código muerto. Ahora se escribe en `completeOnboarding`
  (`hooks/use-lifeflow.tsx`) y se rellena el histórico con la migración
  `20260907000000_user_profiles_email_backfill.sql`. Ojo: el email NO está en la
  vista `user_progress`, hay que leerlo de `user_profiles` (así lo hacen
  `fetchUsers`/`fetchUserDetail`).

**Handoffs del dueño (sin esto el correo sigue saliendo mal):** SMTP propio de
Resend en *Project Settings → Authentication → SMTP*, dominio verificado en
Resend, `polaris://reset-password` en *Auth → URL Configuration → Redirect URLs*,
plantillas en español y con marca (**`docs/launch/EMAIL_TEMPLATES_SUPABASE.md`**,
listas para pegar), y correr la migración del backfill en el SQL Editor.
- **Paywall web** — descope honesto (`app/paywall.tsx`): panel "se gestiona en iOS/Android" en vez del dead-end; la maquinaria RevenueCat se oculta en web.

### Landing de presentación en la raíz del dominio (2026-09-08)

`public/landing.html` (HTML autónomo, sin
dependencias externas) es lo que ve cualquiera que entre a
`polarisgrowthinstitute.vercel.app/` sin sesión ni deep link. `vercel.json`
reescribe `"/"` → `/landing.html` **antes** de la regla catch-all que manda
todo lo demás a `/index.html` (la SPA de Expo Router) — Expo copia `public/`
tal cual al build (`dist/`), así que no hace falta build step propio. Ninguna
otra ruta cambia: `/welcome`, `/legal/*`, `/(tabs)/*`, etc. siguen sirviendo la
app exactamente igual que antes — verificado sirviendo `dist/` con las mismas
reglas de reescritura.

Los botones "Crear cuenta"/"Entrar al sistema" del landing apuntan a
`/welcome` (ruta relativa, misma pestaña — es el mismo sitio, no un dominio
externo) y de ahí sigue el flujo de registro/login normal de la app.

**Rediseño 2026-11-04:** `public/landing.html` ahora es HTML escrito a mano
(~30 KB) con el lenguaje del rediseño de la app — manual de marca, una idea
por sección. **El fondo animado original se conserva** (canvas `#wave`:
estrellas, vórtice, estrella Polar, luz que sigue al puntero) — decisión del
dueño: solo se rediseña el frente. Por eso la página es solo Tinta.
Ya no embebe fuentes: carga `/fonts/GrandisExtended-*.ttf` y
`/fonts/SourceSans.otf` desde `public/fonts/`. Se edita directo; **no** correr
`scripts/landing/build.mjs`, que regeneraría el diseño anterior desde el
Standalone del dueño y pisaría este. Vista local: config
"Landing estática (public)" en `.claude/launch.json` (puerto 8093).

**Ingreso de la app (2026-11-04):** bienvenida, entrar, crear cuenta, recuperar
y nueva contraseña usan `components/auth/AccessFrame.tsx` (diseño "Acceso" del
canvas): etiqueta arriba, titular Grandis 400, campos con línea, una sola acción
abajo; en escritorio panel amarillo de marca a la izquierda.

### Wearables — `lib/wearables.ts`, `lib/wearablesNative.ts`, `app/perfil/wearables`

Cobertura cross-marca vía **tres** caminos:

- **OAuth web** (`lib/wearables.ts` + `sync-wearables` edge function): WHOOP + Oura. Funciona en PWA y nativo. Callbacks en `app/oauth/{whoop,oura}/callback`. Migración `polaris://oauth/<provider>/callback` registrada en `app.json`.
- **Nativo on-device** (`lib/wearablesNative.ts`): **Apple HealthKit** (iOS, `react-native-health`) y **Android Health Connect** (`react-native-health-connect`) — agregadores oficiales del SO. Cubren **Apple Watch, Garmin, Polar, Coros, Suunto, Withings, Fitbit, Samsung Galaxy Watch, Wear OS, WHOOP, Oura** y cualquier otro reloj que escriba a ellos. Solo funciona en builds nativos (no Expo Go ni PWA): requiere `eas build --profile preview --platform all` (`eas init` ya corrido, ver "Native builds" arriba). Lee on-device → upsert directo a `wearable_daily` con `provider='apple_health'|'health_connect'` (sin tokens server-side; RLS owner cubre). Permisos declarados en `app.json` (`NSHealthShareUsageDescription` + `android.permission.health.READ_*`). Migración `20260618000000_wearables_native_providers.sql` extiende el CHECK constraint de `wearable_{daily,timeseries,connections}.provider`.

**Ciclo de desconexión + circuit breaker (2026-08-31):** desconectar ya es REAL, no un `is_active=false` cosmético — `action:'disconnect'` en `sync-wearables` revoca el token en el proveedor (Oura/WHOOP/Strava; Polar vía `provider_user_id` guardado en connect), borra la fila (tokens fuera de la BD) y purga `wearable_daily`/`timeseries` del provider; `wearable-aggregator` deregistra en Terra (`deauthenticateUser`)/Open Wearables; nativo (`disconnectNative`) revoca permisos de Health Connect en Android (en iOS es imposible por diseño de Apple — se guía a Ajustes) y purga vía RLS owner. **Circuit breaker** (migración `20260831000000`, lógica pura testeada en `supabase/functions/_shared/connectionHealth.ts`): refresh con `invalid_grant`/400/401 mata la conexión de inmediato; 5 fallos transitorios seguidos también; éxito resetea. La UI muestra "CONEXIÓN CADUCADA" (`staleConnections` en `useWearableConnections`). `delete-account` revoca upstream antes del purge. **Descope deliberado — BLE directo** (Gadgetbridge/Huawei/Xiaomi/ble-plx): ingeniería inversa de protocolos propietarios + claves extraídas de apps oficiales = riesgo legal/ToS + rechazo de stores + mantenimiento por modelo; esas marcas ya las cubren Health Connect y el agregador. Cero código BLE, a propósito.

### Agregador universal — Open Wearables (Cluster D) — `lib/wearableAggregator*.ts`, `supabase/functions/wearable-aggregator`

**Una sola conexión cloud que cubre CUALQUIER reloj** (Garmin, Polar, Coros, Suunto, Fitbit, Withings, Samsung, Apple, Google Fit, WHOOP, Oura, +500) y **funciona en web/PWA** sin build nativo — cierra el hueco donde la cobertura cross-marca solo existía en builds nativos. **Vendor: `open_wearables`, default desde 2026-09-01** (decisión explícita del dueño — "nada de Terra"; MIT, self-host, $0/usuario, sin cuenta comercial ni BAA que firmar). `terra` sigue soportado en el código (`AGGREGATOR_VENDOR=terra` explícito lo reactiva) pero ya NO es el default ni la vía recomendada — se mantiene solo como opción de fallback, no se está usando.

- **Lógica pura** (`lib/wearableAggregatorLogic.ts`, 20 tests): arquitectura de **2 capas** para resistir cambio de vendor — `openWearablesToDaily(payload)` (el bloque que conoce el formato del envelope `{type, data}` de OW) / `terraToDaily(payload)` (Terra, inerte por default) → `AggregatorDaily` (modelo intermedio neutro) → `toWearableDailyRow` (contrato `wearable_daily`). `mergeDailies` fusiona payloads separados del mismo día (sueño/daily/actividad llegan aparte; last-non-null por campo). Cambiar de vendor = reescribir 1 función, no el motor.
- **Edge function** (`supabase/functions/wearable-aggregator/index.ts`): modo **WEBHOOK** — Open Wearables empuja vía Svix (firma HMAC-SHA256 + anti-replay 5min, fail-closed), dedup por hash del body en `wearable_webhook_events`, resuelve nuestro `user_id` vía `aggregator_user_id`, normaliza, upsert `wearable_daily` provider='aggregator', dispara `calculate-intelligence` — + modo **CONNECT** (`generateOpenWearablesAuthUrl`: OAuth POR MARCA, `GET /api/v1/oauth/{provider}/authorize`, claves OW server-side). Maneja eventos `connection.created`/`connection.revoked` (Terra: `auth`/`deauth`, código inerte).
- **Cliente** (`lib/wearableAggregator.ts`): `connectAggregator(provider)` (web redirige; nativo in-app browser) + `disconnectAggregator(provider)`. Reusa hooks `useWearableConnections`/`useWearableDaily` sin cambios. UI: selector de marca en `app/perfil/wearables.tsx` (modo self-host = OAuth por marca, no hay widget multi-marca hosteado).
- **Migración** `20260621000000_wearable_aggregator.sql`: provider `'aggregator'` en el CHECK + columnas `source_device` (reloj real, display) + `aggregator_user_id` (correlación) + tabla `wearable_webhook_events` (idempotencia + auditoría, RLS owner-select).
- **Handoffs del dueño** (sin esto el agregador no enruta datos): **desplegar una instancia de Open Wearables** (stack self-host: Python/FastAPI + Postgres + Redis + Celery — no existe todavía, requiere elegir hosting — Railway/Render/Fly.io/VPS — y desplegarlo; fuera del alcance de este repo) → `OPEN_WEARABLES_BASE_URL`/`OPEN_WEARABLES_API_KEY`/`OPEN_WEARABLES_WEBHOOK_SECRET` como **secrets** de Supabase (NUNCA `EXPO_PUBLIC_*`); configurar el webhook de esa instancia → `…/functions/v1/wearable-aggregator`; `supabase functions deploy wearable-aggregator`; aplicar la migración en SQL Editor; prender `EXPO_PUBLIC_AGGREGATOR_ENABLED=true`. **Riesgo a cerrar antes de prod:** el mapeo `openWearablesToDaily` está basado en docs — validar contra un payload real de una instancia OW.

**WHOOP no depende del agregador.** Tiene su propio OAuth directo (`lib/wearables.ts` + `sync-wearables`, ver sección "Wearables" arriba) — ya está codeado y probado. Para activarlo: `WHOOP_CLIENT_ID`/`WHOOP_CLIENT_SECRET` como secrets de Supabase + registrar `https://growthplayers.vercel.app/oauth/whoop/callback` (web) y `polaris://oauth/whoop/callback` (nativo) en la consola de desarrollador de WHOOP. Es el camino más rápido a "WHOOP funcionando" — no requiere el agregador ni Open Wearables desplegado.

El motor downstream (`lib/biometric.ts`, Confrontation OS, dashboards admin) es provider-agnóstico — consume `wearable_daily` con campos nullable. `sleep_score`/`recovery_score` no vienen universales de HealthKit/HC/Terra; `biometricLogic.computeInsight` ya deriva el estado clínico de HRV+RHR vs baseline. `delete-account` purga `wearable_webhook_events` + Storage PHI `medical-exams`.

### Onboarding automático — ClickUp — `supabase/functions/clickup-onboarding`

Cuando un cliente firma el acuerdo de servicio, su perfil nace solo en Polaris — sin alta manual. Disparador: Automatización de ClickUp en la lista "Polaris" (Servicio → CLIENTES POLARIS), campo custom "Status del contrato" → "Firmado" → POST al webhook. Migración `20260822010000_clickup_onboarding.sql`. Ya desplegada y probada en vivo.

- **Doble idempotencia**: `clickup_webhook_events` (UNIQUE en `sha256(body)`) atrapa reentregas idénticas — retry de ClickUp por timeout; `profiles.clickup_task_id` (UNIQUE parcial) atrapa el mismo `task_id` disparando el webhook otra vez días después (p.ej. alguien reabre "Firmado" por error) — chequeado ANTES de crear el usuario. Mismo patrón que `wearable_webhook_events`.
- **Flujo**: verifica `x-clickup-secret` (comparación en tiempo constante) → dedup de reentrega → dedup de negocio → `auth.admin.createUser` (o engancha por email si el cliente ya tenía cuenta) → `profiles`/`user_profiles`. **`upsert`, no `insert`** — `auth.admin.createUser()` dispara un trigger que ya crea la fila en `profiles`; usar `insert` revienta con `profiles_pkey` duplicado (bug real, encontrado y arreglado en testing en vivo contra prod). Activa membresía **premium** directo — decisión explícita del dueño, sin triage de tier ni mapear el campo "Programa" de ClickUp. Marca el evento procesado.
- **Handoff del dueño**: configurar la Automatización en ClickUp (URL `.../functions/v1/clickup-onboarding`, header `x-clickup-secret`) — el secret ya está en Supabase.

## Key Patterns

**Tablero personalizable (Comando):** el usuario elige hasta 4 métricas de un catálogo de 10 (`metricCatalog` en `app/(tabs)/comando.tsx`). Selección + orden persisten local (respuesta instantánea) y en `profiles.dashboard_metrics` (cross-device; migración `20260716000000_dashboard_metrics.sql`, aplicada). Si la columna no existe, degrada a solo-local. Lógica pura `nextSelection` testeada (FIFO al llenar, mínimo 2) en `hooks/use-dashboard-prefs.ts`. Cada métrica hace drill-down a su pantalla (`route` en el catálogo). Para añadir una métrica nueva: una entrada más en `metricCatalog`, cero cambios en el hook.

**Web/native platform splits:** Use `Platform.select()` or `.web.ts` file extensions. The breakpoint hook (`useBreakpoint`) returns `isMobile/isTablet/isDesktop` — desktop is ≥1024px.

**Font loading:** On web, fonts come from CSS `@font-face` in `+html.tsx` (no useFonts needed). On native, `useFonts` from `expo-font` loads the local TTF files. The `isWeb` flag in `_layout.tsx` skips `useFonts` entirely on web to avoid broken binary asset paths in static exports.

**Typography hierarchy:** Always use `Fonts.display` (not string literals) for headings. All display text must have `fontWeight: '700'` or higher (GrandisExtended supports 300–900). Minimum 11pt for any visible label.

**Supabase clients:** `lib/supabase.ts` exports two clients — `supabase` (main app tables: profiles, check_ins, mentor_messages, etc.) and `intel` (intelligence/admin schema: user_intelligence, user_events, ml_dashboard). Always use `intel` for the ML pipeline tables and `db` (typed helper) for strongly-typed queries.

**Local storage namespace:** `storage/local.ts` uses the key prefix `lifeflow:v2`. If you change the shape of `LifeFlowState`, increment the version suffix to bust cached state on existing installs.

**Subscription gating:** Check `isSubscribed` from `useLifeFlow()` or `useSubscription()` hook. Free tier gets limited mentor messages and locked modules. RevenueCat is the source of truth; Supabase `subscription_tier` is synced via webhook.

**Admin panel** (`app/admin/`): two tiers — full `is_admin` and restricted `is_mentor` (own clients only, real RLS — see "Focus Desk & rango de mentor" above), gated in `app/admin/_layout.tsx` with a hardcoded `OWNER_IDS` fallback ~line 134 kept as migration safety net — candidate for removal now that the migration is applied in prod. Never expose admin routes to regular users. Server-side enforcement is the BEFORE-UPDATE anti-escalation trigger + RLS (migrations `20260602000000_security_hardening_p0.sql`, `20260822000000_mentor_role.sql`).

**Admin crea/edita perfiles** (`app/admin/usuarios/`): el admin puede **crear** un usuario real con login (botón "Crear perfil" en `usuarios/index.tsx` → `createUserProfile` en `lib/admin/actions.ts` → edge function `create-user`, que verifica `is_admin` del caller y usa `adminSupabase.auth.admin.createUser`; el tier inicial reusa `activateMembership`) y **editar** nombre/etiqueta-rol (`updateUserProfile` → `user_profiles`, en `usuarios/[id].tsx`). El tier de suscripción se cambia en la sección Membresías. Crear el auth user necesita service-role → vive en edge function (deploy = handoff CLI). El alta también puede ser **automática** — ver "Onboarding automático — ClickUp" en Architecture.

**Historia completa del cliente en admin** (`app/admin/usuarios/[id].tsx`): el dossier muestra todo lo que el cliente HACE, no solo lo que dice. Además de identidad/membresías/check-ins/conversaciones/mentoría/ejecución/memoria/biométricos, las secciones **L. CUERPO & PROTOCOLO** (hábitos + logs + ayuno + cuerpo + nutrición + suplementos + prácticas de wellness) y **N. REFLEXIONES & COMUNIDAD** (journal + posts + engagement + DM metadata) leen vía `fetchUserActivityBundle` (`lib/admin/queries.ts`) en paralelo con el resto. Tarjetas en `components/admin-activity.tsx`. **Privacidad de DMs:** solo metadata (conteo + última actividad), nunca contenido — el coach ve señal de actividad, no surveillance de pares.

### Internista educativo — `lib/internist.ts`, `lib/internistLogic.ts`, `data/internistKnowledge.ts`

IA EDUCATIVA en `app/bienestar/internista.tsx` (Cluster B) — NO es Norman, NO diagnostica. Explica marcadores, fisiología y evidencia de lifestyle medicine citando guías reales (USPSTF, NIH/MedlinePlus, Mayo Clinic, ACLM, Cochrane, Endocrine Society, ADA, ATA, AHA/ACC, KDIGO). Ante cualquier red-flag (dolor torácico, salud mental en crisis, valores críticos de lab, embarazo+medicación, TCA), **deja de educar y deriva** — la lógica pura emite la respuesta de derivación antes de llamar al modelo, así la seguridad no depende del LLM.

- **Base de conocimiento** (`data/internistKnowledge.ts`, datos como constantes): `LAB_MARKERS` con 15 marcadores comunes (glucosa, HbA1c, LDL/HDL/TG, TSH, vit D, B12, ferritina, creatinina, ALT, hs-CRP, testosterona, hemoglobina, potasio) — cada uno con rango low/high, umbrales críticos, qué mide, significado educativo low/high y cita de la guía. `LIFESTYLE_FACTS` con 13 entradas evidenciadas (sueño 7–9h, ejercicio 150min/sem, dieta mediterránea PREDIMED, fuerza 2–3×/sem, creatina, vit D solo si déficit, manejo estrés, ayuno intermitente, HRV, RHR, wearables, omega-3, magnesio) con grado `established|probable|uncertain` + cita. `RED_FLAGS` con 12 reglas (urgent/soon/routine).
- **Lógica pura** (`lib/internistLogic.ts`, 31 tests): `classifyLabValue` (banda `critical_low|low|normal|high|critical_high|unknown` + nota educativa citable), `detectRedFlags` (keyword match con exclude para descartar pasado), `assembleEducationalContext` (empaqueta labs+lifestyle+red-flags para inyectar al prompt), `detectForbiddenLanguage` (guardarraíl de salida: "tienes diabetes", "te receto", etc.). **Está cableado sobre el stream** (`streamInternistResponse`): el chunk que completa la frase no se pinta, se aborta sin reintentar con el siguiente proveedor, y el turno se persiste con el texto correctivo — nunca con el del modelo. Falla cerrado a propósito.
- **IA + IO** (`lib/internist.ts`): `buildInternistPrompt` (system prompt completo con identidad de internista educativo, 6 reglas inviolables, flujo esperado, contexto del paciente, bloques de evidencia citable, disclaimer de cierre obligatorio). `streamInternistResponse` reusa la cadena de fallback endurecida (anthropic→nvidia→groq→openai vía ai-proxy) — **si hay red-flag urgent, responde con derivación sin llamar al modelo** (seguridad determinística). `persistInternistTurn` guarda turnos con snapshot de red-flags detectados. `fetchPatientContext` ensambla perfil + labs históricos + último snapshot biométrico.
- **PHI** (`lib/medicalExams.ts` + migración `20260620000000_internist_phi.sql`): bucket Storage privado `medical-exams/<user_id>/<exam_id>.<ext>` (path enforced por RLS de Storage). Tablas `medical_exams` (metadatos), `medical_lab_values` (marcadores parseados), `internist_sessions` (conversación) — todas RLS owner-only. Admin solo ve metadatos Y SOLO SI `profiles.consents.share_exams_with_coach = true` (gate en SQL, no en cliente). `internist_sessions` es admin-blind por diseño — la conversación con el internista NUNCA llega al coach. Subida es web-first (`<input type="file">` HTML5); nativo muestra notice (handoff: `expo-document-picker`). Archivos servidos por signed URL de 5 min — nunca pública.
- **UI** (`app/bienestar/internista.tsx`): consent gate inicial (persistido en SecureStore/localStorage clave `internist:consent:v1`), barra de disclaimer permanente, chat con quick-prompts, link a "Tus exámenes médicos". `app/bienestar/examenes.tsx`: subida + lista + borrado + toggle "compartir con coach" (escribe a `profiles.consents.share_exams_with_coach`).
- **Líneas rojas codificadas**: (1) red-flag urgent → derivación sin LLM; (2) system prompt prohíbe diagnóstico/prescripción y manda citar fuente; (3) RLS impone owner-only + admin solo con consent explícito; (4) Storage RLS enforce path `<user_id>/...`; (5) bucket privado, jamás público; (6) `internist_sessions` admin-blind.

### Confrontation OS — `lib/confrontationLogic.ts`, `lib/confrontation.ts`

Motor "DIJO vs HIZO": cuando el cliente declara explícitamente algo (commitment, focus, checkin) y la conducta registrada lo contradice, el sistema produce un `ConfrontationItem` con evidencia citable (said + did + gap), severidad TaskPriority, y un prompt sugerido en voz de Norman. Norman puede abrir la sesión confrontando con el dato si severity ≥ high; el coach humano ve las fricciones rankeadas en admin. Migración `20260618000000_confrontation_os.sql` añade `profiles.consents`/`pause_state`, `admin_briefings.frictions`, tabla `confrontation_dismissals` (admin silencia 7d).

- **Detectores puros** (`lib/confrontationLogic.ts`, 46 tests): 6 detectores + 2 adapters que reusan `buildInterventions` existente (false_compliance, high_attention→program_drift). Dimensiones: STATE (sleep_self_report_vs_wearable, energy_vs_recovery_streak — **capeados a severity 'medium' hasta revisión clínica**), ENGAGEMENT (silent_withdrawal_5d, mentor_contact_gap_vs_focus, program_drift), BEHAVIOR (habit_streak_abandoned), COMMITMENTS (commitments_drift, false_compliance). `buildConfrontations` aplica guards globales (ml_consent + confrontation_with_data + pause_state + recurring_blockers crisis/duelo), dedup, sort por severity con tiebreak por dimensión state>commitments>behavior>engagement, y filtra dismissals activos.
- **IO degradable** (`lib/confrontation.ts`): `assembleConfrontationBundle` paraleliza 13 fuentes existentes (sin duplicar queries). `fetchConfrontationItems` (admin), `getTopConfrontationsForMentor` (severity high+, k=2, para inyección a Norman), `dismissConfrontation`. Feature flag `ENV.confrontationOsEnabled` (default false) gate antes de cualquier query.
- **Norman integration** (`lib/mentor.ts`): `MentorContext.topConfrontations`, `confrontationsBlock` inyectado tras `clientMemoryBlock` (skip si `mode === 'reflection'`), nueva **REGLA DE CONFRONTACIÓN CON DATO** subordinada a SEGURIDAD. Norman cita el dato literal — no re-infiere.
- **UI admin:** sección "FRICCIONES DETECTADAS" antes de "MEMORIA & BRIEFING" en `app/admin/usuarios/[id].tsx`; `FriccionesCard` en `components/admin-activity.tsx` con evidence visible + sugerido Norman + botón "NO APLICA · 7d". `AdminBriefing.frictions` se renderiza en `AdminBriefingCard` como "Confrontar esta semana — dato por dato".
- **Briefing extension:** `generateAdminBriefing` recibe pre-rankeadas y las pasa al prompt — Norman cita, no re-infiere. Persiste en `admin_briefings.frictions`.
- **Consent gate:** 4to checkbox en onboarding ("Norman puede confrontarme con datos…"); persiste `profiles.consents.confrontation_with_data`. Sección "10.bis Modo confrontación con dato" en `app/legal/privacidad.tsx` (DMs y posts NUNCA se usan como evidencia).
- **Privacidad por diseño:** se cortaron 10 detectores en el adversarial review por riesgo TCA/legal (body_metric_drift_vs_goal), psicoanálisis amateur (mood_journal_vs_body), surveillance encubierta (community_avoidance, coherence_words_vs_actions usando posts), redundancia (commitment_completed_no_evidence → adapter), o ruido. Solo sobreviven detectores con commitment EXPLÍCITO (`strength='explicit'` o regex de obligación fuerte).
- **Decisiones de release:** STATE capeado a 'medium' (no entran a inyección Norman, solo admin) hasta revisión clínica. Tono uniforme suave (sin diferencial por tier) hasta validar zero-FP. Feature flag default false + rollout por cohorte (interna → premium_plus+ → resto).

**Wearables OAuth (handoff abierto):** native redirect is `polaris://oauth/<provider>/callback` (`lib/wearables.ts`) matching `scheme: "polaris"` — these URIs must still be **registered in the Oura/WHOOP developer consoles** before the native flow works end-to-end. Web redirect stays `https://growthplayers.vercel.app/oauth/*`.

**Theming:** never hard-code dark hex values as a background (it breaks light mode) — use `palette.*` tokens. `goldText` for gold text/icons, `gold` for fills, `ink` only on gold/light surfaces. See "Color rules" under Design System.

**Supabase migrations:** no service-role key is available locally → migrations are applied via the dashboard SQL Editor (Chrome MCP), not the CLI. Files live in `supabase/migrations/` (latest: `…_security_hardening_p0.sql`, `…_meeting_features.sql`).

**Offline writes:** non-critical inserts go through `lib/offlineQueue.ts` (enqueue + retry on reconnect). A full client-id outbox for non-idempotent inserts (messages, wellness) is still pending.

## Strategic Roadmap — Consejo Asesor (2026-06-12)

> **Advisory, not technical.** Synthesis of a board-of-directors review (CEO / CPO / CTO / CMO / CFO / Chief Design Officer / Legal / Wellness) run via Perplexity on 2026-06-12. Strategic direction for taking Polaris to world-class — not a spec.

**Core thesis:** the priority is **not more features — it's sharpening the core**: reduce perceived complexity, protect the premium positioning, and turn Norman + the Protocolo Soberano into a *measurable change mechanism*, not just an elegant interface.

**Priorities (in order):**
1. **Refocus on one outcome** — the founder's operating capacity in 90 days; a crisp loop: check-in → diagnosis → action → review → progress.
2. **Norman as a decision & accountability system** (explicit modes: diagnosis / decision / accountability / reflection; memory that confronts: "you said X, did Y, today's risk is Z") — not a generic chat.
3. **Simplify the functional architecture** into a few domains (Comando · Protocolo · Norman · Recuperación); lower the visible complexity of the wellness hub.
4. **Harden AI governance + data** — move AI keys to a server-side proxy (debt, not roadmap), budgets per interaction, traceability, risk-tiered recommendation policy.
5. **Redesign onboarding + Week 1** for strong activation (health/fitness D30 retention is ~3%; the first two weeks decide habit survival).
6. **Curate wellness by evidence** — an epistemic hierarchy; lower the prominence of the more debatable practices to protect premium credibility.
7. **Defer supplement e-commerce** until retention is proven and the advice/sales separation is ethically clean.

**Top 3 risks:** (1) lack of product focus; (2) reputational/regulatory exposure from AI + biometrics + sensitive wellness (crisis, fasting, supplementation, implicit health claims); (3) fragile unit economics (Norman / voice / memory / audio / premium support can outrun a price-worthy retention).

**Maps to the existing technical backlog:** priority 4 ↔ #22 (server-side AI-key proxy); robustness ↔ #21 (full offline outbox); #19 (deploy edge functions + `eas init`) remains an open handoff.

## Launch readiness docs

Launch-prep documentation (security audit, legal drafts, QA plan, store metadata, runbooks) lives in `docs/launch/` — start with `docs/launch/00_EXECUTIVE_LAUNCH_VERDICT.md` and `docs/launch/KNOWN_ISSUES_REGISTER.md`.
