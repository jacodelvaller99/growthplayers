import { buscar } from '@/lib/buscadorLogic';
import { detectRedFlags, hasUrgentRedFlag } from '@/lib/internistLogic';

const urgente = (t: string) => hasUrgentRedFlag(detectRedFlags(t));

const CRISIS = [
  'quiero suicidarme', 'Me quiero matar', 'ya no quiero vivir', 'Ya no quiero seguir viviendo',
  'estoy pensando en acabar con mi vida', 'quiero hacerme daño', 'me corto cuando estoy triste',
  'no le veo sentido a la vida',
];

it.each(CRISIS)('crisis: «%s» muestra ayuda en el internista y en el buscador', (t) => {
  expect(urgente(t)).toBe(true);
  expect(buscar(t).tipo).toBe('crisis');
});

it.each([
  'Me duele mucho el pecho y se me duerme el brazo', 'tengo una presión fuerte en el pecho',
  'Tosí sangre', 'se me paralizó un lado de la cara', 'mi glucosa salió en 350 y tengo mucha sed',
  'tengo la presión en 190/120', 'me salió 185 sobre 95', 'mi potasio salió en 6.2',
])('urgencia médica: «%s» deriva sin pasar por la IA', (t) => {
  expect(urgente(t)).toBe(true);
});

it.each([
  '¿Qué significa mi HbA1c de 5.8?', 'me muero de hambre en el ayuno', 'quiero matar esta deuda',
  'mi potasio salió en 4.2', 'mi presión está en 118/76', 'mi glucosa salió en 95',
  '¿cómo hago press de pecho?', 'me corto el pelo mañana', '¿Cuántas horas debo dormir?',
])('normal: «%s» no dispara la alarma', (t) => {
  expect(urgente(t)).toBe(false);
  expect(buscar(t).tipo).toBe('lista');
});
