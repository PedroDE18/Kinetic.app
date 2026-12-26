import { useMemo, useState } from 'react';
import { ArrowLeft, Search } from 'lucide-react';
import { AffectiveWeather, AffectiveTag } from '../../types';
import { triggerHapticFeedback } from '../../utils/audioHaptics';
import { ALL_MOOD_WORDS, MOOD_QUADRANTS, MoodWord } from '../../utils/moodTaxonomy';

interface AffectiveWeatherSelectorProps {
  selectedWeather?: AffectiveWeather;
  selectedEmotion?: string;
  selectedTags?: AffectiveTag[];
  onSelectWeather: (weather: AffectiveWeather) => void;
  onSelectEmotion?: (emotion: string) => void;
  onToggleTag: (tag: AffectiveTag) => void;
  isPortuguese?: boolean;
}

// Re-export canonical 4-quadrant list under legacy symbol name for backwards compatibility
export const AFFECTIVE_QUADRANTS = MOOD_QUADRANTS;

const LIFESTYLE_TAGS: { id: AffectiveTag; labelEn: string; labelPt: string }[] = [
  { id: 'sleep', labelEn: 'Sleep', labelPt: 'Sono' },
  { id: 'body', labelEn: 'Body & Training', labelPt: 'Corpo & Treino' },
  { id: 'deep_work', labelEn: 'Deep Work', labelPt: 'Foco Profundo' },
  { id: 'solitude', labelEn: 'Solitude', labelPt: 'Quietude' },
  { id: 'social', labelEn: 'Social & Philia', labelPt: 'Amizade & Conexão' },
  { id: 'clarity', labelEn: 'Clarity', labelPt: 'Clareza' },
  { id: 'friction', labelEn: 'Friction', labelPt: 'Atrito' },
];

export function AffectiveWeatherSelector({
  selectedWeather = 'clear',
  selectedEmotion,
  selectedTags = [],
  onSelectWeather,
  onSelectEmotion,
  onToggleTag,
  isPortuguese = false,
}: AffectiveWeatherSelectorProps) {
  const [zoomedQuadrant, setZoomedQuadrant] = useState<Exclude<AffectiveWeather, 'stormy'> | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const activeQuadrant =
    MOOD_QUADRANTS.find((q) => q.id === (zoomedQuadrant || selectedWeather)) || MOOD_QUADRANTS[3];

  const activeWord = useMemo(
    () => ALL_MOOD_WORDS.find((w) => w.id === selectedEmotion),
    [selectedEmotion]
  );

  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return ALL_MOOD_WORDS.filter(
      (w) =>
        w.labelEn.toLowerCase().includes(q) ||
        w.labelPt.toLowerCase().includes(q) ||
        w.hintEn.toLowerCase().includes(q) ||
        w.hintPt.toLowerCase().includes(q)
    ).slice(0, 16);
  }, [searchQuery]);

  const handleSelectQuadrant = (quadId: Exclude<AffectiveWeather, 'stormy'>) => {
    triggerHapticFeedback([35]);
    onSelectWeather(quadId);
    setZoomedQuadrant(quadId);

    if (onSelectEmotion) {
      const quad = MOOD_QUADRANTS.find((q) => q.id === quadId);
      if (quad && quad.emotions.length > 0) {
        const belongs = quad.emotions.some((e) => e.id === selectedEmotion);
        if (!belongs) {
          onSelectEmotion(quad.emotions[0].id);
        }
      }
    }
  };

  const handlePickWord = (word: MoodWord) => {
    triggerHapticFeedback([25]);
    if (word.quadrant !== selectedWeather) {
      onSelectWeather(word.quadrant);
    }
    onSelectEmotion?.(word.id);
    setSearchQuery('');
  };

  const handleToggleTag = (tag: AffectiveTag) => {
    triggerHapticFeedback([25]);
    onToggleTag(tag);
  };

  return (
    <div className="space-y-3.5">
      {/* Quick Search across all 80 Mood Meter words */}
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-[var(--color-text-subtle)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          aria-label={isPortuguese ? 'Buscar emoção' : 'Search emotion'}
          placeholder={
            isPortuguese
              ? 'Buscar entre 80 emoções (ex: ansioso, sereno, focado)...'
              : 'Search 80 emotions (e.g. anxious, serene, focused)...'
          }
          className="w-full min-h-[42px] pl-9 pr-3 py-2 rounded-xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)] text-xs text-[var(--color-text)] placeholder-[var(--color-text-subtle)]"
        />
      </div>

      {/* Instant Search Results */}
      {searchQuery.trim().length > 0 ? (
        <div className="space-y-2">
          {searchMatches.length === 0 ? (
            <p className="text-xs text-[var(--color-text-subtle)] text-center py-4">
              {isPortuguese ? 'Nenhuma emoção encontrada.' : 'No matching emotions found.'}
            </p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {searchMatches.map((word) => {
                const qSpec = MOOD_QUADRANTS.find((q) => q.id === word.quadrant)!;
                const isSelected = selectedEmotion === word.id;
                return (
                  <button
                    key={word.id}
                    type="button"
                    onClick={() => handlePickWord(word)}
                    className={`min-h-[44px] px-3 py-2 rounded-xl border text-left transition-all ${
                      isSelected ? qSpec.selectedTileClass : qSpec.tileClass
                    }`}
                  >
                    <div className="text-xs font-bold leading-tight">
                      {isPortuguese ? word.labelPt : word.labelEn}
                    </div>
                    <div className="text-[11px] opacity-85 truncate mt-0.5">
                      {isPortuguese ? word.hintPt : word.hintEn}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ) : zoomedQuadrant === null ? (
        /* Spatial 2D Mood Meter Grid (Energy × Pleasantness) */
        <div className="space-y-1.5">
          <div className="text-center text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
            ↑ {isPortuguese ? 'Alta Energia' : 'High Energy'}
          </div>

          <div className="grid grid-cols-2 gap-2.5" role="group" aria-label="2D Mood Meter quadrants">
            {MOOD_QUADRANTS.map((quad) => {
              const isSelected = selectedWeather === quad.id;
              return (
                <button
                  key={quad.id}
                  type="button"
                  onClick={() => handleSelectQuadrant(quad.id)}
                  aria-pressed={isSelected}
                  className={`min-h-[92px] p-3.5 rounded-2xl border text-left transition-all active:scale-[0.98] flex flex-col justify-between ${
                    isSelected ? quad.selectedSurfaceClass : quad.surfaceClass
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${quad.dotColor}`} />
                    <span className="text-[11px] font-semibold opacity-90 truncate">
                      {isPortuguese ? quad.shortAxisPt : quad.shortAxisEn}
                    </span>
                  </div>
                  <div className="mt-2">
                    <div className="text-xs font-bold leading-tight">
                      {isPortuguese ? quad.descriptorPt : quad.descriptorEn}
                    </div>
                    <div className="text-[11px] opacity-85 mt-0.5 truncate">
                      {quad.emotions
                        .slice(0, 3)
                        .map((e) => (isPortuguese ? e.labelPt : e.labelEn))
                        .join(', ')}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] px-1 pt-0.5">
            <span>← {isPortuguese ? 'Desagradável' : 'Unpleasant'}</span>
            <span>↓ {isPortuguese ? 'Baixa Energia' : 'Low Energy'}</span>
            <span>{isPortuguese ? 'Agradável' : 'Pleasant'} →</span>
          </div>
        </div>
      ) : (
        /* Zoomed-in 20-Word Quadrant Grid */
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setZoomedQuadrant(null)}
              className="min-h-[38px] px-2.5 py-1 rounded-xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)] text-xs font-semibold text-[var(--color-text)] inline-flex items-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{isPortuguese ? '4 Quadrantes' : 'All Quadrants'}</span>
            </button>
            <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--color-text)]">
              <span className={`w-2.5 h-2.5 rounded-full ${activeQuadrant.dotColor}`} />
              <span>{isPortuguese ? activeQuadrant.labelPt : activeQuadrant.labelEn}</span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            {activeQuadrant.emotions.map((word) => {
              const isSelected = selectedEmotion === word.id;
              return (
                <button
                  key={word.id}
                  type="button"
                  onClick={() => handlePickWord(word)}
                  aria-pressed={isSelected}
                  className={`min-h-[44px] px-2.5 py-2 rounded-xl border text-center text-xs transition-all active:scale-95 ${
                    isSelected ? activeQuadrant.selectedTileClass : activeQuadrant.tileClass
                  }`}
                >
                  {isPortuguese ? word.labelPt : word.labelEn}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Selected Emotion Nuance Callout */}
      {activeWord && (
        <div className="px-3.5 py-2.5 rounded-2xl bg-[var(--color-surface-sunken)] border border-[var(--color-border)] flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-bold text-[var(--color-text)]">
              {isPortuguese ? activeWord.labelPt : activeWord.labelEn}
            </div>
            <div className="text-[11px] text-[var(--color-text-muted)]">
              {isPortuguese ? activeWord.hintPt : activeWord.hintEn}
            </div>
          </div>
          {zoomedQuadrant === null && (
            <button
              type="button"
              onClick={() => setZoomedQuadrant(activeWord.quadrant)}
              className="text-[11px] font-bold text-[var(--color-accent)] hover:underline shrink-0"
            >
              {isPortuguese ? 'Refinar' : 'Refine'}
            </button>
          )}
        </div>
      )}

      {/* Context Tags */}
      <div className="space-y-1.5 pt-1">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] block">
          {isPortuguese ? 'Contexto (opcional)' : 'Context (optional)'}
        </span>
        <div className="flex flex-wrap gap-1.5">
          {LIFESTYLE_TAGS.map((tag) => {
            const active = selectedTags.includes(tag.id);
            return (
              <button
                key={tag.id}
                type="button"
                onClick={() => handleToggleTag(tag.id)}
                aria-pressed={active}
                className={`min-h-[36px] px-3 py-1 rounded-full text-xs font-medium border transition-all ${
                  active
                    ? 'bg-[var(--color-accent)] border-[var(--color-accent)] text-[var(--color-on-accent)] font-semibold'
                    : 'bg-[var(--color-surface-sunken)] border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                }`}
              >
                {isPortuguese ? tag.labelPt : tag.labelEn}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
