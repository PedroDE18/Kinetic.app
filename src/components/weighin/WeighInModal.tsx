import React, { useState } from 'react';
import { X, Check } from 'lucide-react';
import { useFitness } from '../../context/FitnessContext';
import { convertKgToLb, convertLbToKg, getLocalDateString } from '../../utils/engine';
import { parseNumericInput, numericInputError } from '../../utils/parseNutrition';
import { useBodyScrollLock } from '../../utils/useBodyScrollLock';

interface WeighInModalProps {
  onClose: () => void;
}

export function WeighInModal({ onClose }: WeighInModalProps) {
  useBodyScrollLock(true);
  const { state, addWeightRecord } = useFitness();
  const { profile, weights } = state;
  const isImperial = profile.unitSystem === 'imperial';

  const latestRec = weights[weights.length - 1];
  const initialWeight = latestRec
    ? isImperial
      ? convertKgToLb(latestRec.weightKg).toString()
      : latestRec.weightKg.toString()
    : '82.5';

  const [entryDate, setEntryDate] = useState(getLocalDateString());
  const [weightInput, setWeightInput] = useState(initialWeight);
  const [waistInput, setWaistInput] = useState(latestRec?.waistCm ? latestRec.waistCm.toString() : '');
  const [bodyFatInput, setBodyFatInput] = useState(
    latestRec?.bodyFatPct ? latestRec.bodyFatPct.toString() : ''
  );
  const [notesInput, setNotesInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const weightBounds = { min: isImperial ? 44 : 20, max: isImperial ? 770 : 350 };
    const weightRes = parseNumericInput(weightInput, weightBounds);
    if (weightRes.value === undefined) {
      setErrorMsg(`Weight: ${numericInputError(weightInput, weightBounds) || 'Invalid weight.'}`);
      return;
    }

    let finalWaistCm: number | undefined;
    if (waistInput.trim()) {
      const waistBounds = { min: 30, max: 250 };
      const waistRes = parseNumericInput(waistInput, waistBounds);
      if (waistRes.value === undefined) {
        setErrorMsg(`Waist: ${numericInputError(waistInput, waistBounds) || 'Invalid waist.'}`);
        return;
      }
      finalWaistCm = waistRes.value;
    }

    let finalBf: number | undefined;
    if (bodyFatInput.trim()) {
      const bfBounds = { min: 2, max: 70 };
      const bfRes = parseNumericInput(bodyFatInput, bfBounds);
      if (bfRes.value === undefined) {
        setErrorMsg(`Body fat %: ${numericInputError(bodyFatInput, bfBounds) || 'Invalid body fat %.'}`);
        return;
      }
      finalBf = bfRes.value;
    }

    setErrorMsg(null);
    const finalWeightKg = isImperial ? convertLbToKg(weightRes.value) : weightRes.value;

    addWeightRecord({
      date: entryDate,
      weightKg: Number(finalWeightKg.toFixed(2)),
      waistCm: finalWaistCm,
      bodyFatPct: finalBf,
      notes: notesInput.trim() || undefined,
    });

    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in">
      <div className="bg-[var(--color-bg-elevated)] border border-[var(--color-border)] rounded-3xl max-w-sm w-full p-6 space-y-4 shadow-2xl">
        <div className="flex justify-between items-center">
          <div>
            <h3 className="font-bold text-[var(--color-text)] text-base">Record Weigh-In</h3>
            <span className="text-xs text-[var(--color-text-muted)]">
              {new Date().toLocaleDateString(undefined, {
                weekday: 'short',
                month: 'short',
                day: 'numeric',
              })}
            </span>
          </div>
          <button
            onClick={onClose}
            aria-label="Close weigh-in"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-3.5">
          {/* Date Selector */}
          <div>
            <label className="text-[11px] font-semibold text-[var(--color-text-muted)] block mb-1">
              Weigh-in Date
            </label>
            <input
              type="date"
              value={entryDate}
              onChange={(e) => setEntryDate(e.target.value)}
              className="min-h-[44px] w-full bg-[var(--color-surface-sunken)] border border-[var(--color-border)] rounded-xl px-3 py-2 text-xs font-semibold text-[var(--color-text)] focus:outline-none focus:border-[var(--color-accent)]"
            />
          </div>

          {/* Main Weight Field */}
          <div>
            <label className="text-xs font-semibold text-[var(--color-text-muted)] block mb-1">
              Scale Weight ({isImperial ? 'lb' : 'kg'}) *
            </label>
            <input
              type="text"
              inputMode="decimal"
              required
              value={weightInput}
              onChange={(e) => setWeightInput(e.target.value)}
              className="min-h-[50px] w-full bg-[var(--color-surface-sunken)] border border-[var(--color-border)] rounded-2xl text-center text-2xl font-black text-[var(--color-text)] focus:outline-none focus:border-[var(--color-accent)]"
            />
          </div>

          {/* Waist Circumference */}
          <div>
            <label className="text-xs text-[var(--color-text-muted)] block mb-1">
              Waist Circumference (cm - optional)
            </label>
            <input
              type="text"
              inputMode="decimal"
              placeholder="e.g. 84.5"
              value={waistInput}
              onChange={(e) => setWaistInput(e.target.value)}
              className="min-h-[44px] w-full bg-[var(--color-surface-sunken)] border border-[var(--color-border)] rounded-xl px-3 py-2 text-center text-sm font-semibold text-[var(--color-text)] focus:outline-none focus:border-[var(--color-accent)]"
            />
          </div>

          {/* Body Fat % */}
          <div>
            <label className="text-xs text-[var(--color-text-muted)] block mb-1">Body Fat % (optional)</label>
            <input
              type="text"
              inputMode="decimal"
              placeholder="e.g. 15.2"
              value={bodyFatInput}
              onChange={(e) => setBodyFatInput(e.target.value)}
              className="min-h-[44px] w-full bg-[var(--color-surface-sunken)] border border-[var(--color-border)] rounded-xl px-3 py-2 text-center text-sm font-semibold text-[var(--color-text)] focus:outline-none focus:border-[var(--color-accent)]"
            />
          </div>

          {/* Notes */}
          <div>
            <label className="text-xs text-[var(--color-text-muted)] block mb-1">Weigh-in Notes (optional)</label>
            <input
              type="text"
              placeholder="e.g. Ate late, heavy training day, sore"
              value={notesInput}
              onChange={(e) => setNotesInput(e.target.value)}
              className="min-h-[44px] w-full bg-[var(--color-surface-sunken)] border border-[var(--color-border)] rounded-xl px-3 py-2 text-xs text-[var(--color-text)] focus:outline-none focus:border-[var(--color-accent)]"
            />
          </div>

          {errorMsg && (
            <p className="text-[11px] font-medium text-[var(--color-danger)] text-center">{errorMsg}</p>
          )}

          <div className="grid grid-cols-2 gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] py-2.5 bg-[var(--color-surface-raised)] hover:bg-[var(--color-surface-raised)] text-[var(--color-text-muted)] font-semibold rounded-xl text-xs active:scale-95 transition-all"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] py-2.5 bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] text-[var(--color-on-accent)] font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 active:scale-95 transition-all shadow-sm"
            >
              <Check className="w-4 h-4 stroke-[3]" />
              <span>Save Weigh-in</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
