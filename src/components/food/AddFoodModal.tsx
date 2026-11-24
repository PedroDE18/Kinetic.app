import { useState } from 'react';
import { ScanBarcode, Sparkles, X } from 'lucide-react';
import { FoodItem, MealType } from '../../types';
import { useBodyScrollLock } from '../../utils/useBodyScrollLock';
import { FoodLibraryTab } from './FoodLibraryTab';
import { BarcodeScannerTab } from './BarcodeScannerTab';
import { AiMealDescribeTab } from './AiMealDescribeTab';
import { CustomFoodTab } from './CustomFoodTab';

interface AddFoodModalProps {
  initialMealType?: MealType;
  targetDate?: string;
  onClose: () => void;
}

export function AddFoodModal({ initialMealType = 'breakfast', targetDate, onClose }: AddFoodModalProps) {
  useBodyScrollLock(true);
  const [selectedMeal, setSelectedMeal] = useState<MealType>(initialMealType);
  const [activeTab, setActiveTab] = useState<'database' | 'barcode' | 'ai_describe' | 'custom'>('database');
  const [selectedFood, setSelectedFood] = useState<FoodItem | null>(null);
  const [customSeed, setCustomSeed] = useState<{ name: string; autoEstimate: boolean } | null>(null);

  const logTimestamp = targetDate ? `${targetDate}T12:00:00.000Z` : new Date().toISOString();

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in">
      <div
        style={{ overscrollBehavior: 'contain' }}
        className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-t-3xl sm:rounded-3xl w-full max-w-md max-h-[90vh] flex flex-col overflow-hidden shadow-2xl"
      >
        {/* Modal Header */}
        <div className="px-4 py-3.5 border-b border-[var(--color-border)] flex items-center justify-between">
          <div>
            <h3 className="font-bold text-[var(--color-text)] text-sm">Log Food Entry</h3>
            <span className="text-[11px] text-[var(--color-text-muted)] capitalize">Adding to {selectedMeal}</span>
          </div>
          <button
            onClick={onClose}
            aria-label="Close dialog"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Meal Selector Bar */}
        <div className="grid grid-cols-4 p-2 bg-[var(--color-surface-sunken)] border-b border-[var(--color-border)] text-xs">
          {(['breakfast', 'lunch', 'dinner', 'snack'] as MealType[]).map((meal) => (
            <button
              key={meal}
              onClick={() => setSelectedMeal(meal)}
              className={`min-h-[36px] py-1.5 rounded-lg capitalize font-medium transition-all ${
                selectedMeal === meal
                  ? 'bg-[var(--color-surface-raised)] text-[var(--color-accent)] font-bold shadow-sm'
                  : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
              }`}
            >
              {meal}
            </button>
          ))}
        </div>

        {/* Section Navigation Tabs */}
        <div className="grid grid-cols-4 border-b border-[var(--color-border)] text-xs font-semibold bg-[var(--color-surface-sunken)]">
          <button
            onClick={() => {
              setActiveTab('database');
              setSelectedFood(null);
            }}
            className={`min-h-[40px] py-2 text-center transition-all ${
              activeTab === 'database'
                ? 'border-b-2 border-[var(--color-accent)] text-[var(--color-accent)]'
                : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
            }`}
          >
            Library
          </button>
          <button
            onClick={() => {
              setActiveTab('barcode');
              setSelectedFood(null);
            }}
            className={`min-h-[40px] py-2 text-center flex items-center justify-center gap-1 transition-all ${
              activeTab === 'barcode'
                ? 'border-b-2 border-[var(--color-accent)] text-[var(--color-accent)]'
                : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
            }`}
          >
            <ScanBarcode className="w-3.5 h-3.5" />
            <span>Barcode</span>
          </button>
          <button
            onClick={() => setActiveTab('ai_describe')}
            className={`min-h-[40px] py-2 text-center flex items-center justify-center gap-1 transition-all ${
              activeTab === 'ai_describe'
                ? 'border-b-2 border-[var(--color-accent)] text-[var(--color-accent)]'
                : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>AI</span>
          </button>
          <button
            onClick={() => {
              setCustomSeed(null);
              setActiveTab('custom');
            }}
            className={`min-h-[40px] py-2 text-center transition-all ${
              activeTab === 'custom'
                ? 'border-b-2 border-[var(--color-accent)] text-[var(--color-accent)]'
                : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
            }`}
          >
            + Custom
          </button>
        </div>

        {/* Modal Body with Isolated Scrolling */}
        <div className="p-4 flex-1 overflow-y-auto no-scrollbar" style={{ overscrollBehavior: 'contain' }}>
          {activeTab === 'database' && (
            <FoodLibraryTab
              selectedMeal={selectedMeal}
              logTimestamp={logTimestamp}
              selectedFood={selectedFood}
              onSelectFood={setSelectedFood}
              onRequestCustomFood={(name) => {
                setCustomSeed({ name, autoEstimate: Boolean(name.trim()) });
                setActiveTab('custom');
              }}
              onClose={onClose}
            />
          )}

          {activeTab === 'barcode' && (
            <BarcodeScannerTab
              selectedMeal={selectedMeal}
              logTimestamp={logTimestamp}
              onClose={onClose}
            />
          )}

          {activeTab === 'ai_describe' && (
            <AiMealDescribeTab
              selectedMeal={selectedMeal}
              logTimestamp={logTimestamp}
              onClose={onClose}
            />
          )}

          {activeTab === 'custom' && (
            <CustomFoodTab
              key={customSeed?.name || 'blank'}
              initialName={customSeed?.name || ''}
              autoEstimateOnMount={customSeed?.autoEstimate || false}
              onCreated={(food) => {
                setSelectedFood(food);
                setActiveTab('database');
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
}
