import { lazy, Suspense, useState, useEffect, useRef } from 'react';
import { FitnessProvider, useFitness } from './context/FitnessContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Header } from './components/Header';
import { Navigation, TabType } from './components/Navigation';
import { TodayView } from './components/today/TodayView';
import { AddFoodModal } from './components/food/AddFoodModal';
import { WeighInModal } from './components/weighin/WeighInModal';
import { InstallPwaModal } from './components/pwa/InstallPwaModal';
import { ProfileModal } from './components/profile/ProfileModal';
import { AuthModal } from './components/auth/AuthModal';
import { SleepModal } from './components/recovery/SleepModal';
import { MoodCheckInModal } from './components/mind/MoodCheckInModal';
import { AppErrorBoundary } from './components/common/AppErrorBoundary';

const FoodView = lazy(() => import('./components/food/FoodView').then((m) => ({ default: m.FoodView })));
const TrainView = lazy(() => import('./components/train/TrainView').then((m) => ({ default: m.TrainView })));
const MindView = lazy(() => import('./components/mind/MindView').then((m) => ({ default: m.MindView })));
const ProgressView = lazy(() => import('./components/progress/ProgressView').then((m) => ({ default: m.ProgressView })));
const SettingsModal = lazy(() => import('./components/settings/SettingsModal').then((m) => ({ default: m.SettingsModal })));
const HealthSyncModal = lazy(() => import('./components/sync/HealthSyncModal').then((m) => ({ default: m.HealthSyncModal })));
const FrictionFeedbackModal = lazy(() => import('./components/feedback/FrictionFeedbackModal').then((m) => ({ default: m.FrictionFeedbackModal })));
import { checkUrlForHealthSync } from './services/healthSync';
import {
  saveUserFitnessState,
  loadUserFitnessState,
  subscribeToUserFitnessState,
  subscribeToGarminSync,
  GarminCloudSyncDoc,
} from './services/firebase';
import {
  saveDailyMetricsBatch,
  saveCardioBatch,
  saveWorkoutsBatch,
  saveWeightsBatch,
  saveSleepBatch,
} from './services/appleHealth/healthStorage';
import { Play, ChevronRight, CheckCircle2 } from 'lucide-react';
import { MealType } from './types';

function AppContent() {
  const { state, importHealthBatch, mergeCloudState } = useFitness();
  const { currentUser } = useAuth();
  const [activeTab, setActiveTab] = useState<TabType>(() => (state.activeWorkout ? 'train' : 'today'));

  // Modals
  const [showAddFoodModal, setShowAddFoodModal] = useState(false);
  const [addFoodInitialMeal, setAddFoodInitialMeal] = useState<MealType>('breakfast');
  const [addFoodTargetDate, setAddFoodTargetDate] = useState<string | undefined>(undefined);
  const [showWeighInModal, setShowWeighInModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showHealthSyncModal, setShowHealthSyncModal] = useState(false);
  const [showInstallPwaModal, setShowInstallPwaModal] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showSleepModal, setShowSleepModal] = useState(false);
  const [showMoodCheckInModal, setShowMoodCheckInModal] = useState(false);
  const [showFeedbackModal, setShowFeedbackModal] = useState(false);
  const [healthSyncToast, setHealthSyncToast] = useState<string | null>(null);

  const hasActiveWorkout = !!state.activeWorkout;
  const isLight = state.profile.theme === 'light';
  const hasHydratedFromCloud = useRef(false);
  const lastRemoteUpdatedAtRef = useRef<string>('');
  const suppressNextAutoPushRef = useRef(false);
  const latestGarminSyncRef = useRef<GarminCloudSyncDoc | null>(null);
  const latestStateRef = useRef(state);
  latestStateRef.current = state;

  // Synchronize theme to document root and body to prevent viewport/overscroll color mismatches
  useEffect(() => {
    const root = document.documentElement;
    const body = document.body;
    if (isLight) {
      root.classList.add('theme-light');
      root.classList.remove('theme-dark');
      body.classList.add('theme-light');
      body.classList.remove('theme-dark');
    } else {
      root.classList.add('theme-dark');
      root.classList.remove('theme-light');
      body.classList.add('theme-dark');
      body.classList.remove('theme-light');
    }
  }, [isLight]);

  // Cloud Sync Hydration + Real-Time Cross-Device Subscription (Phone <-> Laptop)
  useEffect(() => {
    if (!currentUser?.uid) {
      hasHydratedFromCloud.current = false;
      lastRemoteUpdatedAtRef.current = '';
      return;
    }
    let isMounted = true;
    const uid = currentUser.uid;

    async function checkCloudData() {
      try {
        const cloudState = await loadUserFitnessState(uid);
        if (!isMounted) return;
        hasHydratedFromCloud.current = true;
        if (cloudState) {
          suppressNextAutoPushRef.current = true;
          mergeCloudState(cloudState);
          if (latestGarminSyncRef.current) {
            importHealthBatch(latestGarminSyncRef.current.payload);
          }
          setHealthSyncToast('Synced your data safely with Firebase Cloud');
          setTimeout(() => setHealthSyncToast(null), 3500);
        }
      } catch (e) {
        // Still leave hasHydratedFromCloud false on network/auth failure so stale local state cannot clobber Firestore!
        console.warn('Cloud hydration check skipped:', e);
      }
    }

    if (!hasHydratedFromCloud.current) {
      checkCloudData();
    }

    // Subscribe to real-time cloud updates so finishing a fast/workout on one device updates the other immediately
    const unsubscribeState = subscribeToUserFitnessState(uid, (cloudState, meta) => {
      if (!isMounted) return;
      if (meta.updatedAt && meta.updatedAt === lastRemoteUpdatedAtRef.current) return;
      lastRemoteUpdatedAtRef.current = meta.updatedAt;
      hasHydratedFromCloud.current = true;
      suppressNextAutoPushRef.current = true;
      mergeCloudState(cloudState);
    });

    return () => {
      isMounted = false;
      unsubscribeState();
    };
  }, [currentUser?.uid, mergeCloudState, importHealthBatch]);

  // Debounced Auto-sync to Firebase Firestore + immediate flush on pagehide/backgrounding (iOS Safari)
  // Guarded by hasHydratedFromCloud so an unhydrated/offline device NEVER overwrites newer cloud state.
  useEffect(() => {
    if (!currentUser?.uid) return;
    if (!hasHydratedFromCloud.current) return;
    if (suppressNextAutoPushRef.current) {
      suppressNextAutoPushRef.current = false;
      return;
    }

    const uid = currentUser.uid;
    const timer = setTimeout(async () => {
      if (!hasHydratedFromCloud.current) return;
      try {
        await saveUserFitnessState(uid, latestStateRef.current);
      } catch (e) {
        console.warn('Background auto-sync to Firestore failed:', e);
      }
    }, 1200);

    const flushCloud = () => {
      if (!hasHydratedFromCloud.current) return;
      saveUserFitnessState(uid, latestStateRef.current).catch(() => {});
    };
    const handleVis = () => {
      if (document.visibilityState === 'hidden') flushCloud();
    };
    window.addEventListener('pagehide', flushCloud);
    document.addEventListener('visibilitychange', handleVis);

    return () => {
      clearTimeout(timer);
      window.removeEventListener('pagehide', flushCloud);
      document.removeEventListener('visibilitychange', handleVis);
    };
  }, [state, currentUser?.uid]);

  // Real-time subscription to automated Garmin Personal API sync snapshot in Firestore
  useEffect(() => {
    if (!currentUser?.uid) {
      latestGarminSyncRef.current = null;
      return;
    }

    const metaKey = `eunoia_garmin_sync_meta_${currentUser.uid}`;
    const unsubscribe = subscribeToGarminSync(currentUser.uid, async (syncDoc) => {
      latestGarminSyncRef.current = syncDoc;
      const { payload, updatedAt } = syncDoc;

      try {
        await Promise.all([
          payload.dailyMetrics?.length ? saveDailyMetricsBatch(payload.dailyMetrics) : Promise.resolve(),
          payload.cardio?.length ? saveCardioBatch(payload.cardio) : Promise.resolve(),
          payload.workouts?.length ? saveWorkoutsBatch(payload.workouts) : Promise.resolve(),
          payload.weights?.length ? saveWeightsBatch(payload.weights) : Promise.resolve(),
          payload.sleep?.length ? saveSleepBatch(payload.sleep) : Promise.resolve(),
        ]);
      } catch (err) {
        console.warn('Failed persisting Garmin sync batch to IndexedDB:', err);
      }

      const { addedCardio, addedWorkouts, addedWeights, addedSleep } = importHealthBatch(payload);
      try {
        localStorage.setItem(
          metaKey,
          JSON.stringify({
            updatedAt,
            summary: payload.summary,
            dailyMetricsCount: payload.dailyMetrics?.length || 0,
          })
        );
      } catch {
        // ignore quota/storage errors
      }

      const totalAdded = addedCardio + addedWorkouts + addedWeights + addedSleep;
      if (totalAdded > 0) {
        setHealthSyncToast(
          `Garmin Auto-Sync: +${addedCardio} cardio, +${addedWorkouts} strength, +${addedWeights} weights, +${addedSleep} sleep`
        );
        setTimeout(() => setHealthSyncToast(null), 5000);
      }
    });

    return () => unsubscribe();
  }, [currentUser?.uid, importHealthBatch]);

  // Check URL query for iOS Health Shortcut ?health_sync=... and PWA shortcut ?action=...
  useEffect(() => {
    const shortcutResult = checkUrlForHealthSync();
    if (shortcutResult) {
      const { addedCardio, addedWorkouts, addedWeights } = importHealthBatch(shortcutResult);
      setHealthSyncToast(
        `Synced from Apple Health Shortcut: +${addedCardio} cardio, +${addedWorkouts} workouts, +${addedWeights} weigh-ins!`
      );
      setTimeout(() => setHealthSyncToast(null), 5000);
    }

    const params = new URLSearchParams(window.location.search);
    const action = params.get('action');
    if (action) {
      if (action === 'food') {
        setActiveTab('food');
        setAddFoodInitialMeal('breakfast');
        setShowAddFoodModal(true);
      } else if (action === 'weighin') {
        setShowWeighInModal(true);
      } else if (action === 'train') {
        setActiveTab('train');
      }
      params.delete('action');
      const nextSearch = params.toString();
      const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
      window.history.replaceState({}, '', nextUrl);
    }
  }, [importHealthBatch]);

  // Close topmost open modal on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (showAuthModal) setShowAuthModal(false);
      else if (showFeedbackModal) setShowFeedbackModal(false);
      else if (showInstallPwaModal) setShowInstallPwaModal(false);
      else if (showHealthSyncModal) setShowHealthSyncModal(false);
      else if (showMoodCheckInModal) setShowMoodCheckInModal(false);
      else if (showSleepModal) setShowSleepModal(false);
      else if (showProfileModal) setShowProfileModal(false);
      else if (showSettingsModal) setShowSettingsModal(false);
      else if (showWeighInModal) setShowWeighInModal(false);
      else if (showAddFoodModal) setShowAddFoodModal(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    showAuthModal,
    showFeedbackModal,
    showInstallPwaModal,
    showHealthSyncModal,
    showMoodCheckInModal,
    showSleepModal,
    showProfileModal,
    showSettingsModal,
    showWeighInModal,
    showAddFoodModal,
  ]);

  const handleOpenAddFood = (mealType?: MealType, targetDate?: string) => {
    setAddFoodInitialMeal(mealType || 'breakfast');
    setAddFoodTargetDate(targetDate);
    setShowAddFoodModal(true);
  };

  return (
    <div
      className={`min-h-screen bg-[var(--color-bg)] text-[var(--color-text)] flex flex-col font-sans antialiased selection:bg-[var(--color-accent)] selection:text-[var(--color-on-accent)] transition-colors duration-200 ${
        isLight ? 'theme-light' : 'theme-dark'
      }`}
    >
      {/* Top Header */}
      <Header
        wide={activeTab === 'progress'}
        onOpenSettings={() => setShowSettingsModal(true)}
        onOpenProfile={() => setShowProfileModal(true)}
        onOpenFeedback={() => setShowFeedbackModal(true)}
      />

      {/* Health Sync Auto Toast */}
      {healthSyncToast && (
        <div className="fixed top-[calc(max(env(safe-area-inset-top,0px),16px)+56px)] left-4 right-4 z-40 max-w-md mx-auto p-3.5 rounded-2xl bg-[var(--color-success-soft)] border border-[var(--color-success)]/30 text-[var(--color-success)] shadow-lg flex items-center gap-2.5 text-xs animate-fade-in">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span className="font-medium">{healthSyncToast}</span>
        </div>
      )}

      {/* Main Viewport Container */}
      <main
        className={`flex-1 pb-32 px-4 pt-3.5 mx-auto w-full overflow-x-clip transition-[max-width] duration-200 ${
          activeTab === 'progress' ? 'max-w-md md:max-w-4xl' : 'max-w-md'
        }`}
      >
        <Suspense
          fallback={
            <div className="space-y-4 py-4 animate-pulse" aria-label="Loading view">
              <div className="h-7 w-36 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)]" />
              <div className="h-36 w-full rounded-3xl bg-[var(--color-surface)] border border-[var(--color-border)]" />
              <div className="h-44 w-full rounded-3xl bg-[var(--color-surface)] border border-[var(--color-border)]" />
            </div>
          }
        >
          {activeTab === 'progress' && (
            <ProgressView
              onOpenWeighInModal={() => setShowWeighInModal(true)}
              onOpenSleepModal={() => setShowSleepModal(true)}
              onOpenHealthSync={() => setShowHealthSyncModal(true)}
            />
          )}

          {activeTab === 'today' && (
            <TodayView
              onOpenFoodModal={() => handleOpenAddFood('breakfast')}
              onOpenWeighInModal={() => setShowWeighInModal(true)}
              onOpenSleepModal={() => setShowSleepModal(true)}
              onNavigateTab={(tab) => setActiveTab(tab)}
            />
          )}

          {activeTab === 'food' && (
            <FoodView
              onOpenAddModal={(mealType, targetDate) => handleOpenAddFood(mealType, targetDate)}
            />
          )}

          {activeTab === 'train' && <TrainView />}

          {activeTab === 'mind' && (
            <MindView onOpenMoodCheckIn={() => setShowMoodCheckInModal(true)} />
          )}
        </Suspense>
      </main>

      {/* Floating Active Workout Pill (if working out while on another tab) */}
      {hasActiveWorkout && activeTab !== 'train' && (
        <button
          type="button"
          aria-label="Resume active workout"
          onClick={() => setActiveTab('train')}
          className="fixed bottom-20 left-4 right-4 max-w-md mx-auto bg-[var(--color-surface-raised)] border border-[var(--color-accent)]/50 backdrop-blur-md rounded-2xl p-3 flex items-center justify-between text-left shadow-xl cursor-pointer z-20 active:scale-[0.98] transition-all"
        >
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-[var(--color-accent)] text-[var(--color-on-accent)] flex items-center justify-center font-bold">
              <Play className="w-4 h-4 fill-current ml-0.5" />
            </div>
            <div>
              <div className="text-[10px] font-bold text-[var(--color-accent)] uppercase tracking-wider">
                Workout in Progress
              </div>
              <div className="text-xs font-bold text-[var(--color-text)]">{state.activeWorkout?.name}</div>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-[var(--color-accent)]" />
        </button>
      )}

      {/* Persistent Bottom Tab Navigation */}
      <Navigation
        activeTab={activeTab}
        onSelectTab={(tab) => setActiveTab(tab)}
        hasActiveWorkout={hasActiveWorkout}
      />

      {/* MODALS */}
      {showAddFoodModal && (
        <AddFoodModal
          initialMealType={addFoodInitialMeal}
          targetDate={addFoodTargetDate}
          onClose={() => setShowAddFoodModal(false)}
        />
      )}

      {showWeighInModal && (
        <WeighInModal onClose={() => setShowWeighInModal(false)} />
      )}

      <Suspense fallback={null}>
        {showSettingsModal && (
          <SettingsModal
            onClose={() => setShowSettingsModal(false)}
            onOpenProfile={() => {
              setShowSettingsModal(false);
              setShowProfileModal(true);
            }}
            onOpenFeedback={() => {
              setShowSettingsModal(false);
              setShowFeedbackModal(true);
            }}
            onOpenHealthSync={() => {
              setShowSettingsModal(false);
              setShowHealthSyncModal(true);
            }}
            onOpenInstallPwa={() => {
              setShowSettingsModal(false);
              setShowInstallPwaModal(true);
            }}
          />
        )}

        {showHealthSyncModal && (
          <HealthSyncModal onClose={() => setShowHealthSyncModal(false)} isOpen={showHealthSyncModal} />
        )}

        {showFeedbackModal && (
          <FrictionFeedbackModal onClose={() => setShowFeedbackModal(false)} />
        )}
      </Suspense>

      {showProfileModal && (
        <ProfileModal
          onClose={() => setShowProfileModal(false)}
          onOpenAuth={() => setShowAuthModal(true)}
        />
      )}

      {showAuthModal && (
        <AuthModal
          onClose={() => setShowAuthModal(false)}
          onSuccess={() => setShowAuthModal(false)}
        />
      )}

      {showSleepModal && (
        <SleepModal onClose={() => setShowSleepModal(false)} />
      )}

      {showMoodCheckInModal && (
        <MoodCheckInModal onClose={() => setShowMoodCheckInModal(false)} />
      )}

      {showInstallPwaModal && (
        <InstallPwaModal onClose={() => setShowInstallPwaModal(false)} isOpen={showInstallPwaModal} />
      )}
    </div>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <AuthProvider>
        <FitnessProvider>
          <AppContent />
        </FitnessProvider>
      </AuthProvider>
    </AppErrorBoundary>
  );
}
