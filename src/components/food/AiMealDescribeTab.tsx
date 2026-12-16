import { useState, useMemo } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  Cpu,
  ExternalLink,
  Key,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useFitness } from '../../context/FitnessContext';
import { LoggedFood, MealType, ParsedAiFoodItem } from '../../types';
import { estimateMealOffline, estimateMealWithAi } from '../../services/aiFoodEstimation';
import { NumericInput } from '../common/NumericInput';

interface AiMealDescribeTabProps {
  selectedMeal: MealType;
  logTimestamp: string;
  onClose: () => void;
}

export function AiMealDescribeTab({ selectedMeal, logTimestamp, onClose }: AiMealDescribeTabProps) {
  const { state, addLoggedFood, updateProfile } = useFitness();
  const [aiMealPrompt, setAiMealPrompt] = useState('greek yogurt with a standard banana and seed mix');
  const [aiIsEstimating, setAiIsEstimating] = useState(false);
  const [aiItemizedParts, setAiItemizedParts] = useState<ParsedAiFoodItem[] | null>(null);
  const [aiEstimationSource, setAiEstimationSource] = useState<'model' | 'offline' | null>(null);
  const [aiEstimationError, setAiEstimationError] = useState<string | null>(null);
  const [apiKeyInput, setApiKeyInput] = useState(state.profile.geminiApiKey || '');
  const [aiBaseUrlInput, setAiBaseUrlInput] = useState(state.profile.aiBaseUrl || '');
  const [aiApiKeyInput, setAiApiKeyInput] = useState(state.profile.aiApiKey || '');
  const [aiModelInput, setAiModelInput] = useState(state.profile.aiModel || '');
  const [showApiKeyConfig, setShowApiKeyConfig] = useState(false);
  const [apiKeySaveMsg, setApiKeySaveMsg] = useState<string | null>(null);

  const hasCustomAi = Boolean((state.profile.aiBaseUrl || aiBaseUrlInput).trim());
  const hasGeminiKey = Boolean((state.profile.geminiApiKey || apiKeyInput).trim());

  const handleSaveApiKey = () => {
    const trimmedGemini = apiKeyInput.trim();
    const trimmedBaseUrl = aiBaseUrlInput.trim();
    const trimmedAiKey = aiApiKeyInput.trim();
    const trimmedModel = aiModelInput.trim();
    updateProfile({
      geminiApiKey: trimmedGemini,
      aiBaseUrl: trimmedBaseUrl || undefined,
      aiApiKey: trimmedAiKey || undefined,
      aiModel: trimmedModel || undefined,
    });
    setApiKeySaveMsg(
      trimmedBaseUrl
        ? 'Custom AI / FreeLLMAPI saved'
        : trimmedGemini
          ? 'Gemini API key saved'
          : 'Switched to offline engine'
    );
    setTimeout(() => setApiKeySaveMsg(null), 3000);
  };

  const handleRunAiEstimation = async () => {
    if (!aiMealPrompt.trim()) return;
    setAiIsEstimating(true);
    setAiEstimationError(null);
    try {
      const activeKey = state.profile.geminiApiKey || apiKeyInput.trim();
      const activeBaseUrl = (state.profile.aiBaseUrl || aiBaseUrlInput).trim();
      const customEndpoint = activeBaseUrl
        ? {
            baseUrl: activeBaseUrl,
            apiKey: (state.profile.aiApiKey || aiApiKeyInput).trim() || undefined,
            model: (state.profile.aiModel || aiModelInput).trim() || undefined,
          }
        : undefined;
      const result = await estimateMealWithAi(aiMealPrompt, activeKey, customEndpoint);
      setAiItemizedParts(result.items);
      setAiEstimationSource(result.source);
      if (result.error) {
        setAiEstimationError(result.error);
      }
    } catch (err: any) {
      const fallback = estimateMealOffline(aiMealPrompt);
      setAiItemizedParts(fallback);
      setAiEstimationSource('offline');
      setAiEstimationError(err?.message || 'Fallback to offline estimation');
    } finally {
      setAiIsEstimating(false);
    }
  };

  const handleUpdateItemizedPart = (index: number, field: keyof ParsedAiFoodItem, value: any) => {
    if (!aiItemizedParts) return;
    const updated = [...aiItemizedParts];
    updated[index] = { ...updated[index], [field]: value };
    setAiItemizedParts(updated);
  };

  const handleRemoveItemizedPart = (index: number) => {
    if (!aiItemizedParts) return;
    setAiItemizedParts(aiItemizedParts.filter((_, i) => i !== index));
  };

  const handleConfirmAllItemizedEntries = () => {
    if (!aiItemizedParts || aiItemizedParts.length === 0) return;

    aiItemizedParts.forEach((part, idx) => {
      const newEntry: LoggedFood = {
        id: `ai-part-logged-${Date.now()}-${idx}`,
        foodId: `f-ai-${idx}`,
        mealType: selectedMeal,
        name: part.name,
        servingCount: part.servingCount,
        servingSize: part.servingSize,
        servingUnit: part.servingUnit,
        calories: Math.round(part.calories * part.servingCount),
        protein: Number((part.protein * part.servingCount).toFixed(1)),
        carbs: Number((part.carbs * part.servingCount).toFixed(1)),
        fat: Number((part.fat * part.servingCount).toFixed(1)),
        loggedAt: logTimestamp,
      };
      addLoggedFood(newEntry);
    });

    onClose();
  };

  const aiTotalNutrients = useMemo(() => {
    if (!aiItemizedParts) return { calories: 0, protein: 0, carbs: 0, fat: 0 };
    return aiItemizedParts.reduce(
      (acc, p) => ({
        calories: acc.calories + Math.round(p.calories * p.servingCount),
        protein: acc.protein + Number((p.protein * p.servingCount).toFixed(1)),
        carbs: acc.carbs + Number((p.carbs * p.servingCount).toFixed(1)),
        fat: acc.fat + Number((p.fat * p.servingCount).toFixed(1)),
      }),
      { calories: 0, protein: 0, carbs: 0, fat: 0 }
    );
  }, [aiItemizedParts]);

  return (
    <div className="space-y-4">
      <div className="p-3 bg-[var(--color-surface-sunken)] border border-[var(--color-border)] rounded-2xl space-y-2">
        <div className="flex items-center justify-between text-xs">
          <div className="flex items-center gap-1.5 font-medium text-[var(--color-text)]">
            <Sparkles className="w-3.5 h-3.5 text-[var(--color-accent)]" />
            <span>
              {hasCustomAi
                ? 'FreeLLMAPI / Custom AI'
                : hasGeminiKey
                  ? 'Gemini 2.5 Flash (Free Tier)'
                  : 'TACO / USDA Offline Heuristics ($0)'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowApiKeyConfig(!showApiKeyConfig)}
            className="text-[11px] text-[var(--color-accent)] font-semibold flex items-center gap-1 hover:underline"
          >
            <Key className="w-3 h-3" />
            <span>{hasCustomAi || hasGeminiKey ? 'Edit AI' : 'Configure AI'}</span>
            {showApiKeyConfig ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
        </div>

        {showApiKeyConfig && (
          <div className="pt-2 border-t border-[var(--color-border)] space-y-2.5">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[11px] font-semibold text-[var(--color-text-muted)]">
                  FreeLLMAPI / OpenAI-Compatible Endpoint:
                </label>
                <button
                  type="button"
                  onClick={() => setAiBaseUrlInput('http://127.0.0.1:3001/v1')}
                  className="text-[10px] font-semibold text-[var(--color-accent)] hover:underline"
                >
                  Use Local (127.0.0.1:3001)
                </button>
              </div>
              <input
                type="url"
                value={aiBaseUrlInput}
                onChange={(e) => setAiBaseUrlInput(e.target.value)}
                placeholder="http://127.0.0.1:3001/v1 or https://your-tunnel/v1"
                className="w-full bg-[var(--color-surface)] border border-[var(--color-border)] rounded-xl px-3 py-1.5 text-xs text-[var(--color-text)] font-mono focus:outline-none focus:border-[var(--color-accent)]"
              />
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="password"
                  value={aiApiKeyInput}
                  onChange={(e) => setAiApiKeyInput(e.target.value)}
                  placeholder="Bearer API key"
                  className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-xl px-3 py-1.5 text-xs text-[var(--color-text)] font-mono focus:outline-none focus:border-[var(--color-accent)]"
                />
                <input
                  type="text"
                  value={aiModelInput}
                  onChange={(e) => setAiModelInput(e.target.value)}
                  placeholder="Model (default: auto)"
                  className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-xl px-3 py-1.5 text-xs text-[var(--color-text)] font-mono focus:outline-none focus:border-[var(--color-accent)]"
                />
              </div>
            </div>

            <div className="space-y-1.5 pt-1 border-t border-[var(--color-border)]/60">
              <label className="text-[11px] font-semibold text-[var(--color-text-muted)] block">
                Google AI Studio Key (Fallback / Mobile HTTPS):
              </label>
              <div className="flex gap-2">
                <input
                  type="password"
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  placeholder="AIzaSy... (leave blank for offline)"
                  className="flex-1 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-xl px-3 py-1.5 text-xs text-[var(--color-text)] font-mono focus:outline-none focus:border-[var(--color-accent)]"
                />
                <button
                  type="button"
                  onClick={handleSaveApiKey}
                  className="px-3 py-1.5 bg-[var(--color-accent)] text-[var(--color-on-accent)] font-bold text-xs rounded-xl active:scale-95 transition-all shadow-xs shrink-0"
                >
                  Save
                </button>
              </div>
            </div>
            {apiKeySaveMsg && (
              <div className="text-[11px] text-[var(--color-success)] font-semibold flex items-center gap-1">
                <Check className="w-3 h-3" />
                <span>{apiKeySaveMsg}</span>
              </div>
            )}
            <p className="text-[10px] text-[var(--color-text-subtle)] leading-relaxed">
              Local <code>127.0.0.1:3001</code> works on desktop; on iPhone (HTTPS), expose FreeLLMAPI via an HTTPS tunnel or use a free{' '}
              <a
                href="https://aistudio.google.com/app/apikey"
                target="_blank"
                rel="noreferrer"
                className="text-[var(--color-accent)] underline inline-flex items-center gap-0.5"
              >
                Google AI Studio key <ExternalLink className="w-2.5 h-2.5" />
              </a>
              .
            </p>
          </div>
        )}
      </div>

      {aiEstimationError && (
        <div className="p-3 bg-[var(--color-surface-raised)] border border-[var(--color-warning)]/40 rounded-2xl text-xs text-[var(--color-text)] flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-[var(--color-warning)] shrink-0 mt-0.5" />
          <div className="space-y-0.5 flex-1">
            <span className="font-semibold text-[var(--color-warning)] block text-[11px]">Notice</span>
            <p className="text-[11px] text-[var(--color-text-muted)] leading-relaxed">{aiEstimationError}</p>
          </div>
        </div>
      )}

      <div>
        <label className="text-xs font-semibold text-[var(--color-text-muted)] block mb-1">
          Describe what you ate (English or Português):
        </label>
        <textarea
          value={aiMealPrompt}
          onChange={(e) => setAiMealPrompt(e.target.value)}
          placeholder="e.g., arroz branco com feijão carioca e bife acebolado, or greek yogurt with banana and seeds"
          className="w-full h-20 bg-[var(--color-surface-sunken)] border border-[var(--color-border)] rounded-xl p-3 text-xs text-[var(--color-text)] focus:outline-none focus:border-[var(--color-accent)] resize-none"
        />
      </div>

      <button
        type="button"
        onClick={handleRunAiEstimation}
        disabled={!aiMealPrompt.trim() || aiIsEstimating}
        className="min-h-[44px] w-full py-2.5 bg-[var(--color-accent)] disabled:opacity-50 hover:bg-[var(--color-accent-hover)] text-[var(--color-on-accent)] font-semibold rounded-xl text-xs flex items-center justify-center gap-2 transition-all shadow-sm"
      >
        {aiIsEstimating ? (
          <span>Estimating ingredients…</span>
        ) : (
          <>
            <Sparkles className="w-4 h-4" />
            <span>Estimate Ingredients with AI</span>
          </>
        )}
      </button>

      {aiItemizedParts && aiItemizedParts.length > 0 && (
        <div className="space-y-3 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-1 text-xs font-bold text-[var(--color-accent)]">
            <div className="flex items-center gap-2">
              <span className="flex items-center gap-1">
                <Check className="w-4 h-4" /> {aiItemizedParts.length} Separate Items
              </span>
              {aiEstimationSource === 'model' ? (
                <span className="px-2 py-0.5 rounded-full text-[10px] bg-[var(--color-info-soft)] text-[var(--color-info)] font-semibold flex items-center gap-1">
                  <Sparkles className="w-2.5 h-2.5" /> {hasCustomAi ? 'FreeLLMAPI / Custom AI' : 'Gemini 2.5 Flash'}
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-full text-[10px] bg-[var(--color-surface-raised)] border border-[var(--color-border)] text-[var(--color-text-muted)] font-semibold flex items-center gap-1">
                  <Cpu className="w-2.5 h-2.5" /> Offline Estimate (Free)
                </span>
              )}
            </div>
            <span className="text-[var(--color-text)] font-extrabold">
              Total: {aiTotalNutrients.calories} kcal ({aiTotalNutrients.protein}g P)
            </span>
          </div>

          <div className="space-y-2.5">
            {aiItemizedParts.map((part, idx) => (
              <div
                key={part.id}
                className="bg-[var(--color-surface-sunken)] p-3 rounded-2xl border border-[var(--color-border)] space-y-2 relative"
              >
                <div className="flex items-start justify-between pr-6">
                  <div>
                    <input
                      type="text"
                      value={part.name}
                      onChange={(e) =>
                        handleUpdateItemizedPart(idx, 'name', e.target.value)
                      }
                      className="bg-transparent font-bold text-xs text-[var(--color-text)] focus:outline-none border-b border-dashed border-[var(--color-border)] pb-0.5"
                    />
                    <div className="text-[10px] text-[var(--color-text-muted)] mt-0.5">
                      {part.servingSize} {part.servingUnit} base portion
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveItemizedPart(idx)}
                    aria-label={`Remove ${part.name}`}
                    className="absolute top-2.5 right-2.5 text-[var(--color-text-subtle)] hover:text-[var(--color-danger)] p-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-4 gap-1.5 text-center text-[10px]">
                  <div className="bg-[var(--color-surface)] p-1 rounded-lg">
                    <span className="text-[var(--color-text-subtle)] block">Cals</span>
                    <NumericInput
                      integer
                      min={0}
                      max={8000}
                      fallback={0}
                      aria-label={`${part.name} calories`}
                      value={part.calories}
                      onCommit={(val) => handleUpdateItemizedPart(idx, 'calories', val)}
                      className="w-full bg-transparent text-center font-bold text-[var(--color-text)] text-xs"
                    />
                  </div>
                  <div className="bg-[var(--color-surface)] p-1 rounded-lg">
                    <span className="text-[var(--color-success)] block">P (g)</span>
                    <NumericInput
                      min={0}
                      max={500}
                      fallback={0}
                      aria-label={`${part.name} protein`}
                      value={part.protein}
                      onCommit={(val) => handleUpdateItemizedPart(idx, 'protein', val)}
                      className="w-full bg-transparent text-center font-bold text-[var(--color-success)] text-xs"
                    />
                  </div>
                  <div className="bg-[var(--color-surface)] p-1 rounded-lg">
                    <span className="text-[var(--color-warning)] block">C (g)</span>
                    <NumericInput
                      min={0}
                      max={1000}
                      fallback={0}
                      aria-label={`${part.name} carbs`}
                      value={part.carbs}
                      onCommit={(val) => handleUpdateItemizedPart(idx, 'carbs', val)}
                      className="w-full bg-transparent text-center font-bold text-[var(--color-warning)] text-xs"
                    />
                  </div>
                  <div className="bg-[var(--color-surface)] p-1 rounded-lg">
                    <span className="text-[var(--color-danger)] block">F (g)</span>
                    <NumericInput
                      min={0}
                      max={500}
                      fallback={0}
                      aria-label={`${part.name} fat`}
                      value={part.fat}
                      onCommit={(val) => handleUpdateItemizedPart(idx, 'fat', val)}
                      className="w-full bg-transparent text-center font-bold text-[var(--color-danger)] text-xs"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>

          <button
            onClick={handleConfirmAllItemizedEntries}
            className="min-h-[48px] w-full py-3 bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] text-[var(--color-on-accent)] font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 active:scale-95 transition-all shadow-sm"
          >
            <Plus className="w-4 h-4 stroke-[3]" />
            <span>Log All {aiItemizedParts.length} Items to {selectedMeal}</span>
          </button>
        </div>
      )}
    </div>
  );
}
