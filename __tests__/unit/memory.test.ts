/**
 * memoryLogic — tests de la lógica pura del Memory OS (sin IO).
 * Cubre: síntesis del perfil vivo, parseo tolerante de resúmenes, vista cliente,
 * y ensamblado del contexto de Norman (que NUNCA debe filtrar capa admin).
 */
import {
  assembleMentorMemory,
  buildClassBriefPrompt,
  temasDeLaClase,
  clientSafeProfile,
  countSessionTopics,
  heroOriginSummary,
  matchSessionTopics,
  mergeMemoryProfile,
  parseSummaryBlocks,
  topicTrend,
  transformationGoalFromOrigin,
  type HeroOrigin,
  type MemoryProfile,
} from '@/lib/memoryLogic';

describe('mergeMemoryProfile — síntesis acumulativa pero acotada', () => {
  it('la actualización pisa texto solo si trae contenido', () => {
    const existing: MemoryProfile = { identity_summary: 'Fundador disciplinado', current_goal: 'Cerrar ronda' };
    const merged = mergeMemoryProfile(existing, { current_goal: 'Escalar a 1M ARR' });
    expect(merged.identity_summary).toBe('Fundador disciplinado'); // conserva
    expect(merged.current_goal).toBe('Escalar a 1M ARR');          // pisa
  });

  it('texto vacío en la actualización NO borra el existente', () => {
    const merged = mergeMemoryProfile({ current_goal: 'Cerrar ronda' }, { current_goal: '   ' });
    expect(merged.current_goal).toBe('Cerrar ronda');
  });

  it('listas: unión deduplicada (case-insensitive), lo nuevo primero', () => {
    const existing: MemoryProfile = { recurring_blockers: ['Procrastinación', 'Perfeccionismo'] };
    const merged = mergeMemoryProfile(existing, { recurring_blockers: ['procrastinación', 'Delegar'] });
    expect(merged.recurring_blockers).toEqual(['procrastinación', 'Delegar', 'Perfeccionismo']);
  });

  it('capea recent_wins a 20 (anti-bloat, pero deja perdurar los logros)', () => {
    const incoming = { recent_wins: Array.from({ length: 25 }, (_, i) => `win-${i}`) };
    const merged = mergeMemoryProfile({}, incoming);
    expect(merged.recent_wins).toHaveLength(20);
  });

  it('mueve compromisos open→completed cuando llegan como completados', () => {
    const existing: MemoryProfile = {
      commitments_open: [
        { id: 'c1', text: 'Delegar finanzas' },
        { id: 'c2', text: 'Dormir 7h' },
      ],
    };
    const merged = mergeMemoryProfile(existing, {
      commitments_completed: [{ id: 'c1', text: 'Delegar finanzas', completed_at: '2026-06-15' }],
    });
    expect(merged.commitments_open?.map((c) => c.id)).toEqual(['c2']);
    expect(merged.commitments_completed?.map((c) => c.id)).toContain('c1');
  });

  it('acepta compromisos como strings y los normaliza a objetos {id,text}', () => {
    const merged = mergeMemoryProfile({}, { commitments_open: ['Hacer cardio'] as never });
    expect(merged.commitments_open?.[0].text).toBe('Hacer cardio');
    expect(merged.commitments_open?.[0].id).toBeTruthy();
  });

  it('no rompe con entradas null/undefined', () => {
    expect(() => mergeMemoryProfile(null, null)).not.toThrow();
    const merged = mergeMemoryProfile(null, null);
    expect(merged.commitments_open).toEqual([]);
    expect(merged.recent_wins).toEqual([]);
  });
});

describe('parseSummaryBlocks — parser tolerante', () => {
  const structured = [
    '===RESUMEN===',
    'Sesión enfocada en delegación y miedo a soltar control.',
    '===TEMAS===',
    '- Delegación',
    '- Control',
    '===COMPROMISOS===',
    '- Contratar un COO en 30 días',
    '===PREGUNTAS===',
    '- ¿Qué tareas son indelegables de verdad?',
    '===TONO===',
    'Determinado pero ansioso',
    '===FOCO===',
    'Diseñar el primer organigrama',
  ].join('\n');

  it('extrae todas las secciones etiquetadas', () => {
    const p = parseSummaryBlocks(structured);
    expect(p.summary).toContain('delegación');
    expect(p.key_topics).toEqual(['Delegación', 'Control']);
    expect(p.commitments).toEqual(['Contratar un COO en 30 días']);
    expect(p.unresolved_questions[0]).toContain('indelegables');
    expect(p.emotional_tone).toBe('Determinado pero ansioso');
    expect(p.suggested_next_focus).toBe('Diseñar el primer organigrama');
  });

  it('degrada: sin marcadores, todo el texto es el resumen', () => {
    const p = parseSummaryBlocks('Solo una nota suelta sin estructura.');
    expect(p.summary).toBe('Solo una nota suelta sin estructura.');
    expect(p.key_topics).toEqual([]);
  });

  it('tolera secciones faltantes', () => {
    const p = parseSummaryBlocks('===RESUMEN===\nBreve.\n===FOCO===\nSeguir');
    expect(p.summary).toBe('Breve.');
    expect(p.suggested_next_focus).toBe('Seguir');
    expect(p.commitments).toEqual([]);
  });

  it('parte listas en una sola línea separadas por comas', () => {
    const p = parseSummaryBlocks('===TEMAS===\nFoco, Energía, Decisión\n===RESUMEN===\nx');
    expect(p.key_topics).toEqual(['Foco', 'Energía', 'Decisión']);
  });

  it('string vacío → estructura vacía sin throw', () => {
    expect(() => parseSummaryBlocks('')).not.toThrow();
    expect(parseSummaryBlocks('').summary).toBe('');
  });
});

describe('clientSafeProfile — vista de apoyo, sin lo clínico/privado', () => {
  const full: MemoryProfile = {
    identity_summary: 'Fundador',
    current_goal: 'Escalar',
    recent_wins: ['Cerró cliente grande'],
    commitments_open: [{ id: 'c1', text: 'Delegar' }],
    current_risks: ['Burnout inminente'],
    recurring_blockers: ['Evita decisiones'],
    emotional_patterns: ['Ansiedad bajo presión'],
    decision_style: 'Impulsivo',
    health_energy_context: { sleep: 'malo' },
    relationship_context: { socio: 'tenso' },
  };

  it('conserva los campos de apoyo', () => {
    const safe = clientSafeProfile(full);
    expect(safe.identity_summary).toBe('Fundador');
    expect(safe.current_goal).toBe('Escalar');
    expect(safe.recent_wins).toEqual(['Cerró cliente grande']);
    expect(safe.commitments_open?.[0].text).toBe('Delegar');
  });

  it('OMITE riesgos crudos, patrones, estilo, y contexto salud/relaciones', () => {
    const safe = clientSafeProfile(full) as Record<string, unknown>;
    expect(safe.current_risks).toBeUndefined();
    expect(safe.recurring_blockers).toBeUndefined();
    expect(safe.emotional_patterns).toBeUndefined();
    expect(safe.decision_style).toBeUndefined();
    expect(safe.health_energy_context).toBeUndefined();
    expect(safe.relationship_context).toBeUndefined();
  });
});

describe('assembleMentorMemory — contexto para Norman (sin capa admin)', () => {
  const profile: MemoryProfile = {
    identity_summary: 'Fundador analítico',
    current_goal: 'Levantar serie A',
    decision_style: 'Sobre-analiza',
    commitments_open: [
      { id: 'c1', text: 'Llamar a 5 inversores' },
      { id: 'c2', text: 'Definir métrica norte' },
    ],
    recent_wins: ['Lanzó MVP'],
    recurring_blockers: ['Parálisis por análisis'],
    mentorship_focus: 'Ejecución sin sobre-pensar',
  };
  const summaries = [
    {
      summary: 's', key_topics: [], commitments: [],
      unresolved_questions: ['¿Cuál es la métrica que importa?'],
      emotional_tone: 'tenso', suggested_next_focus: 'Elegir 1 métrica y ejecutar',
    },
  ];

  it('compone synopsis, compromisos abiertos, wins, loops y next focus', () => {
    const a = assembleMentorMemory(profile, summaries, [{ content: 'recuerdo X' }]);
    expect(a.synopsis).toContain('Fundador analítico');
    expect(a.synopsis).toContain('Levantar serie A');
    expect(a.openCommitments).toEqual(['Llamar a 5 inversores', 'Definir métrica norte']);
    expect(a.recentWins).toEqual(['Lanzó MVP']);
    expect(a.openLoops).toEqual(['¿Cuál es la métrica que importa?']);
    expect(a.nextFocus).toBe('Elegir 1 métrica y ejecutar');
    expect(a.relevantMemories).toHaveLength(1);
  });

  it('next focus cae al mentorship_focus del perfil si no hay resúmenes', () => {
    const a = assembleMentorMemory(profile, [], []);
    expect(a.nextFocus).toBe('Ejecución sin sobre-pensar');
  });

  it('no rompe con perfil/resúmenes vacíos', () => {
    expect(() => assembleMentorMemory(null, null, null)).not.toThrow();
    const a = assembleMentorMemory(null, null, null);
    expect(a.openCommitments).toEqual([]);
    expect(a.relevantMemories).toEqual([]);
  });
});

// ─── El umbral — la historia de origen ────────────────────────────────────────
describe('transformationGoalFromOrigin', () => {
  const origin = (o: Partial<HeroOrigin>): HeroOrigin => ({
    painPoint: null, purpose: null, identity: null, ...o,
  });

  it('combina dolor + propósito: "Desde: X → Hacia: Y"', () => {
    expect(transformationGoalFromOrigin(origin({ painPoint: 'Trabajo sin delegar', purpose: 'Escalar con equipo' })))
      .toBe('Desde: Trabajo sin delegar → Hacia: Escalar con equipo');
  });

  it('solo propósito → el propósito tal cual, sin "Desde/Hacia"', () => {
    expect(transformationGoalFromOrigin(origin({ purpose: 'Construir algo que dure' })))
      .toBe('Construir algo que dure');
  });

  it('solo dolor → "Salir de: X"', () => {
    expect(transformationGoalFromOrigin(origin({ painPoint: 'Avanzo sin dirección clara' })))
      .toBe('Salir de: Avanzo sin dirección clara');
  });

  it('onboarding completamente vacío → cadena vacía, el llamador IO no escribe', () => {
    expect(transformationGoalFromOrigin(origin({}))).toBe('');
  });
});

describe('heroOriginSummary', () => {
  const origin = (o: Partial<HeroOrigin>): HeroOrigin => ({
    painPoint: null, purpose: null, identity: null, ...o,
  });

  it('siempre abre con "Día 0 — el umbral."', () => {
    expect(heroOriginSummary(origin({}))).toBe('Día 0 — el umbral.');
  });

  it('incluye las tres declaraciones citadas en sus propias palabras', () => {
    const s = heroOriginSummary(origin({
      painPoint: 'Empiezo y no sostengo',
      purpose: 'Ser alguien que termina lo que empieza',
      identity: 'Soy constante',
    }));
    expect(s).toContain('"Empiezo y no sostengo"');
    expect(s).toContain('"Ser alguien que termina lo que empieza"');
    expect(s).toContain('"Soy constante"');
  });

  it('omite las líneas de los campos ausentes, no las rellena', () => {
    const s = heroOriginSummary(origin({ purpose: 'Solo esto' }));
    expect(s).not.toContain('interpone');
    expect(s).not.toContain('decide ser');
    expect(s).toContain('El norte declarado');
  });
});

describe('temas fijos de sesión', () => {
  it('acepta solo la lista cerrada, tolera tildes/mayúsculas y corta en 3', () => {
    expect(matchSessionTopics(['dinero', 'FAMILIA Y PAREJA', 'Astrología', 'Proposito e identidad', 'Duelo y pérdidas']))
      .toEqual(['Dinero', 'Familia y pareja', 'Propósito e identidad']);
  });

  it('parseSummaryBlocks pone los fijos al frente de key_topics', () => {
    const p = parseSummaryBlocks('===RESUMEN===\nx\n===CATEGORIAS===\n- Dinero\n===TEMAS===\n- Flujo de caja');
    expect(p.key_topics).toEqual(['Dinero', 'Flujo de caja']);
  });

  it('cuenta por sesión, ignora texto libre, ordena de mayor a menor', () => {
    expect(countSessionTopics([
      { key_topics: ['Dinero', 'Flujo de caja'] },
      { key_topics: ['Familia y pareja', 'Dinero'] },
      { key_topics: null },
    ])).toEqual([{ topic: 'Dinero', count: 2 }, { topic: 'Familia y pareja', count: 1 }]);
  });
});

describe('radar de la semana', () => {
  it('topicTrend compara contra el periodo anterior', () => {
    expect(topicTrend(
      [{ key_topics: ['Dinero'] }, { key_topics: ['Dinero', 'Duelo y pérdidas'] }],
      [{ key_topics: ['Dinero'] }],
    )).toEqual([{ topic: 'Dinero', count: 2, prev: 1 }, { topic: 'Duelo y pérdidas', count: 1, prev: 0 }]);
  });

  it('la clase solo recibe temas de tres personas o más, y cuenta personas, no sesiones', () => {
    const r = (user_id: string, ...key_topics: string[]) => ({ user_id, key_topics, summary: 'Hans habló de su socio' });
    const temas = temasDeLaClase([r('a', 'Dinero', 'Familia y pareja'), r('a', 'Familia y pareja'), r('a', 'Familia y pareja'), r('b', 'Dinero'), r('c', 'Dinero')]);
    expect(temas).toEqual([{ topic: 'Dinero', personas: 3 }]);
    const p = buildClassBriefPrompt(temas);
    expect(p).toContain('PERSONAS POR TEMA: Dinero 3');
    expect(p).not.toMatch(/Hans|socio|Familia/);
  });
});

describe('clientBoard', () => {
  it('una fila por cliente: vencidas primero, temas y último resumen', () => {
    const { clientBoard } = require('@/lib/memoryLogic');
    const rows = clientBoard(
      [
        { user_id: 'a', summary: 'viejo', key_topics: ['Dinero'], created_at: '2026-01-01' },
        { user_id: 'a', summary: '**nuevo**', key_topics: ['Dinero', 'Duelo y pérdidas'], created_at: '2026-02-01' },
        { user_id: 'plaud:Diony', summary: 'x', key_topics: [], created_at: '2026-03-01' },
      ],
      { a: 'Ana' },
      { a: 0, b: 4 },
    );
    expect(rows.map((r: any) => r.id)).toEqual(['b', 'plaud:Diony', 'a']);
    expect(rows[0]).toMatchObject({ name: 'Sin nombre', overdue: 4, count: 0 });
    expect(rows[1].name).toBe('Diony');
    expect(rows[2]).toMatchObject({ name: 'Ana', snippet: 'nuevo', topics: ['Dinero', 'Duelo y pérdidas'] });
  });
});

describe('isInternalAccount', () => {
  it('equipo y cuentas de prueba fuera; clientes dentro', () => {
    const { isInternalAccount } = require('@/lib/memoryLogic');
    const inside = [
      { name: 'Norman', email: 'n@x.com', is_admin: true },
      { name: 'David Lugo', email: 'd@gmail.com', is_mentor: true },
      { name: 'Keily', email: 'k@polarisgrowthinstitute.com' },
      { name: 'QA Fix Test 2', email: 'a@b.com' },
      { name: 'Juan CarlosQA Tablero', email: 'a@web-library.net' },
      { name: 'APPLE REVIEW', email: 'a@b.com' },
      { name: 'testapple', email: 'a@b.com' },
      { name: 'PRUEBAS FINALES POLARIS', email: 'a@b.com' },
      { name: '', email: 'a@gmail.com' },
    ];
    for (const u of inside) expect([u.name, isInternalAccount(u)]).toEqual([u.name, true]);
    for (const name of ['Hans Wagner', 'Sebastian Perez', 'Andel Nieto', 'Vanessa', 'Pablito'])
      expect([name, isInternalAccount({ name, email: 'x@gmail.com' })]).toEqual([name, false]);
  });
});
