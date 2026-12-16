import { useEffect, useState } from 'react';

interface NumericInputProps {
  value: number;
  onCommit: (val: number) => void;
  fallback?: number;
  min?: number;
  max?: number;
  integer?: boolean;
  className?: string;
  placeholder?: string;
  'aria-label'?: string;
  id?: string;
}

/**
 * Controlled numeric input that keeps a string draft while focused so clearing
 * the field stays empty instead of immediately snapping back to 0 or 1 (preventing "060").
 */
export function NumericInput({
  value,
  onCommit,
  fallback,
  min,
  max,
  integer = false,
  className,
  placeholder,
  'aria-label': ariaLabel,
  id,
}: NumericInputProps) {
  const [draft, setDraft] = useState<string>(() => (Number.isFinite(value) ? String(value) : ''));
  const [isFocused, setIsFocused] = useState(false);

  useEffect(() => {
    if (!isFocused) {
      setDraft(Number.isFinite(value) ? String(value) : '');
    }
  }, [value, isFocused]);

  const clampVal = (n: number): number => {
    let out = integer ? Math.round(n) : n;
    if (min !== undefined) out = Math.max(min, out);
    if (max !== undefined) out = Math.min(max, out);
    return out;
  };

  const handleChange = (raw: string) => {
    setDraft(raw);
    const trimmed = raw.trim().replace(',', '.');
    if (!trimmed || trimmed === '-' || trimmed === '.') return;
    // Wait to commit while user is mid-decimal like "60." or "0."
    if (trimmed.endsWith('.')) return;
    const parsed = Number(trimmed);
    if (Number.isFinite(parsed)) {
      if (min !== undefined && parsed < min) return;
      onCommit(clampVal(parsed));
    }
  };

  const handleBlur = () => {
    setIsFocused(false);
    const trimmed = draft.trim().replace(',', '.');
    const parsed = Number(trimmed);
    if (!trimmed || !Number.isFinite(parsed)) {
      const resolved = clampVal(fallback ?? min ?? 0);
      setDraft(String(resolved));
      onCommit(resolved);
      return;
    }
    const clamped = clampVal(parsed);
    setDraft(String(clamped));
    onCommit(clamped);
  };

  return (
    <input
      id={id}
      type="text"
      inputMode={integer ? 'numeric' : 'decimal'}
      aria-label={ariaLabel}
      placeholder={placeholder}
      value={draft}
      onFocus={() => setIsFocused(true)}
      onChange={(e) => handleChange(e.target.value)}
      onBlur={handleBlur}
      className={className}
    />
  );
}
