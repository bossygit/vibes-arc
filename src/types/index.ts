export interface Identity {
    id: number;
    name: string;
    description?: string;
    color: string;
    createdAt: string;
    /** Croyances fondamentales que cette identité incarne */
    coreBeliefs?: string[];
    /** Pratiques quotidiennes associées à cette identité */
    dailyPractices?: string[];
    /** Habitude déclaratives (texte libre) associées à cette identité */
    habits?: string[];
    /** Citations inspirantes liées à cette identité */
    quotes?: string[];
    /** Signaux comportementaux observables (traits de personnalité) */
    behavioralSignals?: string[];
}

export type HabitPillar = 'action' | 'organisation' | 'pensee';

export interface Habit {
    /** Par quoi l'habitude construit l'identité */
    pillar?: HabitPillar;
    id: number;
    name: string;
    type: 'start' | 'stop';
    totalDays: number;
    linkedIdentities: number[];
    progress: boolean[];
    createdAt: string;
    /**
     * Index (par rapport à `startDate` dans `dateUtils`) à partir duquel l’habitude devient “active”.
     * Si absent (données historiques), on le déduit de `createdAt`.
     */
    startDayIndex?: number;
    /** Clé logique pour le système de milestones (ex: meditation, gratitude) */
    milestoneKey?: string;
}

export interface HabitStats {
    completed: number;
    percentage: number;
    currentStreak: number;
    longestStreak: number;
    streaks: Streak[];
    totalDays: number;
}

export interface Streak {
    length: number;
    startDate: string;
    endDate: string;
}

/**
 * Vues de l'application.
 * - `arc` : accueil « Mon Arc » (le cycle Vision → Identité → Action → Évolution)
 * - `hub*` : page d'entrée de chacune des 4 étapes
 * - les autres clés sont les modules, rattachés à une étape dans `src/config/arc.ts`
 */
export type ViewType =
    | 'arc' | 'hubVision' | 'hubIdentity' | 'hubAction' | 'hubEvolution'
    | 'dashboard' | 'identities' | 'addHabit' | 'habitDetail' | 'rewards' | 'templates' | 'magicGratitude' | 'moneyMindset' | 'focusWheel' | 'priming' | 'environment' | 'manifestation' | 'coachChat' | 'accountSettings' | 'innerChild' | 'karmicGarden' | 'voieControle' | 'focusHold' | 'tribunal' | 'moodCheckin' | 'visualizations' | 'pivotCoach' | 'dailyAlignment' | 'lifeExperiments' | 'vibesInsights' | 'segmentIntending' | 'journal' | 'nutrition' | 'coherence'
    | 'innerWorld' | 'desireSymbols' | 'appreciation' | 'report2026';

export interface AppState {
    identities: Identity[];
    habits: Habit[];
    view: ViewType;
    selectedHabitId: number | null;
}

// ===== Priming My Brain (système nerveux) =====

export type NervousSystemState = 'calme' | 'tension' | 'agitation' | 'shutdown';

export interface PrimingTemplate {
    id: string;
    title: string;
    durationMin: number; // 3..10
    intent: 'sécurité' | 'focus' | 'discipline' | 'sobriété' | 'abondance';
    steps: string[];
    safetyNote?: string;
}

export interface PrimingSession {
    id: string;
    createdAt: string; // ISO
    templateId: string;
    templateTitle: string;
    durationMin: number;
    goal?: string; // ex: 5 000 000 FCFA
    identityId?: number;
    identityName?: string;
    preState: NervousSystemState;
    preIntensity: number; // 0..4
    postState: NervousSystemState;
    postIntensity: number; // 0..4
    nextAction?: string; // prochaine action business (2 minutes)
    notes?: string;
}

// ===== Design de l'environnement =====

export type EnvironmentRiskLevel = 0 | 1 | 2 | 3 | 4; // 0 = neutre, 4 = très risqué (déclencheurs)

export interface EnvironmentMap {
    id: string;
    name: string; // ex: Lit, Bureau, Téléphone
    room?: string; // ex: Chambre, Salon
    riskLevel: EnvironmentRiskLevel;
    createdAt: string; // ISO
    updatedAt: string; // ISO
    desiredBehaviors: string[]; // comportements souhaités
    avoidBehaviors: string[]; // comportements à éviter
    transitionRituals: string[]; // rituels courts (30-120s)
    notes?: string;
}

// Extensions motivation/gamification
export interface Reward {
    id: number;
    title: string;
    cost: number; // points requis
    createdAt: string;
    claimedAt?: string;
}

export interface Challenge {
    id: number;
    title: string;
    targetDays: number; // objectif sur la semaine courante
    progressDays: number; // rempli dynamiquement
    weekStartISO: string; // ISO date du lundi de la semaine
    completedAt?: string;
}

export interface GamificationState {
    points: number;
    rewards: Reward[];
    challenges: Challenge[];
}

export type SkipsByHabit = Record<number, number[]>; // habitId -> liste d'index de jours sautés

export type NotificationChannel = 'none' | 'telegram' | 'whatsapp';

export interface UserPrefs {
    notifEnabled: boolean;
    notifHour: number; // 0..23
    notifTimezone: string;
    notifChannel: NotificationChannel;
    telegramChatId?: string;
    telegramUsername?: string;
    whatsappNumber?: string;
    weeklyEmailEnabled: boolean;
    weeklyEmailDay: number; // 0 = dimanche, 1 = lundi, ..., 6 = samedi
    weeklyEmailHour: number; // heure d'envoi (0-23)
    lastNotifSentAt?: string;
}

export interface HabitTemplate {
    id: string;
    name: string;
    type: 'start' | 'stop';
    category: 'screens' | 'substances' | 'movement' | 'connection' | 'routine';
    description: string;
    suggestedDuration: number[];
    advice: string[];
    difficulty: 'easy' | 'medium' | 'hard';
    icon: string;
}

export interface IdentityTemplate {
    id: string;
    name: string;
    author: string;
    book?: string;
    description: string;
    coreBeliefs: string[];
    dailyPractices: string[];
    habits: string[];
    quotes: string[];
    color: string;
    icon: string;
    difficulty: 'beginner' | 'intermediate' | 'advanced';
}

// ===== Milestones =====

export type MilestoneDomain = 'routine' | 'health' | 'manifestation';

export type MilestoneType =
    | 'streak'
    | 'same_day_combo'
    | 'parallel_combo'
    | 'identity_score'
    | 'weekly_frequency'
    | 'identity_composite';

export interface ParallelComboRule {
    habitKey: string;
    minStreak: number;
}

export interface MilestoneDefinition {
    id: string;
    title: string;
    description: string;
    domain: MilestoneDomain;
    /** Patterns pour matcher une identité par nom (insensible à la casse) */
    identityNameMatch?: string[];
    type: MilestoneType;
    threshold: number;
    habitKeys: string[];
    parallelRules?: ParallelComboRule[];
    weeklyMinPerWeek?: number;
    weeklyWeeks?: number;
    emoji: string;
    celebrationMessage?: string;
    telegramMessage?: string;
}

export type MilestoneStatus = 'locked' | 'in_progress' | 'achieved';

export interface MilestoneAchievement {
    milestoneId: string;
    achievedAt: string;
    notifiedAt?: string;
}

export interface MilestoneProgress {
    definition: MilestoneDefinition;
    current: number;
    target: number;
    percent: number;
    status: MilestoneStatus;
    achievedAt?: string;
    identityName?: string;
}

export interface PendingMilestoneCelebration {
    title: string;
    message: string;
    emoji: string;
    milestoneId: string;
}

// ============================================================
// VIBES ARC v2 — Tribunal de la Vie + Nature Vibratoire
// Architecture : Désir → Identité → Signaux → Preuves → Score
// ============================================================

// ---- Désir ----

export type DesireStatus = 'active' | 'closed';

export type DesireType = 'avoir' | 'être';

export interface Desire {
    id: number;
    title: string;                    // "Générer 10 000 000 FCFA" | "Être en paix avec mon passé"
    type: DesireType;
    description?: string;
    target?: string;                  // Valeur mesurable (ex: "10 000 000 FCFA")
    linkedIdentityIds: number[];      // Les identités requises pour recevoir ce désir (multi)
    requiredHabitIds: number[];       // 🆕 Habitudes qui, cochées ENSEMBLE, produisent un témoin journalier
    motivation?: MotivationData;      // Données motivationnelles (raisons, NLP, etc.)
    status?: DesireStatus;            // 'active' = en cours, 'closed' = dossier gagné
    createdAt: string;
    updatedAt?: string;
}

// ============================================================
// Système de motivation (psychologie comportementale + NLP)
// ============================================================

export interface Reason {
    id: string;                       // uuid v4 généré côté client
    text: string;                     // "Pour financer l'éducation de mes enfants"
    category: 'pleasure' | 'pain';   // Plaisir à gagner ou douleur à éviter (Tony Robbins)
    emotionTag?: EmotionalFrequency;  // Émotion associée (échelle 1-22)
    intensity: number;                // 1-10 : à quel point cette raison te motive
}

export interface MotivationData {
    reasons: Reason[];                // Liste des raisons
    futureSelf: string;               // Description de la personne que tu deviens (NLP Future Pacing)
    whatAtStake: string;              // Ce que tu perds si tu n'agis pas (Loss Aversion)
    anchorTrigger: string;            // Ancre NLP : geste, mot, respiration
    implementationIntention: string;  // "Quand [déclencheur], je ferai [action]" (Gollwitzer)
    whoIsItFor: string;               // Pour qui tu fais ça (amplification de l'engagement)
    firstStep: string;                // Prochaine action immédiate (Zeigarnik)
}

// ---- Fréquence vibratoire (Esther Hicks — 22 niveaux) ----

/**
 * Échelle de guidance émotionnelle d'Abraham Hicks (Ask and It Is Given, Process #22).
 *
 * IMPORTANT : 1 = état le plus élevé (Joie), 22 = état le plus bas (Dépression/Peur).
 * Plus le score est bas, plus tu es aligné avec ta Source.
 */
export type EmotionalFrequency = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17 | 18 | 19 | 20 | 21 | 22;

export const EMOTIONAL_LABELS: Record<number, string> = {
    1: 'Joie / Connaissance / Liberté / Amour',
    2: 'Passion',
    3: 'Enthousiasme / Ardeur / Bonheur',
    4: 'Attente positive / Croyance',
    5: 'Optimisme',
    6: 'Espoir',
    7: 'Contentement',
    8: 'Ennui',
    9: 'Pessimisme',
    10: 'Frustration / Irritation / Impatience',
    11: 'Accablement',
    12: 'Déception',
    13: 'Doute',
    14: 'Inquiétude',
    15: 'Blâme',
    16: 'Découragement',
    17: 'Colère',
    18: 'Vengeance',
    19: 'Haine / Rage',
    20: 'Jalousie',
    21: 'Insécurité / Culpabilité / Indignité',
    22: 'Peur / Chagrin / Dépression / Impuissance',
};

/**
 * Alignement : score 1-7 (Joie → Contentement)
 * Résistance : score 15-22 (Blâme → Dépression)
 */
export function isAligned(score: EmotionalFrequency): boolean {
    return score <= 7;
}

export function isResisting(score: EmotionalFrequency): boolean {
    return score >= 15;
}

export function getAlignmentZone(score: EmotionalFrequency): 'alignement' | 'neutre' | 'résistance' {
    if (score <= 7) return 'alignement';
    if (score >= 15) return 'résistance';
    return 'neutre';
}

// ---- Check-in vibratoire quotidien ----

export interface DailyMood {
    id: number;
    date: string;                    // ISO date (YYYY-MM-DD)
    score: EmotionalFrequency;       // 1-10
    dominantEmotion?: string;        // "anxiété", "gratitude", "frustration"...
    notes?: string;
    causes?: string;                 // ce qui a influencé cet état (contexte, triggers)
    createdAt: string;
}

// ---- Accusateur (anti-habitude) ----

export interface Accuser {
    id: number;
    name: string;                    // "Scrolling avant de dormir", "Dépense impulsive"
    linkedDesireId: number;
    totalDays: number;
    progress: boolean[];             // true = l'accusation a eu lieu ce jour-là
    createdAt: string;
    startDayIndex?: number;
}

// ---- Preuves du jour (par Désir) ----

export interface DailyEvidence {
    date: string;                     // ISO date
    desireId: number;
    signalsCompleted: number;         // Nombre de signaux cochés
    signalsTotal: number;             // Nombre total de signaux
    moodScore: EmotionalFrequency;   // Fréquence vibratoire du jour
    accusatorsActive: number;         // Nombre d'accusateurs actifs
    isAligned: boolean;              // moodScore >= 7
}

// ---- Score de crédibilité (par Désir) ----

export type Verdict = 'favorable' | 'mitigé' | 'défavorable';

export interface CredibilityScore {
    desireId: number;
    actionScore: number;              // % de signaux complétés (0-100)
    alignmentScore: number;           // % de jours alignés (mood >= 7)
    accuserPenalty: number;           // % de jours avec accusateurs actifs (0-100)
    total: number;                    // Score composite (0-100)
    verdict: Verdict;                 // favorable: >=70 | mitigé: 40-69 | défavorable: <40
    periodDays: number;               // Nombre de jours analysés
}

export function getVerdict(total: number): Verdict {
    if (total >= 70) return 'favorable';
    if (total >= 40) return 'mitigé';
    return 'défavorable';
}

export const VERDICT_LABELS: Record<Verdict, string> = {
    favorable: 'Dossier solide — le Tribunal penche en ta faveur',
    mitigé: 'Dossier incomplet — le Tribunal attend plus de preuves',
    défavorable: 'Dossier faible — les accusateurs dominent',
};

// ============================================================
// Tribunal des Témoins (Witness System)
// ============================================================

export type WitnessLevel = 'daily' | 'weekly' | 'monthly' | 'yearly';

/** Un jour où toutes les habitudes requises pour un Désir ont été cochées (ou pas). */
export interface DailyWitness {
    date: string;                    // ISO date (YYYY-MM-DD)
    desireId: number;
    isComplete: boolean;             // true = TOUTES les habitudes requises cochées
    completedHabitIds: number[];     // lesquelles ont été faites
    missingHabitIds: number[];       // lesquelles manquent
    /** true si le jour est incomplet → le jour devient un accusateur */
    isAccuser: boolean;
}

/** Consolidation de 7 DailyWitness consécutifs. */
export interface WeeklyWitness {
    weekStart: string;               // ISO date du lundi de cette semaine
    desireId: number;
    isComplete: boolean;             // true = 7 daily witnesses consécutifs
    dailyCount: number;              // combien de jours avec témoin sur 7
    /** true si < 7 → accusateur-semaine */
    isAccuser: boolean;
}

/** Consolidation de 4 WeeklyWitness consécutifs. */
export interface MonthlyWitness {
    monthStart: string;              // ISO date du 1er du mois
    desireId: number;
    isComplete: boolean;             // true = 4 weekly witnesses consécutifs
    weeklyCount: number;             // combien de semaines avec témoin sur 4
    /** true si < 4 → accusateur-mois */
    isAccuser: boolean;
}

/** L'arbre complet des témoins pour un Désir. */
export interface WitnessTree {
    desireId: number;
    daily: DailyWitness[];           // 7 derniers jours (du plus ancien au plus récent)
    weekly: WeeklyWitness[];         // 4 dernières semaines
    monthly: MonthlyWitness[];       // mois en cours et précédents
    yearly?: YearlyWitness[];        // années accumulées
    /** Le plus haut niveau où un témoin complet existe. null = accusateurs à tous les niveaux. */
    highestWitnessLevel: WitnessLevel | null;
}

/** Consolidation de 12 MonthlyWitness (année complète de témoins). */
export interface YearlyWitness {
    yearStart: string;                // ISO date du 1er janvier
    desireId: number;
    isComplete: boolean;             // true = 12 monthly witnesses complètes
    monthlyCount: number;             // combien de mois avec témoin sur l'année
    /** true si < 12 → accusateur-année */
    isAccuser: boolean;
}

// ---- Vue "Tribunal" (dashboard par Désir) ----

export interface DesireDashboard {
    desire: Desire;
    identityNames: string[];
    signals: { id: number; name: string; streak: number; completionRate: number }[];
    accusators: { id: number; name: string; activeDays: number }[];
    credibility: CredibilityScore;
    recentEvidence: DailyEvidence[];   // 7 derniers jours
}

// ============================================================
// Couche de visualisation immersive (Vibes World / VibesCanvas)
// Types d'agrégation lisant le store existant (additif, Phase 1).
// Le "Signal" du cahier des charges = Habit du modèle de données.
// ============================================================

/** Nœud Identité dans la visualisation (planète de la constellation). */
export interface VizIdentityNode {
    id: number;
    name: string;
    color: string;
    signalIds: number[];          // habitudes liées
    completedSignals: number;     // habitudes ayant au moins 1 jour coché
    totalSignals: number;
    evidenceCount: number;        // total des progress entries cochées
    consistency: number;          // % complétion (0-100)
}

/** Nœud Désir agrégé pour UniverseMode / TribunalMode. */
export interface VizDesireNode {
    id: number;
    title: string;
    type: DesireType;
    identityNodes: VizIdentityNode[];
    evidenceCount: number;        // total des preuves cumulées sur toutes les identités
}

/** Objet de données unique passé au moteur de visualisation (le "VibesCanvas"). */
export interface VibesData {
    desires: VizDesireNode[];
    identities: Identity[];
    habits: Habit[];
    accusers: Accuser[];
    dailyMoods: DailyMood[];
}

// ============================================================
// D15 — Daily Alignment (Morning Intention → Evening Evidence)
// ============================================================

export type AlignmentPhase = 'morning' | 'evening';

export interface MorningIntention {
    desireId: number;
    desireTitle: string;
    intention: string;               // La phrase d'intention : "Aujourd'hui, je choisis d'incarner..."
    signalIds: number[];              // Les signaux (habitudes) que je m'engage à honorer
    createdAt: string;                // ISO timestamp
}

export interface EveningEvidence {
    signalsCompleted: number;         // Nombre de signaux cochés sur ceux engagés
    signalsTotal: number;             // Nombre total de signaux engagés le matin
    moodScore: number;                // Auto-évaluation rapide (1-10) — pas l'échelle 22 niveaux
    moodNote: string;                 // "Pourquoi cette vibe aujourd'hui ?"
    evidenceStatement: string;        // Une phrase : "J'ai prouvé X aujourd'hui"
    createdAt: string;                // ISO timestamp
}

export interface DailyAlignmentEntry {
    date: string;                     // YYYY-MM-DD
    morning: MorningIntention | null;   // null = pas encore fait le matin
    evening: EveningEvidence | null;   // null = pas encore fait le soir
}

export function getAlignmentPhase(hour?: number): AlignmentPhase {
    const h = hour ?? new Date().getHours();
    return h < 15 ? 'morning' : 'evening';
}

// ============================================================
// Segment Intending (Process #11 — Esther Hicks, Ask and It Is Given)
// ============================================================

/** Segment prédéfini du jeu Segment Intending */
export interface PredefinedSegment {
    key: string;
    label: string;
    emoji: string;
}

/** Segments canoniques du fil de journée d'Abraham (pp. 217-224) + variantes utiles */
export const PREDEFINED_SEGMENTS: PredefinedSegment[] = [
    { key: 'wake', label: 'Réveil au lit', emoji: '🛏️' },
    { key: 'morning_prep', label: 'Préparation matinale', emoji: '🚿' },
    { key: 'breakfast', label: 'Repas / Petit-déjeuner', emoji: '🥣' },
    { key: 'phone_call', label: 'Appel téléphonique', emoji: '📞' },
    { key: 'commute', label: 'Trajet / Déplacement', emoji: '🚗' },
    { key: 'work_arrival', label: 'Arrivée au travail', emoji: '🏢' },
    { key: 'deep_work', label: 'Travail profond', emoji: '🧠' },
    { key: 'meeting', label: 'Réunion / Rendez-vous', emoji: '🤝' },
    { key: 'money', label: 'Négociation / Argent', emoji: '💰' },
    { key: 'return_home', label: 'Retour à la maison', emoji: '🏠' },
    { key: 'evening', label: 'Soirée', emoji: '🌙' },
    { key: 'sleep', label: 'Coucher / Sommeil', emoji: '😴' },
];

export interface SegmentIntendingEntry {
    id: number;
    date: string;                    // YYYY-MM-DD
    segmentKey: string;              // clé prédéfinie ou 'custom'
    segmentLabel: string;            // libellé affiché
    context?: string;                // ce qui se passe / ce qui pourrait dérailler
    intentions: string[];            // intentions proposées par l'IA
    chosenIntention?: string;        // intention retenue (une seule par segment)
    outcome?: string;                // retour après le segment
    emotionalSetpoint?: number;      // gate émotionnel 1-22 (idéal 4-11)
    createdAt: string;
}

export interface SegmentIntendingDraft {
    segmentKey: string;
    segmentLabel: string;
    context?: string;
    emotionalSetpoint?: number;
}


// ============================================================
// D17 — Life Experiment Engine
// ============================================================

export type ExperimentStatus = 'draft' | 'active' | 'completed' | 'archived';

export interface ExperimentDayEntry {
    date: string;                         // YYYY-MM-DD
    values: Record<string, number>;       // metric key → score (1-10)
    notes?: string;
}

export interface LifeExperiment {
    id: number;
    title: string;
    hypothesis: string;                   // "Si je fais X, alors Y s'améliore"
    desireId?: number;                    // Lien optionnel vers un Désir
    metrics: string[];                    // Clés des métriques choisies
    startDate: string;                    // YYYY-MM-DD
    endDate: string;                      // startDate + 6 jours (7 jours total)
    status: ExperimentStatus;
    entries: ExperimentDayEntry[];        // JSONB stocké
    conclusion?: string;                  // Réflexion de fin
    createdAt: string;
    updatedAt: string;
}

export interface ExperimentMetricDef {
    key: string;
    label: string;
    icon: string;
    description: string;
}

export const DEFAULT_EXPERIMENT_METRICS: ExperimentMetricDef[] = [
    { key: 'mood', label: 'Humeur', icon: '😊', description: 'État émotionnel général' },
    { key: 'energy', label: 'Énergie', icon: '⚡', description: 'Niveau d\'énergie physique et mentale' },
    { key: 'behavior', label: 'Comportement', icon: '🎯', description: 'Alignement avec les habitudes cibles' },
    { key: 'performance', label: 'Performance', icon: '📈', description: 'Productivité et accomplissements' },
    { key: 'momentum', label: 'Momentum', icon: '🌊', description: 'Élan et confiance dans le processus' },
];

export function getMetricDef(key: string): ExperimentMetricDef {
    return DEFAULT_EXPERIMENT_METRICS.find((m) => m.key === key) ?? {
        key, label: key, icon: '📊', description: '',
    };
}

// ============================================================
// Journal de ressenti quotidien
// Entrées libres, plusieurs par jour, regroupées par date.
// Complémentaire au check-in Fréquence (le score s'affiche en contexte).
// ============================================================

export interface JournalEntry {
    id: number;
    date: string;                    // YYYY-MM-DD
    content: string;                 // le ressenti écrit
    prompt?: string;                 // prompt d'amorçage affiché au moment de l'écriture
    createdAt: string;               // ISO timestamp
    updatedAt?: string;
}

export type JournalMoment = 'matin' | 'après-midi' | 'soir';

/** Moment de la journée selon l'heure locale (matin 5-12h, après-midi 12-18h, soir 18-5h). */
export function getJournalMoment(hour?: number): JournalMoment {
    const h = hour ?? new Date().getHours();
    if (h >= 5 && h < 12) return 'matin';
    if (h >= 12 && h < 18) return 'après-midi';
    return 'soir';
}

/** Prompts d'amorçage optionnels — l'écriture reste libre. */
export const JOURNAL_PROMPTS: Record<JournalMoment, string[]> = {
    matin: [
        "Quel ressenti est là au réveil ?",
        "Qu'est-ce qui occupe ton esprit ce matin ?",
        "Comment te sens-tu dans ton corps en ce début de journée ?",
        "Qu'est-ce qui est présent, là, maintenant ?",
    ],
    'après-midi': [
        "Qu'est-ce qui a influencé ton état depuis ce matin ?",
        "Qu'est-ce qui monte en toi maintenant ?",
        "Où en est ton énergie à cette heure ?",
        "Qu'est-ce qui t'a traversé aujourd'hui ?",
    ],
    soir: [
        "Qu'est-ce qui a marqué ta journée ?",
        "Comment te sens-tu avant de fermer les yeux ?",
        "Qu'est-ce que tu veux déposer ce soir ?",
        "Qu'est-ce qui a nourri ou vidé ton énergie aujourd'hui ?",
    ],
};

