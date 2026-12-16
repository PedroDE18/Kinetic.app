/**
 * EUNOIA i18n — Internationalization Engine
 * Zero cost, local-first, type-safe multi-language translation system.
 */

export type SupportedLanguage = 'en' | 'pt-BR' | 'fr' | 'de' | 'it' | 'es';

export const SUPPORTED_LANGUAGES: { code: SupportedLanguage; label: string }[] = [
  { code: 'en', label: 'English' },
  { code: 'pt-BR', label: 'Português (Brasil)' },
  { code: 'fr', label: 'Français' },
  { code: 'de', label: 'Deutsch' },
  { code: 'it', label: 'Italiano' },
  { code: 'es', label: 'Español' },
];

export const LOCALE_MAP: Record<SupportedLanguage, string> = {
  en: 'en-US',
  'pt-BR': 'pt-BR',
  fr: 'fr-FR',
  de: 'de-DE',
  it: 'it-IT',
  es: 'es-ES',
};

export interface TranslationDictionary {
  common: {
    today: string;
    save: string;
    cancel: string;
    delete: string;
    edit: string;
    close: string;
    add: string;
    done: string;
    pending: string;
    all: string;
    search: string;
    streak: string;
    days: string;
    settings: string;
    profile: string;
    language: string;
    theme: string;
    light: string;
    dark: string;
    cloudSync: string;
    localFirst: string;
    brandTagline: string;
  };
  nav: {
    progress: string;
    systems: string;
    today: string;
    body: string;
    food: string;
    train: string;
    mind: string;
  };
  today: {
    goodMorning: string;
    goodAfternoon: string;
    goodEvening: string;
    friend: string;
    dailyIntention: string;
    dailyIntentionPrompt: string;
    refine: string;
    setIntention: string;
    disciplines: string;
    priorityTasks: string;
    trainingPlan: string;
    restDay: string;
    trainingDay: string;
    startWorkout: string;
    activeWorkoutInProgress: string;
    quickLogPlaceholder: string;
    flourishSignals: {
      mind: string;
      sleep: string;
      habits: string;
      nutrition: string;
    };
  };
  body: {
    title: string;
    subtitle: string;
    nutrition: string;
    training: string;
    recovery: string;
    calories: string;
    protein: string;
    carbs: string;
    fat: string;
    intake: string;
    target: string;
    breakfast: string;
    lunch: string;
    dinner: string;
    snack: string;
    addFood: string;
    logSleep: string;
    water: string;
    sleepHours: string;
    restfulness: string;
  };
  mind: {
    title: string;
    subtitle: string;
    rituals: string;
    intellect: string;
    philia: string;
    advisor: string;
    contemplativeGrounding: string;
    morningIntention: string;
    morningSubtitle: string;
    writeMorning: string;
    eveningAudit: string;
    eveningSubtitle: string;
    completeEvening: string;
    freeformEntry: string;
    archive: string;
    archiveEmpty: string;
    worksInStudy: string;
    recordWork: string;
    meaningfulConnections: string;
    addPerson: string;
    socraticCounsel: string;
    diagnosticFocus: string;
    nextLever: string;
  };
  systems: {
    title: string;
    subtitle: string;
    habits: string;
    frictionEngine: string;
    organization: string;
    activeHabits: string;
    addHabit: string;
    frictionTip: string;
    tasks: string;
  };
  progress: {
    title: string;
    subtitle: string;
    physical: string;
    contemplative: string;
    systems: string;
    weightTdee: string;
    strength: string;
    cardio: string;
    adaptiveExpenditure: string;
    reviewTarget: string;
    bodyWeightTrend: string;
    recordWeighIn: string;
    strengthVolume: string;
    cardioPerformance: string;
    contemplativeCadence: string;
    habitExecution: string;
  };
  food: {
    searchPlaceholder: string;
    estimateWithAi: string;
    offlineEstimate: string;
    barcodeScan: string;
    recentFoods: string;
    favorites: string;
    brazilianStaples: string;
  };
  fasting: {
    title: string;
    startFast: string;
    endFast: string;
    cancelFast: string;
    editStart: string;
    protocol: string;
    custom: string;
    fastingHours: string;
    eatingHours: string;
    elapsed: string;
    remaining: string;
    overtime: string;
    eatingWindowOpen: string;
    eatingWindowClosed: string;
    targetReached: string;
    history: string;
    noHistory: string;
    completed: string;
    endedEarly: string;
    activeFast: string;
  };
}

export const TRANSLATIONS: Record<SupportedLanguage, TranslationDictionary> = {
  en: {
    common: {
      today: 'Today',
      save: 'Save',
      cancel: 'Cancel',
      delete: 'Delete',
      edit: 'Edit',
      close: 'Close',
      add: 'Add',
      done: 'Done',
      pending: 'Pending',
      all: 'All',
      search: 'Search',
      streak: 'streak',
      days: 'days',
      settings: 'Settings',
      profile: 'Life Profile',
      language: 'Language',
      theme: 'Theme',
      light: 'Light',
      dark: 'Dark',
      cloudSync: 'Cloud Sync',
      localFirst: 'Local-First',
      brandTagline: 'A personal system for living well',
    },
    nav: {
      progress: 'progress',
      systems: 'systems',
      today: 'today',
      body: 'body',
      food: 'food',
      train: 'train',
      mind: 'mind',
    },
    today: {
      goodMorning: 'Good morning',
      goodAfternoon: 'Good afternoon',
      goodEvening: 'Good evening',
      friend: 'Friend',
      dailyIntention: 'Daily Deliberate Intention',
      dailyIntentionPrompt: 'What will you choose to focus on today? (e.g. Unhurried presence, disciplined focus)',
      refine: 'Refine',
      setIntention: 'Set Intention',
      disciplines: "Today's Disciplines",
      priorityTasks: 'Priority Tasks',
      trainingPlan: 'Physical Training Plan',
      restDay: 'Rest & Recovery Day',
      trainingDay: 'Scheduled Session',
      startWorkout: 'Start Workout',
      activeWorkoutInProgress: 'Workout in Progress',
      quickLogPlaceholder: 'Quick-log: "500ml water", "75kg weigh-in", "5km run 25min", "2 eggs & toast"...',
      flourishSignals: {
        mind: 'Mind',
        sleep: 'Sleep',
        habits: 'Habits',
        nutrition: 'Nutrition',
      },
    },
    body: {
      title: 'body.',
      subtitle: 'the physical vessel — nourishment, athletic training & restorative sleep.',
      nutrition: 'Nutrition',
      training: 'Training',
      recovery: 'Recovery',
      calories: 'Calories',
      protein: 'Protein',
      carbs: 'Carbs',
      fat: 'Fat',
      intake: 'intake',
      target: 'target',
      breakfast: 'Breakfast',
      lunch: 'Lunch',
      dinner: 'Dinner',
      snack: 'Snacks',
      addFood: 'Add Food',
      logSleep: 'Log Sleep',
      water: 'Water',
      sleepHours: 'hrs sleep',
      restfulness: 'restfulness',
    },
    mind: {
      title: 'mind.',
      subtitle: 'contemplative grounding, intellectual study, deep relationships & personal wisdom.',
      rituals: 'Rituals',
      intellect: 'Intellect',
      philia: 'Philia',
      advisor: 'Advisor',
      contemplativeGrounding: 'contemplative grounding',
      morningIntention: 'Morning Intention',
      morningSubtitle: 'Control & obstacle preview',
      writeMorning: 'Write Morning Intention',
      eveningAudit: 'Evening Audit',
      eveningSubtitle: 'Honest review without guilt',
      completeEvening: 'Complete Evening Audit',
      freeformEntry: 'Freeform entry',
      archive: 'Reflections Archive',
      archiveEmpty: 'Your reflective entries will appear here. Begin with a morning reflection to set deliberate focus.',
      worksInStudy: 'Works Currently in Study',
      recordWork: 'Record Work',
      meaningfulConnections: 'Meaningful Connections',
      addPerson: 'Add Person',
      socraticCounsel: 'Socratic Systems Counsel',
      diagnosticFocus: 'Current Diagnostic Focus',
      nextLever: 'The Single Next Lever',
    },
    systems: {
      title: 'systems.',
      subtitle: 'habits, behavioral friction engineering & daily operational architecture.',
      habits: 'Habits',
      frictionEngine: 'Friction Engine',
      organization: 'Organization',
      activeHabits: 'Active Habits',
      addHabit: 'Create Habit',
      frictionTip: 'Environment Design',
      tasks: 'Tasks',
    },
    progress: {
      title: 'progress.',
      subtitle: 'trajectory, somatic evolution & systemic consistency.',
      physical: 'Physical',
      contemplative: 'Contemplative',
      systems: 'Systems',
      weightTdee: 'Weight & TDEE',
      strength: 'Strength',
      cardio: 'Cardio',
      adaptiveExpenditure: 'Adaptive Expenditure',
      reviewTarget: 'Review Proposed Calorie Target',
      bodyWeightTrend: 'Body weight & trend',
      recordWeighIn: 'Record Weigh-in',
      strengthVolume: 'Strength Volume Progression',
      cardioPerformance: 'Cardio Performance PRs',
      contemplativeCadence: 'Contemplative Cadence',
      habitExecution: 'Habit Systems Execution',
    },
    food: {
      searchPlaceholder: 'Search foods or Brazilian staples (arroz, feijão, tapioca, pão de queijo)...',
      estimateWithAi: 'Estimate Meal with Gemini AI',
      offlineEstimate: 'Estimate Offline (Zero Cost)',
      barcodeScan: 'Scan Barcode',
      recentFoods: 'Recent Foods',
      favorites: 'Favorites',
      brazilianStaples: 'Brazilian Staples (TACO)',
    },
    fasting: {
      title: 'Intermittent Fasting',
      startFast: 'Start Fast',
      endFast: 'End Fast',
      cancelFast: 'Cancel',
      editStart: 'Edit Start',
      protocol: 'Protocol',
      custom: 'Custom',
      fastingHours: 'Fasting (h)',
      eatingHours: 'Eating (h)',
      elapsed: 'Elapsed',
      remaining: 'Remaining',
      overtime: 'Overtime',
      eatingWindowOpen: 'Eating Window Open',
      eatingWindowClosed: 'Ready to Fast',
      targetReached: 'Goal Reached',
      history: 'Fast History',
      noHistory: 'No fasts logged yet.',
      completed: 'Completed',
      endedEarly: 'Ended Early',
      activeFast: 'Fasting Active',
    },
  },

  'pt-BR': {
    common: {
      today: 'Hoje',
      save: 'Salvar',
      cancel: 'Cancelar',
      delete: 'Excluir',
      edit: 'Editar',
      close: 'Fechar',
      add: 'Adicionar',
      done: 'Concluído',
      pending: 'Pendente',
      all: 'Todos',
      search: 'Buscar',
      streak: 'dias seguidos',
      days: 'dias',
      settings: 'Configurações',
      profile: 'Perfil de Vida',
      language: 'Idioma',
      theme: 'Tema',
      light: 'Claro',
      dark: 'Escuro',
      cloudSync: 'Nuvem Ativa',
      localFirst: 'Local Primeiro',
      brandTagline: 'Um sistema pessoal para viver bem',
    },
    nav: {
      progress: 'progresso',
      systems: 'sistemas',
      today: 'hoje',
      body: 'corpo',
      food: 'nutrição',
      train: 'treino',
      mind: 'mente',
    },
    today: {
      goodMorning: 'Bom dia',
      goodAfternoon: 'Boa tarde',
      goodEvening: 'Boa noite',
      friend: 'Amigo',
      dailyIntention: 'Intenção Deliberada Diária',
      dailyIntentionPrompt: 'Em que você escolhe focar hoje? (ex: Presença sem pressa, disciplina serena)',
      refine: 'Refinar',
      setIntention: 'Definir Intenção',
      disciplines: 'Disciplinas de Hoje',
      priorityTasks: 'Tarefas Prioritárias',
      trainingPlan: 'Plano de Treino Físico',
      restDay: 'Dia de Descanso e Recuperação',
      trainingDay: 'Sessão Programada',
      startWorkout: 'Iniciar Treino',
      activeWorkoutInProgress: 'Treino em Andamento',
      quickLogPlaceholder: 'Registro rápido: "500ml de água", "peso 74,5kg", "corrida 5km 25min", "arroz com feijão e frango"...',
      flourishSignals: {
        mind: 'Mente',
        sleep: 'Sono',
        habits: 'Hábitos',
        nutrition: 'Nutrição',
      },
    },
    body: {
      title: 'corpo.',
      subtitle: 'o templo físico — nutrição, treino atlético e sono reparador.',
      nutrition: 'Nutrição',
      training: 'Treino',
      recovery: 'Recuperação',
      calories: 'Calorias',
      protein: 'Proteínas',
      carbs: 'Carboidratos',
      fat: 'Gorduras',
      intake: 'consumo',
      target: 'meta',
      breakfast: 'Café da Manhã',
      lunch: 'Almoço',
      dinner: 'Jantar',
      snack: 'Lanches',
      addFood: 'Adicionar Alimento',
      logSleep: 'Registrar Sono',
      water: 'Água',
      sleepHours: 'h de sono',
      restfulness: 'qualidade',
    },
    mind: {
      title: 'mente.',
      subtitle: 'aterramento contemplativo, estudo intelectual, laços profundos e sabedoria pessoal.',
      rituals: 'Rituais',
      intellect: 'Intelecto',
      philia: 'Filia',
      advisor: 'Conselheiro',
      contemplativeGrounding: 'aterramento contemplativo',
      morningIntention: 'Intenção Matinal',
      morningSubtitle: 'Antecipação de obstáculos e controle',
      writeMorning: 'Escrever Intenção Matinal',
      eveningAudit: 'Auditoria Noturna',
      eveningSubtitle: 'Revisão honesta sem culpa',
      completeEvening: 'Completar Auditoria Noturna',
      freeformEntry: 'Registro livre',
      archive: 'Arquivo de Reflexões',
      archiveEmpty: 'Seus registros reflexivos aparecerão aqui. Comece com uma intenção matinal para definir foco deliberado.',
      worksInStudy: 'Obras Atualmente em Estudo',
      recordWork: 'Registrar Obra',
      meaningfulConnections: 'Conexões Significativas',
      addPerson: 'Adicionar Pessoa',
      socraticCounsel: 'Conselho Socrático de Sistemas',
      diagnosticFocus: 'Foco Diagnóstico Atual',
      nextLever: 'A Próxima Alavanca Decisiva',
    },
    systems: {
      title: 'sistemas.',
      subtitle: 'hábitos, engenharia de fricção comportamental e arquitetura operacional.',
      habits: 'Hábitos',
      frictionEngine: 'Motor de Fricção',
      organization: 'Organização',
      activeHabits: 'Hábitos Ativos',
      addHabit: 'Criar Hábito',
      frictionTip: 'Design de Ambiente',
      tasks: 'Tarefas',
    },
    progress: {
      title: 'progresso.',
      subtitle: 'trajetória, evolução física e consistência sistêmica.',
      physical: 'Físico',
      contemplative: 'Contemplativo',
      systems: 'Sistemas',
      weightTdee: 'Peso e Gasto',
      strength: 'Força',
      cardio: 'Cardio',
      adaptiveExpenditure: 'Gasto Energético Adaptativo (TDEE)',
      reviewTarget: 'Revisar Meta Calórica Proposta',
      bodyWeightTrend: 'Peso corporal e tendência',
      recordWeighIn: 'Registrar Pesagem',
      strengthVolume: 'Progressão de Volume de Força',
      cardioPerformance: 'Recordes Pessoais de Cardio',
      contemplativeCadence: 'Cadência Contemplativa',
      habitExecution: 'Execução de Hábitos',
    },
    food: {
      searchPlaceholder: 'Buscar alimentos brasileiros (arroz, feijão, tapioca, pão de queijo, picanha)...',
      estimateWithAi: 'Estimar Refeição com IA Gemini',
      offlineEstimate: 'Estimar Offline (Custo Zero)',
      barcodeScan: 'Escanear Código de Barras',
      recentFoods: 'Alimentos Recentes',
      favorites: 'Favoritos',
      brazilianStaples: 'Culinária Brasileira (TACO)',
    },
    fasting: {
      title: 'Jejum Intermitente',
      startFast: 'Iniciar Jejum',
      endFast: 'Encerrar Jejum',
      cancelFast: 'Cancelar',
      editStart: 'Editar Início',
      protocol: 'Protocolo',
      custom: 'Personalizado',
      fastingHours: 'Jejum (h)',
      eatingHours: 'Janela (h)',
      elapsed: 'Decorrido',
      remaining: 'Restante',
      overtime: 'Tempo Extra',
      eatingWindowOpen: 'Janela Alimentar Aberta',
      eatingWindowClosed: 'Pronto para Jejuar',
      targetReached: 'Meta Atingida',
      history: 'Histórico de Jejuns',
      noHistory: 'Nenhum jejum registrado ainda.',
      completed: 'Concluído',
      endedEarly: 'Encerrado Cedo',
      activeFast: 'Jejum Ativo',
    },
  },

  fr: {
    common: {
      today: "Aujourd'hui",
      save: 'Enregistrer',
      cancel: 'Annuler',
      delete: 'Supprimer',
      edit: 'Modifier',
      close: 'Fermer',
      add: 'Ajouter',
      done: 'Terminé',
      pending: 'En attente',
      all: 'Tout',
      search: 'Rechercher',
      streak: 'série',
      days: 'jours',
      settings: 'Paramètres',
      profile: 'Profil de vie',
      language: 'Langue',
      theme: 'Thème',
      light: 'Clair',
      dark: 'Sombre',
      cloudSync: 'Synchro cloud',
      localFirst: 'Local d’abord',
      brandTagline: 'Un système personnel pour bien vivre',
    },
    nav: {
      progress: 'progrès',
      systems: 'systèmes',
      today: "aujourd'hui",
      body: 'corps',
      food: 'repas',
      train: 'sport',
      mind: 'esprit',
    },
    today: {
      goodMorning: 'Bonjour',
      goodAfternoon: 'Bon après-midi',
      goodEvening: 'Bonsoir',
      friend: 'Ami',
      dailyIntention: 'Intention délibérée du jour',
      dailyIntentionPrompt: 'Sur quoi choisissez-vous de vous concentrer aujourd’hui ? (ex. Présence sereine, discipline calme)',
      refine: 'Affiner',
      setIntention: 'Définir l’intention',
      disciplines: 'Disciplines du jour',
      priorityTasks: 'Tâches prioritaires',
      trainingPlan: 'Plan d’entraînement physique',
      restDay: 'Jour de repos et récupération',
      trainingDay: 'Séance programmée',
      startWorkout: 'Démarrer la séance',
      activeWorkoutInProgress: 'Séance en cours',
      quickLogPlaceholder: 'Saisie rapide : "500ml eau", "poids 75kg", "course 5km 25min", "2 œufs et pain"...',
      flourishSignals: {
        mind: 'Esprit',
        sleep: 'Sommeil',
        habits: 'Habitudes',
        nutrition: 'Nutrition',
      },
    },
    body: {
      title: 'corps.',
      subtitle: 'le vaisseau physique — nutrition, entraînement athlétique et sommeil réparateur.',
      nutrition: 'Nutrition',
      training: 'Entraînement',
      recovery: 'Récupération',
      calories: 'Calories',
      protein: 'Protéines',
      carbs: 'Glucides',
      fat: 'Lipides',
      intake: 'apport',
      target: 'objectif',
      breakfast: 'Petit-déjeuner',
      lunch: 'Déjeuner',
      dinner: 'Dîner',
      snack: 'Collations',
      addFood: 'Ajouter un aliment',
      logSleep: 'Enregistrer le sommeil',
      water: 'Eau',
      sleepHours: 'h de sommeil',
      restfulness: 'qualité du repos',
    },
    mind: {
      title: 'esprit.',
      subtitle: 'ancrage contemplatif, étude intellectuelle, liens profonds et sagesse personnelle.',
      rituals: 'Rituels',
      intellect: 'Intellect',
      philia: 'Philia',
      advisor: 'Conseiller',
      contemplativeGrounding: 'ancrage contemplatif',
      morningIntention: 'Intention matinale',
      morningSubtitle: 'Maîtrise et anticipation des obstacles',
      writeMorning: 'Écrire l’intention matinale',
      eveningAudit: 'Bilan du soir',
      eveningSubtitle: 'Revue honnête sans culpabilité',
      completeEvening: 'Terminer le bilan du soir',
      freeformEntry: 'Note libre',
      archive: 'Archives des réflexions',
      archiveEmpty: 'Vos réflexions apparaîtront ici. Commencez par une intention matinale pour poser un cap délibéré.',
      worksInStudy: 'Œuvres actuellement étudiées',
      recordWork: 'Ajouter une œuvre',
      meaningfulConnections: 'Liens significatifs',
      addPerson: 'Ajouter une personne',
      socraticCounsel: 'Conseil socratique des systèmes',
      diagnosticFocus: 'Axe de diagnostic actuel',
      nextLever: 'Le prochain levier décisif',
    },
    systems: {
      title: 'systèmes.',
      subtitle: 'habitudes, ingénierie de la friction comportementale et architecture quotidienne.',
      habits: 'Habitudes',
      frictionEngine: 'Moteur de friction',
      organization: 'Organisation',
      activeHabits: 'Habitudes actives',
      addHabit: 'Créer une habitude',
      frictionTip: 'Design de l’environnement',
      tasks: 'Tâches',
    },
    progress: {
      title: 'progrès.',
      subtitle: 'trajectoire, évolution somatique et constance systémique.',
      physical: 'Physique',
      contemplative: 'Contemplatif',
      systems: 'Systèmes',
      weightTdee: 'Poids et dépense',
      strength: 'Force',
      cardio: 'Cardio',
      adaptiveExpenditure: 'Dépense énergétique adaptative',
      reviewTarget: 'Revoir l’objectif calorique proposé',
      bodyWeightTrend: 'Poids corporel et tendance',
      recordWeighIn: 'Enregistrer une pesée',
      strengthVolume: 'Progression du volume de force',
      cardioPerformance: 'Records personnels cardio',
      contemplativeCadence: 'Cadence contemplative',
      habitExecution: 'Exécution des habitudes',
    },
    food: {
      searchPlaceholder: 'Rechercher des aliments ou produits de base (riz, haricots, œufs, pain)...',
      estimateWithAi: 'Estimer le repas avec IA Gemini',
      offlineEstimate: 'Estimer hors ligne (coût zéro)',
      barcodeScan: 'Scanner un code-barres',
      recentFoods: 'Aliments récents',
      favorites: 'Favoris',
      brazilianStaples: 'Aliments de base brésiliens (TACO)',
    },
    fasting: {
      title: 'Jeûne Intermittent',
      startFast: 'Démarrer le jeûne',
      endFast: 'Terminer le jeûne',
      cancelFast: 'Annuler',
      editStart: 'Modifier le début',
      protocol: 'Protocole',
      custom: 'Personnalisé',
      fastingHours: 'Jeûne (h)',
      eatingHours: 'Fenêtre (h)',
      elapsed: 'Écoulé',
      remaining: 'Restant',
      overtime: 'Dépassement',
      eatingWindowOpen: 'Fenêtre alimentaire ouverte',
      eatingWindowClosed: 'Prêt à jeûner',
      targetReached: 'Objectif atteint',
      history: 'Historique des jeûnes',
      noHistory: 'Aucun jeûne enregistré.',
      completed: 'Terminé',
      endedEarly: 'Arrêté tôt',
      activeFast: 'Jeûne en cours',
    },
  },

  de: {
    common: {
      today: 'Heute',
      save: 'Speichern',
      cancel: 'Abbrechen',
      delete: 'Löschen',
      edit: 'Bearbeiten',
      close: 'Schließen',
      add: 'Hinzufügen',
      done: 'Erledigt',
      pending: 'Ausstehend',
      all: 'Alle',
      search: 'Suchen',
      streak: 'Serie',
      days: 'Tage',
      settings: 'Einstellungen',
      profile: 'Lebensprofil',
      language: 'Sprache',
      theme: 'Erscheinungsbild',
      light: 'Hell',
      dark: 'Dunkel',
      cloudSync: 'Cloud-Sync',
      localFirst: 'Lokal zuerst',
      brandTagline: 'Ein persönliches System für ein gutes Leben',
    },
    nav: {
      progress: 'fortschritt',
      systems: 'systeme',
      today: 'heute',
      body: 'körper',
      food: 'essen',
      train: 'training',
      mind: 'geist',
    },
    today: {
      goodMorning: 'Guten Morgen',
      goodAfternoon: 'Guten Tag',
      goodEvening: 'Guten Abend',
      friend: 'Freund',
      dailyIntention: 'Bewusste Tagesabsicht',
      dailyIntentionPrompt: 'Worauf möchtest du dich heute konzentrieren? (z. B. Ruhige Präsenz, disziplinierter Fokus)',
      refine: 'Verfeinern',
      setIntention: 'Absicht festlegen',
      disciplines: 'Heutige Disziplinen',
      priorityTasks: 'Wichtige Aufgaben',
      trainingPlan: 'Trainingsplan',
      restDay: 'Ruhe- und Erholungstag',
      trainingDay: 'Geplante Einheit',
      startWorkout: 'Training starten',
      activeWorkoutInProgress: 'Training läuft',
      quickLogPlaceholder: 'Schnelleingabe: "500ml Wasser", "75kg Gewicht", "5km Lauf 25min", "2 Eier und Brot"...',
      flourishSignals: {
        mind: 'Geist',
        sleep: 'Schlaf',
        habits: 'Gewohnheiten',
        nutrition: 'Ernährung',
      },
    },
    body: {
      title: 'körper.',
      subtitle: 'das physische Gefäß — Ernährung, athletisches Training & erholsamer Schlaf.',
      nutrition: 'Ernährung',
      training: 'Training',
      recovery: 'Erholung',
      calories: 'Kalorien',
      protein: 'Protein',
      carbs: 'Kohlenhydrate',
      fat: 'Fett',
      intake: 'Zufuhr',
      target: 'Ziel',
      breakfast: 'Frühstück',
      lunch: 'Mittagessen',
      dinner: 'Abendessen',
      snack: 'Snacks',
      addFood: 'Lebensmittel hinzufügen',
      logSleep: 'Schlaf erfassen',
      water: 'Wasser',
      sleepHours: 'Std. Schlaf',
      restfulness: 'Erholsamkeit',
    },
    mind: {
      title: 'geist.',
      subtitle: 'kontemplative Erdung, geistiges Studium, tiefe Beziehungen & persönliche Weisheit.',
      rituals: 'Rituale',
      intellect: 'Intellekt',
      philia: 'Philia',
      advisor: 'Berater',
      contemplativeGrounding: 'kontemplative Erdung',
      morningIntention: 'Morgenabsicht',
      morningSubtitle: 'Kontrolle & Hindernisvorschau',
      writeMorning: 'Morgenabsicht schreiben',
      eveningAudit: 'Abendrückblick',
      eveningSubtitle: 'Ehrliche Bilanz ohne Schuldgefühl',
      completeEvening: 'Abendrückblick abschließen',
      freeformEntry: 'Freier Eintrag',
      archive: 'Reflexionsarchiv',
      archiveEmpty: 'Deine Reflexionen erscheinen hier. Beginne mit einer Morgenabsicht für klaren Fokus.',
      worksInStudy: 'Aktuelle Studienwerke',
      recordWork: 'Werk erfassen',
      meaningfulConnections: 'Wertvolle Verbindungen',
      addPerson: 'Person hinzufügen',
      socraticCounsel: 'Sokratische Systemberatung',
      diagnosticFocus: 'Aktueller Diagnosefokus',
      nextLever: 'Der nächste entscheidende Hebel',
    },
    systems: {
      title: 'systeme.',
      subtitle: 'Gewohnheiten, Verhaltensreibung & tägliche Betriebsarchitektur.',
      habits: 'Gewohnheiten',
      frictionEngine: 'Reibungs-Engine',
      organization: 'Organisation',
      activeHabits: 'Aktive Gewohnheiten',
      addHabit: 'Gewohnheit erstellen',
      frictionTip: 'Umgebungsdesign',
      tasks: 'Aufgaben',
    },
    progress: {
      title: 'fortschritt.',
      subtitle: 'Verlauf, körperliche Entwicklung & systemische Beständigkeit.',
      physical: 'Körperlich',
      contemplative: 'Kontemplativ',
      systems: 'Systeme',
      weightTdee: 'Gewicht & Umsatz',
      strength: 'Kraft',
      cardio: 'Cardio',
      adaptiveExpenditure: 'Adaptiver Energieumsatz',
      reviewTarget: 'Vorgeschlagenes Kalorienziel prüfen',
      bodyWeightTrend: 'Körpergewicht & Trend',
      recordWeighIn: 'Gewicht eintragen',
      strengthVolume: 'Kraftvolumen-Entwicklung',
      cardioPerformance: 'Cardio-Bestleistungen',
      contemplativeCadence: 'Kontemplative Kadenz',
      habitExecution: 'Gewohnheitsausführung',
    },
    food: {
      searchPlaceholder: 'Lebensmittel oder Grundnahrungsmittel suchen (Reis, Bohnen, Eier, Brot)...',
      estimateWithAi: 'Mahlzeit mit Gemini KI schätzen',
      offlineEstimate: 'Offline schätzen (kostenlos)',
      barcodeScan: 'Barcode scannen',
      recentFoods: 'Letzte Lebensmittel',
      favorites: 'Favoriten',
      brazilianStaples: 'Brasilianische Grundnahrungsmittel (TACO)',
    },
    fasting: {
      title: 'Intervallfasten',
      startFast: 'Fasten starten',
      endFast: 'Fasten beenden',
      cancelFast: 'Abbrechen',
      editStart: 'Start bearbeiten',
      protocol: 'Protokoll',
      custom: 'Benutzerdefiniert',
      fastingHours: 'Fasten (h)',
      eatingHours: 'Essfenster (h)',
      elapsed: 'Vergangen',
      remaining: 'Verbleibend',
      overtime: 'Überzeit',
      eatingWindowOpen: 'Essfenster offen',
      eatingWindowClosed: 'Bereit zum Fasten',
      targetReached: 'Ziel erreicht',
      history: 'Fastenverlauf',
      noHistory: 'Noch kein Fasten protokolliert.',
      completed: 'Abgeschlossen',
      endedEarly: 'Früh beendet',
      activeFast: 'Fasten aktiv',
    },
  },

  it: {
    common: {
      today: 'Oggi',
      save: 'Salva',
      cancel: 'Annulla',
      delete: 'Elimina',
      edit: 'Modifica',
      close: 'Chiudi',
      add: 'Aggiungi',
      done: 'Fatto',
      pending: 'In sospeso',
      all: 'Tutto',
      search: 'Cerca',
      streak: 'serie',
      days: 'giorni',
      settings: 'Impostazioni',
      profile: 'Profilo di vita',
      language: 'Lingua',
      theme: 'Tema',
      light: 'Chiaro',
      dark: 'Scuro',
      cloudSync: 'Sincronia cloud',
      localFirst: 'Locale prima',
      brandTagline: 'Un sistema personale per vivere bene',
    },
    nav: {
      progress: 'progressi',
      systems: 'sistemi',
      today: 'oggi',
      body: 'corpo',
      food: 'cibo',
      train: 'allen.',
      mind: 'mente',
    },
    today: {
      goodMorning: 'Buongiorno',
      goodAfternoon: 'Buon pomeriggio',
      goodEvening: 'Buonasera',
      friend: 'Amico',
      dailyIntention: 'Intenzione deliberata del giorno',
      dailyIntentionPrompt: 'Su cosa scegli di concentrarti oggi? (es. Presenza calma, focus disciplinato)',
      refine: 'Affina',
      setIntention: 'Imposta intenzione',
      disciplines: 'Discipline di oggi',
      priorityTasks: 'Attività prioritarie',
      trainingPlan: 'Piano di allenamento fisico',
      restDay: 'Giorno di riposo e recupero',
      trainingDay: 'Sessione programmata',
      startWorkout: 'Inizia allenamento',
      activeWorkoutInProgress: 'Allenamento in corso',
      quickLogPlaceholder: 'Inserimento rapido: "500ml acqua", "peso 75kg", "corsa 5km 25min", "2 uova e pane"...',
      flourishSignals: {
        mind: 'Mente',
        sleep: 'Sonno',
        habits: 'Abitudini',
        nutrition: 'Nutrizione',
      },
    },
    body: {
      title: 'corpo.',
      subtitle: 'il tempio fisico — nutrizione, allenamento atletico e sonno ristoratore.',
      nutrition: 'Nutrizione',
      training: 'Allenamento',
      recovery: 'Recupero',
      calories: 'Calorie',
      protein: 'Proteine',
      carbs: 'Carboidrati',
      fat: 'Grassi',
      intake: 'apporto',
      target: 'obiettivo',
      breakfast: 'Colazione',
      lunch: 'Pranzo',
      dinner: 'Cena',
      snack: 'Spuntini',
      addFood: 'Aggiungi alimento',
      logSleep: 'Registra sonno',
      water: 'Acqua',
      sleepHours: 'ore di sonno',
      restfulness: 'qualità del riposo',
    },
    mind: {
      title: 'mente.',
      subtitle: 'radicamento contemplativo, studio intellettuale, legami profondi e saggezza personale.',
      rituals: 'Rituali',
      intellect: 'Intelletto',
      philia: 'Philia',
      advisor: 'Consigliere',
      contemplativeGrounding: 'radicamento contemplativo',
      morningIntention: 'Intenzione mattutina',
      morningSubtitle: 'Controllo e previsione degli ostacoli',
      writeMorning: 'Scrivi intenzione mattutina',
      eveningAudit: 'Bilancio serale',
      eveningSubtitle: 'Revisione onesta senza sensi di colpa',
      completeEvening: 'Completa bilancio serale',
      freeformEntry: 'Voce libera',
      archive: 'Archivio delle riflessioni',
      archiveEmpty: 'Le tue riflessioni appariranno qui. Inizia con un’intenzione mattutina per dare direzione alla giornata.',
      worksInStudy: 'Opere attualmente in studio',
      recordWork: 'Registra opera',
      meaningfulConnections: 'Connessioni significative',
      addPerson: 'Aggiungi persona',
      socraticCounsel: 'Consiglio socratico dei sistemi',
      diagnosticFocus: 'Focus diagnostico attuale',
      nextLever: 'La prossima leva decisiva',
    },
    systems: {
      title: 'sistemi.',
      subtitle: 'abitudini, ingegneria dell’attrito comportamentale e architettura operativa.',
      habits: 'Abitudini',
      frictionEngine: 'Motore di attrito',
      organization: 'Organizzazione',
      activeHabits: 'Abitudini attive',
      addHabit: 'Crea abitudine',
      frictionTip: 'Design dell’ambiente',
      tasks: 'Attività',
    },
    progress: {
      title: 'progressi.',
      subtitle: 'traiettoria, evoluzione fisica e costanza sistemica.',
      physical: 'Fisico',
      contemplative: 'Contemplativo',
      systems: 'Sistemi',
      weightTdee: 'Peso e spesa',
      strength: 'Forza',
      cardio: 'Cardio',
      adaptiveExpenditure: 'Dispendio energetico adattivo',
      reviewTarget: 'Rivedi obiettivo calorico proposto',
      bodyWeightTrend: 'Peso corporeo e tendenza',
      recordWeighIn: 'Registra pesata',
      strengthVolume: 'Progressione volume di forza',
      cardioPerformance: 'Record personali cardio',
      contemplativeCadence: 'Cadenza contemplativa',
      habitExecution: 'Esecuzione delle abitudini',
    },
    food: {
      searchPlaceholder: 'Cerca alimenti o piatti base (riso, fagioli, uova, pane)...',
      estimateWithAi: 'Stima pasto con IA Gemini',
      offlineEstimate: 'Stima offline (costo zero)',
      barcodeScan: 'Scansiona codice a barre',
      recentFoods: 'Alimenti recenti',
      favorites: 'Preferiti',
      brazilianStaples: 'Alimenti base brasiliani (TACO)',
    },
    fasting: {
      title: 'Digiuno Intermittente',
      startFast: 'Inizia Digiuno',
      endFast: 'Termina Digiuno',
      cancelFast: 'Annulla',
      editStart: 'Modifica Inizio',
      protocol: 'Protocollo',
      custom: 'Personalizzato',
      fastingHours: 'Digiuno (h)',
      eatingHours: 'Finestra (h)',
      elapsed: 'Trascorso',
      remaining: 'Rimanente',
      overtime: 'Extra',
      eatingWindowOpen: 'Finestra alimentare aperta',
      eatingWindowClosed: 'Pronto per digiunare',
      targetReached: 'Obiettivo raggiunto',
      history: 'Storico Digiuni',
      noHistory: 'Nessun digiuno registrato.',
      completed: 'Completato',
      endedEarly: 'Terminato prima',
      activeFast: 'Digiuno attivo',
    },
  },

  es: {
    common: {
      today: 'Hoy',
      save: 'Guardar',
      cancel: 'Cancelar',
      delete: 'Eliminar',
      edit: 'Editar',
      close: 'Cerrar',
      add: 'Añadir',
      done: 'Hecho',
      pending: 'Pendiente',
      all: 'Todo',
      search: 'Buscar',
      streak: 'racha',
      days: 'días',
      settings: 'Ajustes',
      profile: 'Perfil de vida',
      language: 'Idioma',
      theme: 'Tema',
      light: 'Claro',
      dark: 'Oscuro',
      cloudSync: 'Sincronización nube',
      localFirst: 'Local primero',
      brandTagline: 'Un sistema personal para vivir bien',
    },
    nav: {
      progress: 'progreso',
      systems: 'sistemas',
      today: 'hoy',
      body: 'cuerpo',
      food: 'comida',
      train: 'entreno',
      mind: 'mente',
    },
    today: {
      goodMorning: 'Buenos días',
      goodAfternoon: 'Buenas tardes',
      goodEvening: 'Buenas noches',
      friend: 'Amigo',
      dailyIntention: 'Intención deliberada del día',
      dailyIntentionPrompt: '¿En qué eliges enfocarte hoy? (ej. Presencia serena, disciplina constante)',
      refine: 'Refinar',
      setIntention: 'Definir intención',
      disciplines: 'Disciplinas de hoy',
      priorityTasks: 'Tareas prioritarias',
      trainingPlan: 'Plan de entrenamiento físico',
      restDay: 'Día de descanso y recuperación',
      trainingDay: 'Sesión programada',
      startWorkout: 'Iniciar entrenamiento',
      activeWorkoutInProgress: 'Entrenamiento en curso',
      quickLogPlaceholder: 'Registro rápido: "500ml agua", "peso 75kg", "carrera 5km 25min", "2 huevos y pan"...',
      flourishSignals: {
        mind: 'Mente',
        sleep: 'Sueño',
        habits: 'Hábitos',
        nutrition: 'Nutrición',
      },
    },
    body: {
      title: 'cuerpo.',
      subtitle: 'el templo físico — nutrición, entrenamiento atlético y sueño reparador.',
      nutrition: 'Nutrición',
      training: 'Entrenamiento',
      recovery: 'Recuperación',
      calories: 'Calorías',
      protein: 'Proteínas',
      carbs: 'Carbohidratos',
      fat: 'Grasas',
      intake: 'ingesta',
      target: 'objetivo',
      breakfast: 'Desayuno',
      lunch: 'Almuerzo',
      dinner: 'Cena',
      snack: 'Meriendas',
      addFood: 'Añadir alimento',
      logSleep: 'Registrar sueño',
      water: 'Agua',
      sleepHours: 'h de sueño',
      restfulness: 'calidad del descanso',
    },
    mind: {
      title: 'mente.',
      subtitle: 'arraigo contemplativo, estudio intelectual, vínculos profundos y sabiduría personal.',
      rituals: 'Rituales',
      intellect: 'Intelecto',
      philia: 'Philia',
      advisor: 'Consejero',
      contemplativeGrounding: 'arraigo contemplativo',
      morningIntention: 'Intención matinal',
      morningSubtitle: 'Control y anticipación de obstáculos',
      writeMorning: 'Escribir intención matinal',
      eveningAudit: 'Auditoría nocturna',
      eveningSubtitle: 'Revisión honesta sin culpa',
      completeEvening: 'Completar auditoría nocturna',
      freeformEntry: 'Entrada libre',
      archive: 'Archivo de reflexiones',
      archiveEmpty: 'Tus reflexiones aparecerán aquí. Empieza con una intención matinal para fijar un rumbo deliberado.',
      worksInStudy: 'Obras actualmente en estudio',
      recordWork: 'Registrar obra',
      meaningfulConnections: 'Conexiones significativas',
      addPerson: 'Añadir persona',
      socraticCounsel: 'Consejo socrático de sistemas',
      diagnosticFocus: 'Enfoque diagnóstico actual',
      nextLever: 'La siguiente palanca decisiva',
    },
    systems: {
      title: 'sistemas.',
      subtitle: 'hábitos, ingeniería de fricción conductual y arquitectura diaria.',
      habits: 'Hábitos',
      frictionEngine: 'Motor de fricción',
      organization: 'Organización',
      activeHabits: 'Hábitos activos',
      addHabit: 'Crear hábito',
      frictionTip: 'Diseño del entorno',
      tasks: 'Tareas',
    },
    progress: {
      title: 'progreso.',
      subtitle: 'trayectoria, evolución física y constancia sistémica.',
      physical: 'Físico',
      contemplative: 'Contemplativo',
      systems: 'Sistémico',
      weightTdee: 'Peso y gasto',
      strength: 'Fuerza',
      cardio: 'Cardio',
      adaptiveExpenditure: 'Gasto energético adaptativo',
      reviewTarget: 'Revisar objetivo calórico propuesto',
      bodyWeightTrend: 'Peso corporal y tendencia',
      recordWeighIn: 'Registrar pesaje',
      strengthVolume: 'Progresión de volumen de fuerza',
      cardioPerformance: 'Marcas personales de cardio',
      contemplativeCadence: 'Cadencia contemplativa',
      habitExecution: 'Ejecución de hábitos',
    },
    food: {
      searchPlaceholder: 'Buscar alimentos o básicos (arroz, frijoles, huevos, pan)...',
      estimateWithAi: 'Estimar comida con IA Gemini',
      offlineEstimate: 'Estimar sin conexión (costo cero)',
      barcodeScan: 'Escanear código de barras',
      recentFoods: 'Alimentos recientes',
      favorites: 'Favoritos',
      brazilianStaples: 'Alimentos básicos brasileños (TACO)',
    },
    fasting: {
      title: 'Ayuno Intermitente',
      startFast: 'Iniciar Ayuno',
      endFast: 'Finalizar Ayuno',
      cancelFast: 'Cancelar',
      editStart: 'Editar Inicio',
      protocol: 'Protocolo',
      custom: 'Personalizado',
      fastingHours: 'Ayuno (h)',
      eatingHours: 'Ventana (h)',
      elapsed: 'Transcurrido',
      remaining: 'Restante',
      overtime: 'Tiempo extra',
      eatingWindowOpen: 'Ventana alimentaria abierta',
      eatingWindowClosed: 'Listo para ayunar',
      targetReached: 'Meta alcanzada',
      history: 'Historial de Ayunos',
      noHistory: 'Aún no hay ayunos registrados.',
      completed: 'Completado',
      endedEarly: 'Finalizado antes',
      activeFast: 'Ayuno activo',
    },
  },
};

/**
 * Resolve the user's preferred language, falling back to navigator locale.
 */
export function resolveInitialLanguage(savedPreference?: string): SupportedLanguage {
  if (
    savedPreference === 'en' ||
    savedPreference === 'pt-BR' ||
    savedPreference === 'fr' ||
    savedPreference === 'de' ||
    savedPreference === 'it' ||
    savedPreference === 'es'
  ) {
    return savedPreference;
  }
  if (typeof navigator !== 'undefined' && navigator.language) {
    const lower = navigator.language.toLowerCase();
    if (lower.startsWith('pt')) return 'pt-BR';
    if (lower.startsWith('fr')) return 'fr';
    if (lower.startsWith('de')) return 'de';
    if (lower.startsWith('it')) return 'it';
    if (lower.startsWith('es')) return 'es';
  }
  return 'en';
}

/**
 * Hook or helper to retrieve translation bundle.
 */
export function getTranslations(lang: SupportedLanguage = 'en'): TranslationDictionary {
  return TRANSLATIONS[lang] || TRANSLATIONS.en;
}
