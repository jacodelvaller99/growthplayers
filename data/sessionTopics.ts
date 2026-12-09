/**
 * Los 12 temas fijos de una sesión (mentoría, llamada Plaud, chat con Norman).
 * Salen del análisis de 42 conversaciones reales con clientes (dic 2026).
 * Lista cerrada a propósito: así se puede contar qué se repite por cliente y
 * por semana sin leer cada resumen. El texto libre sigue yendo en TEMAS.
 */
export const SESSION_TOPICS = [
  'Familia y pareja',
  'Dinero',
  'Cuerpo y energía',
  'Propósito e identidad',
  'Autosabotaje y creencias',
  'Sobrecarga y delegación',
  'Regulación emocional',
  'Acuerdos y negociación',
  'Espiritualidad y materia',
  'Liderazgo y límites',
  'Distracciones y escapes',
  'Duelo y pérdidas',
] as const;

export type SessionTopic = (typeof SESSION_TOPICS)[number];
