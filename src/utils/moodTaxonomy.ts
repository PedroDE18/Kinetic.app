import { AffectiveWeather } from '../types';

export interface MoodWord {
  id: string;
  labelEn: string;
  labelPt: string;
  hintEn: string;
  hintPt: string;
  quadrant: Exclude<AffectiveWeather, 'stormy'>;
  /** 1 (very unpleasant) .. 5 (very pleasant) */
  pleasantness: number;
  /** 1 (very low energy) .. 5 (very high energy) */
  energy: number;
}

export interface MoodQuadrantSpec {
  id: Exclude<AffectiveWeather, 'stormy'>;
  labelEn: string;
  labelPt: string;
  descriptorEn: string;
  descriptorPt: string;
  shortAxisEn: string;
  shortAxisPt: string;
  /** Position on 2D Mood Meter: top-left = turbulent (red), top-right = radiant (yellow), bottom-left = overcast (blue), bottom-right = clear (green) */
  gridOrder: 0 | 1 | 2 | 3;
  /** Editorial surface tokens with >= 4.5:1 contrast in dark & light themes */
  surfaceClass: string;
  selectedSurfaceClass: string;
  tileClass: string;
  selectedTileClass: string;
  dotColor: string;
  accentHex: string;
  emotions: MoodWord[];
}

function makeWord(
  quadrant: Exclude<AffectiveWeather, 'stormy'>,
  id: string,
  labelEn: string,
  labelPt: string,
  hintEn: string,
  hintPt: string,
  pleasantness: number,
  energy: number
): MoodWord {
  return { id, labelEn, labelPt, hintEn, hintPt, quadrant, pleasantness, energy };
}

const RED_WORDS: MoodWord[] = [
  makeWord('turbulent', 'enraged', 'Enraged', 'Enfurecido', 'Intense anger hard to contain', 'Raiva intensa difícil de conter', 1.0, 5.0),
  makeWord('turbulent', 'panicked', 'Panicked', 'Em Pânico', 'Sudden overwhelming fear', 'Medo súbito e avassalador', 1.1, 4.9),
  makeWord('turbulent', 'stressed', 'Stressed', 'Estressado', 'Strained by heavy demands', 'Sobrecarregado por exigências', 1.5, 4.6),
  makeWord('turbulent', 'anxious', 'Anxious', 'Ansioso', 'Worried about what may happen', 'Preocupado com o que pode ocorrer', 1.7, 4.4),
  makeWord('turbulent', 'overwhelmed', 'Overwhelmed', 'Sobrecarregado', 'More than feels manageable', 'Mais do que parece gerenciável', 1.3, 4.5),
  makeWord('turbulent', 'furious', 'Furious', 'Furioso', 'Strong burning anger', 'Raiva forte e ardente', 1.1, 4.7),
  makeWord('turbulent', 'frightened', 'Frightened', 'Apreensivo', 'Alert to perceived threat', 'Em alerta diante de ameaça', 1.3, 4.3),
  makeWord('turbulent', 'angry', 'Angry', 'Com Raiva', 'Strong displeasure or hostility', 'Forte desgosto ou hostilidade', 1.4, 4.3),
  makeWord('turbulent', 'frustrated', 'Frustrated', 'Frustrado', 'Blocked from a desired goal', 'Impedido de atingir um objetivo', 1.7, 4.0),
  makeWord('turbulent', 'tense', 'Tense', 'Tenso', 'Tight in body and mind', 'Rígido no corpo e na mente', 1.9, 4.1),
  makeWord('turbulent', 'annoyed', 'Annoyed', 'Irritado', 'Mildly bothered by friction', 'Incomodado por algum atrito', 2.2, 3.6),
  makeWord('turbulent', 'jittery', 'Jittery', 'Inquieto', 'Nervous physical restlessness', 'Agitação física nervosa', 2.1, 4.2),
  makeWord('turbulent', 'pressured', 'Pressured', 'Pressionado', 'Pushed by tight expectations', 'Empurrado por expectativas', 2.0, 3.9),
  makeWord('turbulent', 'irritated', 'Irritated', 'Aborrecido', 'Impatient and on edge', 'Impaciente e à flor da pele', 1.8, 3.8),
  makeWord('turbulent', 'alarmed', 'Alarmed', 'Alarmado', 'Startled into high vigilance', 'Em súbita vigilância', 1.6, 4.6),
  makeWord('turbulent', 'uneasy', 'Uneasy', 'Desconfortável', 'Subtle sense something is off', 'Sensação sutil de incômodo', 2.3, 3.3),
  makeWord('turbulent', 'restless', 'Restless', 'Agitado', 'Unable to settle or stay still', 'Sem conseguir sossegar', 2.2, 3.7),
  makeWord('turbulent', 'nervous', 'Nervous', 'Nervoso', 'Apprehensive before an event', 'Apreensivo antes de algo', 1.9, 4.0),
  makeWord('turbulent', 'troubled', 'Troubled', 'Perturbado', 'Weighed down by active worry', 'Incomodado por preocupação ativa', 1.8, 3.4),
  makeWord('turbulent', 'shocked', 'Shocked', 'Chocado', 'Caught completely off guard', 'Pego totalmente de surpresa', 1.5, 4.8),
];

const YELLOW_WORDS: MoodWord[] = [
  makeWord('radiant', 'ecstatic', 'Ecstatic', 'Extasiado', 'Peak elation and vitality', 'Euforia e vitalidade máximas', 5.0, 5.0),
  makeWord('radiant', 'inspired', 'Inspired', 'Inspirado', 'Lit up by a compelling idea', 'Movido por uma ideia viva', 4.7, 4.6),
  makeWord('radiant', 'energized', 'Energized', 'Energizado', 'Full of lively momentum', 'Cheio de vigor e impulso', 4.4, 4.8),
  makeWord('radiant', 'excited', 'Excited', 'Entusiasmado', 'Eagerly looking forward', 'Animado pelo que vem aí', 4.6, 4.7),
  makeWord('radiant', 'joyful', 'Joyful', 'Alegre', 'Bright, open happiness', 'Felicidade leve e aberta', 4.9, 4.4),
  makeWord('radiant', 'motivated', 'Motivated', 'Motivado', 'Driven to act with purpose', 'Impulsionado a agir com propósito', 4.3, 4.4),
  makeWord('radiant', 'confident', 'Confident', 'Confiante', 'Steady trust in your ability', 'Confiança firme na capacidade', 4.5, 4.0),
  makeWord('radiant', 'proud', 'Proud', 'Orgulhoso', 'Pleased by earned effort', 'Satisfeito pelo esforço cumprido', 4.6, 3.9),
  makeWord('radiant', 'optimistic', 'Optimistic', 'Otimista', 'Expecting a good outcome', 'Esperando um bom resultado', 4.5, 3.8),
  makeWord('radiant', 'grateful', 'Grateful', 'Grato', 'Appreciating what is present', 'Valorizando o que está presente', 4.7, 3.4),
  makeWord('radiant', 'focused', 'Focused', 'Focado', 'Clear, locked-in attention', 'Atenção limpa e direcionada', 4.1, 3.8),
  makeWord('radiant', 'playful', 'Playful', 'Leve', 'Lighthearted and spontaneous', 'Espontâneo e bem-humorado', 4.4, 4.2),
  makeWord('radiant', 'curious', 'Curious', 'Curioso', 'Open and eager to explore', 'Aberto para explorar e aprender', 4.0, 3.9),
  makeWord('radiant', 'thrilled', 'Thrilled', 'Vibrante', 'Strong rush of delight', 'Forte onda de entusiasmo', 4.8, 4.8),
  makeWord('radiant', 'determined', 'Determined', 'Determinado', 'Firm resolve toward a goal', 'Resolução firme em direção à meta', 4.2, 4.3),
  makeWord('radiant', 'hopeful', 'Hopeful', 'Esperançoso', 'Trusting things can improve', 'Confiando que pode melhorar', 4.2, 3.5),
  makeWord('radiant', 'happy', 'Happy', 'Feliz', 'Warm general gladness', 'Contentamento aberto e vivo', 4.7, 4.1),
  makeWord('radiant', 'upbeat', 'Upbeat', 'Animado', 'Buoyant positive momentum', 'Ritmo positivo e leve', 4.3, 4.1),
  makeWord('radiant', 'alive', 'Alive', 'Vivo', 'Vividly present and awake', 'Vividamente presente e desperto', 4.6, 4.5),
  makeWord('radiant', 'amused', 'Amused', 'Divertido', 'Entertained and smiling', 'Achando graça do momento', 4.1, 3.6),
];

const BLUE_WORDS: MoodWord[] = [
  makeWord('overcast', 'burned_out', 'Burned Out', 'Esgotado', 'Deeply depleted by sustained load', 'Profundamente exaurido por esforço contínuo', 1.2, 1.1),
  makeWord('overcast', 'exhausted', 'Exhausted', 'Exausto', 'Running on empty physically', 'Sem reserva física ou mental', 1.5, 1.0),
  makeWord('overcast', 'hopeless', 'Hopeless', 'Sem Esperança', 'Hard to see a way forward', 'Difícil enxergar saída agora', 1.0, 1.3),
  makeWord('overcast', 'lonely', 'Lonely', 'Solitário', 'Feeling disconnected from others', 'Sentindo falta de conexão', 1.4, 1.6),
  makeWord('overcast', 'sad', 'Sad', 'Triste', 'Heavy ache of loss or sorrow', 'Peso de tristeza ou perda', 1.4, 1.7),
  makeWord('overcast', 'fatigued', 'Fatigued', 'Cansado', 'Low physical & mental stamina', 'Baixa energia física e mental', 2.0, 1.4),
  makeWord('overcast', 'drained', 'Drained', 'Drenado', 'Sapped of energy and drive', 'Sugado de energia e ânimo', 1.7, 1.3),
  makeWord('overcast', 'disappointed', 'Disappointed', 'Decepcionado', 'Reality fell short of hope', 'O resultado ficou aquém do esperado', 1.7, 2.0),
  makeWord('overcast', 'down', 'Down', 'Para Baixo', 'Subdued, heavy spirits', 'Ânimo baixo e pesado', 1.8, 1.8),
  makeWord('overcast', 'discouraged', 'Discouraged', 'Desanimado', 'Losing momentum after setback', 'Perdendo embalo após contratempo', 1.6, 1.9),
  makeWord('overcast', 'bored', 'Bored', 'Entediado', 'Under-stimulated and flat', 'Pouco estimulado e monótono', 2.3, 1.7),
  makeWord('overcast', 'sluggish', 'Sluggish', 'Lento', 'Moving through mental fog', 'Movendo-se em névoa mental', 2.1, 1.5),
  makeWord('overcast', 'gloomy', 'Gloomy', 'Sombrio', 'Clouded outlook', 'Perspectiva nublada', 1.6, 1.6),
  makeWord('overcast', 'tired', 'Tired', 'Sonolento', 'In need of sleep and recovery', 'Precisando de sono e recuperação', 2.2, 1.2),
  makeWord('overcast', 'numb', 'Numb', 'Entorpecido', 'Muted emotional responsiveness', 'Sensibilidade emocional anestesiada', 1.5, 1.4),
  makeWord('overcast', 'apathetic', 'Apathetic', 'Apático', 'Detached, lacking care or pull', 'Distante, sem tração', 1.9, 1.3),
  makeWord('overcast', 'glum', 'Glum', 'Cabisbaixo', 'Quietly dejected', 'Quietamente abatido', 1.8, 1.9),
  makeWord('overcast', 'pessimistic', 'Pessimistic', 'Pessimista', 'Expecting things to go poorly', 'Esperando o pior cenário', 1.6, 2.2),
  makeWord('overcast', 'flat', 'Flat', 'Apagado', 'Neither sharp pain nor joy', 'Sem brilho nem tração', 2.2, 1.8),
  makeWord('overcast', 'disheartened', 'Disheartened', 'Desencorajado', 'Spirit dampened by friction', 'Ânimo esfriado por obstáculos', 1.5, 1.8),
];

const GREEN_WORDS: MoodWord[] = [
  makeWord('clear', 'calm', 'Calm', 'Calmo', 'Quiet mind, steady breath', 'Mente quieta, respiração firme', 4.3, 2.1),
  makeWord('clear', 'peaceful', 'Peaceful', 'Em Paz', 'Free from inner friction', 'Livre de atrito interno', 4.7, 1.8),
  makeWord('clear', 'serene', 'Serene', 'Sereno', 'Clear, untroubled stillness', 'Quietude clara e imperturbável', 4.8, 1.6),
  makeWord('clear', 'content', 'Content', 'Contente', 'Enough just as things are', 'Satisfeito com o momento presente', 4.5, 2.2),
  makeWord('clear', 'balanced', 'Balanced', 'Equilibrado', 'Centered and well-proportioned', 'Centrado e em boa medida', 4.4, 2.5),
  makeWord('clear', 'rested', 'Rested', 'Descansado', 'Recovered and unhurried', 'Recuperado e sem pressa', 4.3, 1.7),
  makeWord('clear', 'relaxed', 'Relaxed', 'Relaxado', 'Soft shoulders, ease of mind', 'Corpo solto e mente leve', 4.4, 1.8),
  makeWord('clear', 'grounded', 'Grounded', 'Centrado', 'Anchored in the present', 'Ancorado no aqui e agora', 4.5, 2.4),
  makeWord('clear', 'thoughtful', 'Thoughtful', 'Pensativo', 'Reflective and deliberate', 'Reflexivo e deliberado', 3.9, 2.3),
  makeWord('clear', 'satisfied', 'Satisfied', 'Satisfeito', 'Quiet reward of work done', 'Sensação boa de dever cumprido', 4.4, 2.4),
  makeWord('clear', 'relieved', 'Relieved', 'Aliviado', 'Tension released after strain', 'Tensão dissolvida após esforço', 4.2, 2.0),
  makeWord('clear', 'secure', 'Secure', 'Seguro', 'Safe and steady footing', 'Base firme e protegida', 4.3, 2.0),
  makeWord('clear', 'at_ease', 'At Ease', 'À Vontade', 'Comfortable in your own skin', 'Confortável consigo mesmo', 4.5, 2.1),
  makeWord('clear', 'mellow', 'Mellow', 'Tranquilo', 'Soft, unhurried warmth', 'Ritmo suave e desacelerado', 4.1, 1.6),
  makeWord('clear', 'composed', 'Composed', 'Composto', 'Self-possessed under load', 'Senhor de si sob pressão', 4.2, 2.6),
  makeWord('clear', 'fulfilled', 'Fulfilled', 'Realizado', 'Aligned with personal values', 'Alinhado aos próprios valores', 4.8, 2.5),
  makeWord('clear', 'cozy', 'Cozy', 'Acolhido', 'Warm comfort and shelter', 'Conforto calmo e aconchego', 4.4, 1.5),
  makeWord('clear', 'chill', 'Chill', 'De Boa', 'Unbothered and easygoing', 'Despreocupado e leve', 4.0, 1.9),
  makeWord('clear', 'safe', 'Safe', 'Protegido', 'Sheltered from threat', 'Livre de ameaças', 4.2, 1.7),
  makeWord('clear', 'sleepy', 'Sleepy', 'Aconchegado', 'Pleasantly ready for rest', 'Agradavelmente pronto para dormir', 3.7, 1.1),
];

/**
 * Spatial 2D Mood Meter order (row-major 2x2):
 * [0] Top-Left: High Energy / Unpleasant (Red — turbulent)
 * [1] Top-Right: High Energy / Pleasant (Yellow — radiant)
 * [2] Bottom-Left: Low Energy / Unpleasant (Blue — overcast)
 * [3] Bottom-Right: Low Energy / Pleasant (Green — clear)
 */
export const MOOD_QUADRANTS: MoodQuadrantSpec[] = [
  {
    id: 'turbulent',
    gridOrder: 0,
    labelEn: 'High Energy · Unpleasant',
    labelPt: 'Alta Energia · Desagradável',
    descriptorEn: 'Stressed & Restless',
    descriptorPt: 'Tenso & Agitado',
    shortAxisEn: 'High · Unpleasant',
    shortAxisPt: 'Alta · Desagradável',
    surfaceClass: 'border-rose-500/35 bg-rose-500/10 hover:border-rose-500/60 text-[var(--color-text)]',
    selectedSurfaceClass: 'border-rose-500 bg-rose-500/20 ring-1 ring-rose-500/40 text-[var(--color-text)]',
    tileClass: 'border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-[var(--color-text)]',
    selectedTileClass: 'border-rose-600 bg-rose-600 text-white font-bold shadow-xs',
    dotColor: 'bg-rose-500',
    accentHex: '#e11d48',
    emotions: RED_WORDS,
  },
  {
    id: 'radiant',
    gridOrder: 1,
    labelEn: 'High Energy · Pleasant',
    labelPt: 'Alta Energia · Agradável',
    descriptorEn: 'Radiant & Energized',
    descriptorPt: 'Radiante & Energizado',
    shortAxisEn: 'High · Pleasant',
    shortAxisPt: 'Alta · Agradável',
    surfaceClass: 'border-amber-500/35 bg-amber-500/10 hover:border-amber-500/60 text-[var(--color-text)]',
    selectedSurfaceClass: 'border-amber-500 bg-amber-500/20 ring-1 ring-amber-500/40 text-[var(--color-text)]',
    tileClass: 'border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 text-[var(--color-text)]',
    selectedTileClass: 'border-amber-500 bg-amber-400 text-zinc-950 font-bold shadow-xs',
    dotColor: 'bg-amber-400',
    accentHex: '#d97706',
    emotions: YELLOW_WORDS,
  },
  {
    id: 'overcast',
    gridOrder: 2,
    labelEn: 'Low Energy · Unpleasant',
    labelPt: 'Baixa Energia · Desagradável',
    descriptorEn: 'Down & Fatigued',
    descriptorPt: 'Baixo & Cansado',
    shortAxisEn: 'Low · Unpleasant',
    shortAxisPt: 'Baixa · Desagradável',
    surfaceClass: 'border-sky-500/35 bg-sky-500/10 hover:border-sky-500/60 text-[var(--color-text)]',
    selectedSurfaceClass: 'border-sky-500 bg-sky-500/20 ring-1 ring-sky-500/40 text-[var(--color-text)]',
    tileClass: 'border-sky-500/30 bg-sky-500/10 hover:bg-sky-500/20 text-[var(--color-text)]',
    selectedTileClass: 'border-sky-600 bg-sky-600 text-white font-bold shadow-xs',
    dotColor: 'bg-sky-500',
    accentHex: '#0284c7',
    emotions: BLUE_WORDS,
  },
  {
    id: 'clear',
    gridOrder: 3,
    labelEn: 'Low Energy · Pleasant',
    labelPt: 'Baixa Energia · Agradável',
    descriptorEn: 'Serene & At Ease',
    descriptorPt: 'Sereno & Em Paz',
    shortAxisEn: 'Low · Pleasant',
    shortAxisPt: 'Baixa · Agradável',
    surfaceClass: 'border-emerald-500/35 bg-emerald-500/10 hover:border-emerald-500/60 text-[var(--color-text)]',
    selectedSurfaceClass: 'border-emerald-500 bg-emerald-500/20 ring-1 ring-emerald-500/40 text-[var(--color-text)]',
    tileClass: 'border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-[var(--color-text)]',
    selectedTileClass: 'border-emerald-600 bg-emerald-600 text-white font-bold shadow-xs',
    dotColor: 'bg-emerald-500',
    accentHex: '#059669',
    emotions: GREEN_WORDS,
  },
];

export const ALL_MOOD_WORDS: MoodWord[] = MOOD_QUADRANTS.flatMap((q) => q.emotions);

const WORD_BY_KEY = new Map<string, MoodWord>();
for (const w of ALL_MOOD_WORDS) {
  WORD_BY_KEY.set(w.id.toLowerCase(), w);
  WORD_BY_KEY.set(w.labelEn.toLowerCase(), w);
  WORD_BY_KEY.set(w.labelPt.toLowerCase(), w);
}

const WEATHER_DEFAULTS: Record<string, { pleasantness: number; energy: number }> = {
  radiant: { pleasantness: 4.6, energy: 4.4 },
  clear: { pleasantness: 4.4, energy: 2.0 },
  overcast: { pleasantness: 1.8, energy: 1.6 },
  turbulent: { pleasantness: 1.7, energy: 4.3 },
  stormy: { pleasantness: 1.2, energy: 4.8 },
  // Legacy emotionalState fallbacks
  centered: { pleasantness: 4.4, energy: 2.4 },
  calm: { pleasantness: 4.3, energy: 2.1 },
  energized: { pleasantness: 4.4, energy: 4.8 },
  anxious: { pleasantness: 1.7, energy: 4.4 },
  scattered: { pleasantness: 2.1, energy: 3.7 },
  fatigued: { pleasantness: 2.0, energy: 1.4 },
};

/**
 * Resolves exact (pleasantness, energy) coordinates in [1..5] for any reflection/mood check-in,
 * preferring specificEmotion word precision and falling back cleanly to affectiveWeather/emotionalState.
 */
export function resolveMoodCoordinates(
  affectiveWeather?: string,
  specificEmotion?: string,
  emotionalState?: string
): { pleasantness: number; energy: number; quadrant: Exclude<AffectiveWeather, 'stormy'> } {
  if (specificEmotion) {
    const matched = WORD_BY_KEY.get(specificEmotion.trim().toLowerCase());
    if (matched) {
      return {
        pleasantness: matched.pleasantness,
        energy: matched.energy,
        quadrant: matched.quadrant,
      };
    }
  }
  const key = (affectiveWeather || emotionalState || 'clear').trim().toLowerCase();
  const coords = WEATHER_DEFAULTS[key] || { pleasantness: 3.0, energy: 3.0 };
  const quadrant: Exclude<AffectiveWeather, 'stormy'> =
    coords.pleasantness >= 3
      ? coords.energy >= 3
        ? 'radiant'
        : 'clear'
      : coords.energy >= 3
      ? 'turbulent'
      : 'overcast';
  return { ...coords, quadrant };
}
