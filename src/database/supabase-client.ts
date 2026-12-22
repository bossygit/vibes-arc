import { createClient } from '@supabase/supabase-js';
import { Identity, Habit, Reward, Challenge, UserPrefs, SkipsByHabit, MilestoneAchievement } from '@/types';
import { todayLocalISO } from '@/utils/dateUtils';
import { windowLength } from '@/utils/habitWindow';
import { getCurrentDayIndex } from '@/utils/habitUtils';

// Types pour Supabase
interface SupabaseIdentity {
    id: number;
    name: string;
    description?: string;
    color?: string;
    created_at: string;
    user_id: string;
    core_beliefs?: string[] | string | null;
    daily_practices?: string[] | string | null;
    habits?: string[] | string | null;
    quotes?: string[] | string | null;
    behavioral_signals?: string[] | string | null;
}

class SupabaseDatabaseClient {
    private static instance: SupabaseDatabaseClient;
    private supabase;

    private constructor() {
        const supabaseUrl = (import.meta as any).env.VITE_SUPABASE_URL;
        const supabaseKey = (import.meta as any).env.VITE_SUPABASE_ANON_KEY;

        if (!supabaseUrl || !supabaseKey) {
            throw new Error('Variables d\'environnement Supabase manquantes');
        }

        this.supabase = createClient(supabaseUrl, supabaseKey);
    }

    public static getInstance(): SupabaseDatabaseClient {
        if (!SupabaseDatabaseClient.instance) {
            SupabaseDatabaseClient.instance = new SupabaseDatabaseClient();
        }
        return SupabaseDatabaseClient.instance;
    }

    // ===== SESSION HELPERS (client-side) =====
    async getAccessToken(): Promise<string | null> {
        try {
            const { data } = await this.supabase.auth.getSession();
            return data.session?.access_token ?? null;
        } catch {
            return null;
        }
    }

    // Expose supabase auth helper for internal services (avoid direct property access)
    async getSession() {
        return await this.supabase.auth.getSession();
    }

    // ===== AUTHENTIFICATION =====

    async signUp(email: string, password: string) {
        const { data, error } = await this.supabase.auth.signUp({
            email,
            password,
        });
        return { data, error };
    }

    async signIn(email: string, password: string) {
        const { data, error } = await this.supabase.auth.signInWithPassword({
            email,
            password,
        });
        return { data, error };
    }

    async signOut() {
        const { error } = await this.supabase.auth.signOut();
        return { error };
    }

    async getCurrentUser() {
        const { data: { user } } = await this.supabase.auth.getUser();
        return user;
    }

    // ===== IDENTITIES =====

    async createIdentity(name: string, description?: string, color: string = 'blue', fields?: {
        coreBeliefs?: string[];
        dailyPractices?: string[];
        habits?: string[];
        quotes?: string[];
        behavioralSignals?: string[];
    }): Promise<Identity> {
        const user = await this.getCurrentUser();
        if (!user) throw new Error('Utilisateur non authentifié');

        const { data, error } = await this.supabase
            .from('identities')
            .insert({
                name,
                description,
                color,
                user_id: user.id,
                core_beliefs: fields?.coreBeliefs ?? null,
                daily_practices: fields?.dailyPractices ?? null,
                habits: fields?.habits ?? null,
                quotes: fields?.quotes ?? null,
                behavioral_signals: fields?.behavioralSignals ?? null,
            })
            .select()
            .single();

        if (error) throw error;

        return this.mapIdentity(data);
    }

    // ========== IDENTITIES HELPERS ==========
    private mapIdentity(data: SupabaseIdentity): Identity {
        return {
            id: data.id,
            name: data.name,
            description: data.description,
            color: data.color || 'blue',
            createdAt: data.created_at,
            coreBeliefs: this.parseStringArray(data.core_beliefs),
            dailyPractices: this.parseStringArray(data.daily_practices),
            habits: this.parseStringArray(data.habits),
            quotes: this.parseStringArray(data.quotes),
            behavioralSignals: this.parseStringArray(data.behavioral_signals),
        };
    }

    private parseStringArray(val: string[] | string | null | undefined): string[] | undefined {
        if (val === null || val === undefined) return undefined;
        if (Array.isArray(val)) return val;
        try {
            const parsed = JSON.parse(val);
            return Array.isArray(parsed) ? parsed : undefined;
        } catch {
            return undefined;
        }
    }

    async getIdentities(): Promise<Identity[]> {
        const user = await this.getCurrentUser();
        if (!user) return [];

        const { data, error } = await this.supabase
            .from('identities')
            .select('*')
            .eq('user_id', user.id)
            .order('created_at', { ascending: false });

        if (error) throw error;

        return data.map((item: SupabaseIdentity) => this.mapIdentity(item));
    }

    async updateIdentity(id: number, name: string, description?: string, fields?: {
        coreBeliefs?: string[];
        dailyPractices?: string[];
        habits?: string[];
        quotes?: string[];
        behavioralSignals?: string[];
    }): Promise<boolean> {
        const user = await this.getCurrentUser();
        if (!user) throw new Error('Utilisateur non authentifié');

        const { error } = await this.supabase
            .from('identities')
            .update({
                name,
                description,
                updated_at: new Date().toISOString(),
                core_beliefs: fields?.coreBeliefs ?? null,
                daily_practices: fields?.dailyPractices ?? null,
                habits: fields?.habits ?? null,
                quotes: fields?.quotes ?? null,
                behavioral_signals: fields?.behavioralSignals ?? null,
            } as any)
            .eq('id', id)
            .eq('user_id', user.id);

        return !error;
    }

    async deleteIdentity(id: number): Promise<boolean> {
        const user = await this.getCurrentUser();
        if (!user) throw new Error('Utilisateur non authentifié');

        const { error } = await this.supabase
            .from('identities')
            .delete()
            .eq('id', id)
            .eq('user_id', user.id);

        return !error;
    }

    // ===== HABITS =====

    async createHabit(
        name: string,
        type: 'start' | 'stop',
        totalDays: number,
        linkedIdentities: number[],
        milestoneKey?: string,
        pillar?: Habit['pillar']
    ): Promise<Habit> {
        const user = await this.getCurrentUser();
        if (!user) throw new Error('Utilisateur non authentifié');

        // ⚠️ Anti « naissance inactive » : une habitude dont total_days est ≤ au
        // jour courant aurait une fenêtre déjà passée (startIdx ≥ total_days) et
        // n'apparaîtrait jamais dans les surfaces « aujourd'hui » (cf. bug des
        // habitudes 365 j, octobre 2026). Les durées plus courtes sont donc
        // interprétées comme une durée à partir d'aujourd'hui (ex : 21 → 21 jours).
        const base = new Date(2025, 9, 1);
        base.setHours(0, 0, 0, 0);
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const startIdx = Math.max(0, Math.floor((today.getTime() - base.getTime()) / (1000 * 60 * 60 * 24)));
        const effectiveTotalDays = totalDays <= startIdx ? startIdx + Math.max(1, totalDays) : totalDays;

        // Créer l'habitude
        const { data: habitData, error: habitError } = await this.supabase
            .from('habits')
            .insert({
                name,
                type,
                total_days: effectiveTotalDays,
                user_id: user.id,
                milestone_key: milestoneKey ?? null,
                pillar: pillar ?? null,
            })
            .select()
            .single();

        if (habitError) throw habitError;

        // Lier aux identités
        if (linkedIdentities.length > 0) {
            const links = linkedIdentities.map(identityId => ({
                habit_id: habitData.id,
                identity_id: identityId,
            }));

            const { error: linkError } = await this.supabase
                .from('habit_identities')
                .insert(links);

            if (linkError) throw linkError;
        }

        // Initialiser la progression
        const progressData = Array.from({ length: effectiveTotalDays }, (_, i) => ({
            habit_id: habitData.id,
            day_index: i,
            completed: false,
        }));

        const { error: progressError } = await this.supabase
            .from('habit_progress')
            .insert(progressData);

        if (progressError) throw progressError;

        return {
            id: habitData.id,
            name: habitData.name,
            type: habitData.type,
            totalDays: effectiveTotalDays,
            linkedIdentities,
            progress: new Array(effectiveTotalDays).fill(false),
            createdAt: habitData.created_at,
            milestoneKey: habitData.milestone_key ?? undefined,
            pillar: habitData.pillar ?? undefined,
            startDayIndex: (() => {
                try {
                    const base = new Date(2025, 9, 1);
                    base.setHours(0, 0, 0, 0);
                    const created = new Date(habitData.created_at);
                    created.setHours(0, 0, 0, 0);
                    return Math.max(0, Math.floor((created.getTime() - base.getTime()) / (1000 * 60 * 60 * 24)));
                } catch {
                    return 0;
                }
            })(),
        };
    }

    async getHabits(): Promise<Habit[]> {
        const user = await this.getCurrentUser();
        if (!user) return [];

        // Récupérer les habitudes
        const { data: habits, error: habitsError } = await this.supabase
            .from('habits')
            .select('*')
            .eq('user_id', user.id)
            .order('created_at', { ascending: false });

        if (habitsError) throw habitsError;

        const result: Habit[] = [];

        for (const habit of habits) {
            // Récupérer les identités liées
            const { data: linkedIdentities } = await this.supabase
                .from('habit_identities')
                .select('identity_id')
                .eq('habit_id', habit.id);

            // Récupérer la progression
            const { data: progressData } = await this.supabase
                .from('habit_progress')
                .select('day_index, completed')
                .eq('habit_id', habit.id)
                .order('day_index');

            const progress = new Array(windowLength(habit.total_days, getCurrentDayIndex())).fill(false);
            progressData?.forEach(item => {
                progress[item.day_index] = item.completed;
            });

            result.push({
                id: habit.id,
                name: habit.name,
                type: habit.type,
                totalDays: habit.total_days,
                linkedIdentities: linkedIdentities?.map(item => item.identity_id) || [],
                progress,
                createdAt: habit.created_at,
                milestoneKey: habit.milestone_key ?? undefined,
                pillar: habit.pillar ?? undefined,
                startDayIndex: (() => {
                    try {
                        const base = new Date(2025, 9, 1);
                        base.setHours(0, 0, 0, 0);
                        const created = new Date(habit.created_at);
                        created.setHours(0, 0, 0, 0);
                        return Math.max(0, Math.floor((created.getTime() - base.getTime()) / (1000 * 60 * 60 * 24)));
                    } catch {
                        return 0;
                    }
                })(),
            });
        }

        return result;
    }

    /** Séparé de updateHabit, qui réécrit aussi `milestone_key`. */
    async setHabitPillar(id: number, pillar: Habit['pillar']): Promise<boolean> {
        const user = await this.getCurrentUser();
        if (!user) throw new Error('Utilisateur non authentifié');
        const { error } = await this.supabase
            .from('habits')
            .update({ pillar: pillar ?? null, updated_at: new Date().toISOString() })
            .eq('id', id)
            .eq('user_id', user.id);
        if (error) throw error;
        return true;
    }

    async updateHabit(id: number, updates: Partial<Habit>): Promise<boolean> {
        const user = await this.getCurrentUser();
        if (!user) throw new Error('Utilisateur non authentifié');

        // Mettre à jour l'habitude
        if (updates.name || updates.type || updates.totalDays || updates.milestoneKey !== undefined) {
            const { error } = await this.supabase
                .from('habits')
                .update({
                    name: updates.name,
                    type: updates.type,
                    total_days: updates.totalDays,
                    milestone_key: updates.milestoneKey ?? null,
                    updated_at: new Date().toISOString(),
                })
                .eq('id', id)
                .eq('user_id', user.id);

            if (error) throw error;
        }

        // Mettre à jour les identités liées
        if (updates.linkedIdentities) {
            // Supprimer les anciennes liaisons
            await this.supabase
                .from('habit_identities')
                .delete()
                .eq('habit_id', id);

            // Ajouter les nouvelles liaisons
            if (updates.linkedIdentities.length > 0) {
                const links = updates.linkedIdentities.map(identityId => ({
                    habit_id: id,
                    identity_id: identityId,
                }));

                const { error } = await this.supabase
                    .from('habit_identities')
                    .insert(links);

                if (error) throw error;
            }
        }

        return true;
    }

    async deleteHabit(id: number): Promise<boolean> {
        const user = await this.getCurrentUser();
        if (!user) throw new Error('Utilisateur non authentifié');

        const { error } = await this.supabase
            .from('habits')
            .delete()
            .eq('id', id)
            .eq('user_id', user.id);

        return !error;
    }

    // ===== HABIT PROGRESS =====

    async toggleHabitDay(habitId: number, dayIndex: number): Promise<boolean> {
        const user = await this.getCurrentUser();
        if (!user) throw new Error('Utilisateur non authentifié');

        // Récupérer l'état actuel (peut ne pas exister si l'habitude a été étendue)
        const { data: currentProgress } = await this.supabase
            .from('habit_progress')
            .select('completed')
            .eq('habit_id', habitId)
            .eq('day_index', dayIndex)
            .maybeSingle();

        const newCompleted = !currentProgress?.completed;

        // Upsert pour créer la ligne si absente
        const { error } = await this.supabase
            .from('habit_progress')
            .upsert(
                {
                    habit_id: habitId,
                    day_index: dayIndex,
                    completed: newCompleted,
                    completed_at: newCompleted ? new Date().toISOString() : null,
                    updated_at: new Date().toISOString(),
                },
                { onConflict: 'habit_id,day_index' }
            );

        return !error;
    }

    // ===== UTILITY METHODS =====

    async getStats(): Promise<{ identities: number; habits: number; totalProgress: number }> {
        const user = await this.getCurrentUser();
        if (!user) {
            return { identities: 0, habits: 0, totalProgress: 0 };
        }

        // Récupérer les IDs des habitudes de l'utilisateur
        const { data: userHabits } = await this.supabase
            .from('habits')
            .select('id')
            .eq('user_id', user.id);

        const habitIds = userHabits?.map(h => h.id) || [];

        const [identitiesResult, habitsResult, progressResult] = await Promise.all([
            this.supabase
                .from('identities')
                .select('id', { count: 'exact' })
                .eq('user_id', user.id),
            this.supabase
                .from('habits')
                .select('id', { count: 'exact' })
                .eq('user_id', user.id),
            habitIds.length > 0 ? this.supabase
                .from('habit_progress')
                .select('id', { count: 'exact' })
                .eq('completed', true)
                .in('habit_id', habitIds) : { count: 0 },
        ]);

        return {
            identities: identitiesResult.count || 0,
            habits: habitsResult.count || 0,
            totalProgress: progressResult.count || 0,
        };
    }

    // ===== EXPORT/IMPORT =====

    async exportData(): Promise<string> {
        const [identities, habits] = await Promise.all([
            this.getIdentities(),
            this.getHabits(),
        ]);

        const data = {
            identities,
            habits,
            exportedAt: new Date().toISOString(),
            version: '1.0.0',
        };

        return JSON.stringify(data, null, 2);
    }

    async importData(jsonData: string): Promise<boolean> {
        try {
            const data = JSON.parse(jsonData);

            if (data.identities && Array.isArray(data.identities)) {
                for (const identity of data.identities) {
                    await this.createIdentity(
                        identity.name,
                        identity.description,
                        identity.color,
                        {
                            coreBeliefs: identity.coreBeliefs,
                            dailyPractices: identity.dailyPractices,
                            habits: identity.habits,
                            quotes: identity.quotes,
                            behavioralSignals: identity.behavioralSignals,
                        }
                    );
                }
            }

            if (data.habits && Array.isArray(data.habits)) {
                for (const habit of data.habits) {
                    await this.createHabit(
                        habit.name,
                        habit.type,
                        habit.totalDays,
                        habit.linkedIdentities
                    );
                }
            }

            return true;
        } catch (error) {
            console.error('Erreur lors de l\'import:', error);
            return false;
        }
    }

    // ===== SKIPS =====
    async getHabitSkips(): Promise<SkipsByHabit> {
        const user = await this.getCurrentUser();
        if (!user) return {};
        const { data, error } = await this.supabase
            .from('habit_skips')
            .select('habit_id, day_index')
            .eq('user_id', user.id);
        if (error) throw error;
        const map: SkipsByHabit = {};
        data?.forEach((row: any) => {
            if (!map[row.habit_id]) map[row.habit_id] = [];
            map[row.habit_id].push(row.day_index);
        });
        return map;
    }

    async toggleSkipDay(habitId: number, dayIndex: number): Promise<boolean> {
        const user = await this.getCurrentUser();
        if (!user) throw new Error('Utilisateur non authentifié');
        // Try to insert; on conflict delete
        const { error } = await this.supabase
            .from('habit_skips')
            .upsert({ user_id: user.id, habit_id: habitId, day_index: dayIndex }, { onConflict: 'habit_id,day_index,user_id' });
        if (!error) return true;
        // fallback toggle via delete if already exists
        await this.supabase
            .from('habit_skips')
            .delete()
            .eq('user_id', user.id)
            .eq('habit_id', habitId)
            .eq('day_index', dayIndex);
        return true;
    }

    // ===== GAMIFICATION STATE =====
    async getGamificationState(): Promise<{ points: number }> {
        const user = await this.getCurrentUser();
        if (!user) return { points: 0 };
        const { data } = await this.supabase
            .from('gamification_state')
            .select('points')
            .eq('user_id', user.id)
            .single();
        return { points: data?.points ?? 0 };
    }

    async addPoints(amount: number): Promise<number> {
        const user = await this.getCurrentUser();
        if (!user) return amount; // noop
        // Upsert row and increment
        const { data, error } = await this.supabase.rpc('increment_points', { p_user_id: user.id, p_amount: amount });
        if (!error && typeof data === 'number') return data;
        // Fallback: fetch then update
        const { data: current } = await this.supabase
            .from('gamification_state')
            .select('points')
            .eq('user_id', user.id)
            .single();
        const points = (current?.points ?? 0) + amount;
        await this.supabase
            .from('gamification_state')
            .upsert({ user_id: user.id, points, updated_at: new Date().toISOString() });
        return points;
    }

    // ===== REWARDS =====
    async listRewards(): Promise<Reward[]> {
        const user = await this.getCurrentUser();
        if (!user) return [];
        const { data, error } = await this.supabase
            .from('rewards')
            .select('*')
            .eq('user_id', user.id)
            .order('created_at', { ascending: false });
        if (error) throw error;
        return (data || []).map((r: any) => ({ id: r.id, title: r.title, cost: r.cost, createdAt: r.created_at, claimedAt: r.claimed_at }));
    }

    async createReward(title: string, cost: number): Promise<Reward> {
        const user = await this.getCurrentUser();
        if (!user) throw new Error('Utilisateur non authentifié');
        const { data, error } = await this.supabase
            .from('rewards')
            .insert({ user_id: user.id, title, cost })
            .select('*')
            .single();
        if (error) throw error;
        return { id: data.id, title: data.title, cost: data.cost, createdAt: data.created_at, claimedAt: data.claimed_at };
    }

    async claimReward(rewardId: number): Promise<boolean> {
        const user = await this.getCurrentUser();
        if (!user) throw new Error('Utilisateur non authentifié');
        const { error } = await this.supabase
            .from('rewards')
            .update({ claimed_at: new Date().toISOString() })
            .eq('id', rewardId)
            .eq('user_id', user.id);
        return !error;
    }

    // ===== CHALLENGES =====
    async listChallenges(): Promise<Challenge[]> {
        const user = await this.getCurrentUser();
        if (!user) return [];
        const { data } = await this.supabase
            .from('challenges')
            .select('*')
            .eq('user_id', user.id)
            .order('created_at', { ascending: false });
        return (data || []).map((c: any) => ({
            id: c.id,
            title: c.title,
            targetDays: c.target_days,
            progressDays: 0,
            weekStartISO: new Date(c.week_start).toISOString().slice(0, 10),
            completedAt: c.completed_at || undefined,
        }));
    }

    async upsertWeeklyChallenge(title: string, weekStartISO: string, targetDays: number): Promise<boolean> {
        const user = await this.getCurrentUser();
        if (!user) throw new Error('Utilisateur non authentifié');
        const { error } = await this.supabase
            .from('challenges')
            .upsert({ user_id: user.id, title, week_start: weekStartISO, target_days: targetDays });
        return !error;
    }

    async completeChallenge(id: number): Promise<boolean> {
        const user = await this.getCurrentUser();
        if (!user) throw new Error('Utilisateur non authentifié');
        const { error } = await this.supabase
            .from('challenges')
            .update({ completed_at: new Date().toISOString() })
            .eq('id', id)
            .eq('user_id', user.id);
        return !error;
    }

    // ===== USER PREFS / NOTIFS =====
    async getUserPrefs(): Promise<UserPrefs> {
        const user = await this.getCurrentUser();
        if (!user) {
            return { 
                notifEnabled: false,
                notifHour: 20, 
                notifTimezone: 'Europe/Paris',
                notifChannel: 'none',
                weeklyEmailEnabled: false, 
                weeklyEmailDay: 6, 
                weeklyEmailHour: 9 
            };
        }
        const { data, error } = await this.supabase
            .from('user_prefs')
            .select('notif_enabled, notif_hour, notif_timezone, notif_channel, telegram_chat_id, telegram_username, whatsapp_number, weekly_email_enabled, weekly_email_day, weekly_email_hour, last_notif_sent_at')
            .eq('user_id', user.id)
            .maybeSingle();
        
        if (error) {
            console.warn('Erreur lors du chargement des préférences:', error);
        }
        return { 
            notifEnabled: data?.notif_enabled ?? false,
            notifHour: data?.notif_hour ?? 20,
            notifTimezone: data?.notif_timezone ?? 'Europe/Paris',
            notifChannel: data?.notif_channel ?? 'none',
            telegramChatId: data?.telegram_chat_id ?? undefined,
            telegramUsername: data?.telegram_username ?? undefined,
            whatsappNumber: data?.whatsapp_number ?? undefined,
            weeklyEmailEnabled: data?.weekly_email_enabled ?? false,
            weeklyEmailDay: data?.weekly_email_day ?? 6,
            weeklyEmailHour: data?.weekly_email_hour ?? 9,
            lastNotifSentAt: data?.last_notif_sent_at ?? undefined,
        };
    }

    async saveUserPrefs(prefs: UserPrefs): Promise<boolean> {
        const user = await this.getCurrentUser();
        if (!user) return false;
        const payload = {
            user_id: user.id,
            notif_enabled: prefs.notifEnabled,
            notif_hour: prefs.notifHour,
            notif_timezone: prefs.notifTimezone,
            notif_channel: prefs.notifChannel,
            telegram_chat_id: prefs.telegramChatId || null,
            telegram_username: prefs.telegramUsername || null,
            whatsapp_number: prefs.whatsappNumber || null,
            weekly_email_enabled: prefs.weeklyEmailEnabled,
            weekly_email_day: prefs.weeklyEmailDay,
            weekly_email_hour: prefs.weeklyEmailHour,
            last_notif_sent_at: prefs.lastNotifSentAt || null,
            updated_at: new Date().toISOString(),
        };
        const { error } = await this.supabase
            .from('user_prefs')
            .upsert(payload);
        return !error;
    }

    async computeOptimalNotifHour(): Promise<number> {
        const user = await this.getCurrentUser();
        if (!user) return 20;
        // Heuristique: récupérer habit_progress.completed_at des 30 derniers jours et prendre l'heure modale
        const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
        const { data } = await this.supabase
            .from('habit_progress')
            .select('completed_at')
            .gte('completed_at', since)
            .not('completed_at', 'is', null)
            .limit(5000);
        const hours: number[] = [];
        (data || []).forEach((r: any) => {
            const d = new Date(r.completed_at);
            if (!isNaN(d.getTime())) hours.push(d.getHours());
        });
        if (hours.length === 0) return 20;
        const freq = new Array(24).fill(0);
        hours.forEach(h => { freq[h]++; });
        let best = 20;
        let bestCount = -1;
        for (let h = 0; h < 24; h++) {
            if (freq[h] > bestCount) { bestCount = freq[h]; best = h; }
        }
        return best;
    }

    async triggerNotificationTest(): Promise<{ status: string; message?: string; reason?: string }> {
        try {
            const user = await this.getCurrentUser();
            if (!user) {
                throw new Error('Utilisateur non authentifié');
            }

            const { data, error } = await this.supabase.functions.invoke('send-notifications', {
                body: { mode: 'single', reason: 'manual-test' }
            });
            
            if (error) {
                console.error('Erreur Edge Function:', error);
                throw new Error(error.message || 'Erreur lors de l\'appel à la fonction Edge');
            }
            
            return data as { status: string; message?: string; reason?: string };
        } catch (error: any) {
            console.error('Erreur lors du déclenchement de la notification:', error);
            return {
                status: 'error',
                reason: error?.message || 'Impossible de contacter le serveur de notifications'
            };
        }
    }

    // ===== MILESTONE ACHIEVEMENTS =====

    async getMilestoneAchievements(): Promise<MilestoneAchievement[]> {
        const user = await this.getCurrentUser();
        if (!user) return [];

        const { data, error } = await this.supabase
            .from('milestone_achievements')
            .select('milestone_id, achieved_at, notified_at')
            .eq('user_id', user.id)
            .order('achieved_at', { ascending: false });

        if (error) {
            console.warn('milestone_achievements indisponible:', error.message);
            return this.getLocalMilestoneAchievements();
        }

        const achievements = (data || []).map((row: { milestone_id: string; achieved_at: string; notified_at: string | null }) => ({
            milestoneId: row.milestone_id,
            achievedAt: row.achieved_at,
            notifiedAt: row.notified_at ?? undefined,
        }));

        this.saveLocalMilestoneAchievements(achievements);
        return achievements;
    }

    private getLocalMilestoneAchievements(): MilestoneAchievement[] {
        try {
            const raw = localStorage.getItem('vibes-arc-milestone-achievements');
            return raw ? JSON.parse(raw) : [];
        } catch {
            return [];
        }
    }

    private saveLocalMilestoneAchievements(achievements: MilestoneAchievement[]): void {
        localStorage.setItem('vibes-arc-milestone-achievements', JSON.stringify(achievements));
    }

    async saveMilestoneAchievement(milestoneId: string): Promise<MilestoneAchievement | null> {
        const user = await this.getCurrentUser();
        const achievedAt = new Date().toISOString();
        const achievement: MilestoneAchievement = { milestoneId, achievedAt };

        const local = this.getLocalMilestoneAchievements();
        if (!local.some((a) => a.milestoneId === milestoneId)) {
            this.saveLocalMilestoneAchievements([achievement, ...local]);
        }

        if (!user) return achievement;

        const { error } = await this.supabase
            .from('milestone_achievements')
            .upsert(
                {
                    user_id: user.id,
                    milestone_id: milestoneId,
                    achieved_at: achievedAt,
                },
                { onConflict: 'user_id,milestone_id' }
            );

        if (error) {
            console.warn('Erreur sauvegarde milestone:', error.message);
        }

        return achievement;
    }

    async markMilestoneNotified(milestoneId: string): Promise<void> {
        const user = await this.getCurrentUser();
        const notifiedAt = new Date().toISOString();

        const local = this.getLocalMilestoneAchievements().map((a) =>
            a.milestoneId === milestoneId ? { ...a, notifiedAt } : a
        );
        this.saveLocalMilestoneAchievements(local);

        if (!user) return;

        await this.supabase
            .from('milestone_achievements')
            .update({ notified_at: notifiedAt })
            .eq('user_id', user.id)
            .eq('milestone_id', milestoneId);
    }

    async sendMilestoneTelegramNotification(message: string): Promise<{ status: string; reason?: string }> {
      try {
        const { data, error } = await this.supabase.functions.invoke('send-notifications', {
          body: {
            mode: 'single',
            reason: 'milestone',
            previewMessage: message,
          },
        });

        if (error) {
          return { status: 'error', reason: error.message };
        }

        return (data as { status: string; reason?: string }) ?? { status: 'sent' };
      } catch (err: unknown) {
        return { status: 'error', reason: (err as Error).message };
      }
    }

    // ===== FOCUS 17/68 (focus_holds) =====

    async saveFocusHold(
      durationSeconds: number,
      intentionLabel: string | null,
      milestoneReached: number,
      startedAt?: string
    ): Promise<boolean> {
      const user = await this.getCurrentUser();
      if (!user) return false;

      const { error } = await this.supabase
        .from('focus_holds')
        .insert({
          user_id: user.id,
          intention_label: intentionLabel,
          started_at: startedAt ?? new Date().toISOString(),
          duration_seconds: durationSeconds,
          milestone_reached: milestoneReached,
        });

      if (error) {
        console.warn('Erreur sauvegarde focus_hold:', error.message);
        return false;
      }
      return true;
    }

    async getFocusHolds(limit: number = 20): Promise<any[]> {
      const user = await this.getCurrentUser();
      if (!user) return [];

      const { data, error } = await this.supabase
        .from('focus_holds')
        .select('*')
        .eq('user_id', user.id)
        .order('started_at', { ascending: false })
        .limit(limit);

      if (error) {
        console.warn('Erreur chargement focus_holds:', error.message);
        return [];
      }
      return data ?? [];
    }

    async getFocusAggregates(daysBack: number = 90): Promise<any[]> {
      const user = await this.getCurrentUser();
      if (!user) return [];

      const since = new Date();
      since.setDate(since.getDate() - daysBack);

      const { data, error } = await this.supabase
        .from('focus_holds')
        .select('*')
        .eq('user_id', user.id)
        .gte('started_at', since.toISOString())
        .order('started_at', { ascending: false });

      if (error) {
        console.warn('Erreur chargement focus aggregates:', error.message);
        return [];
      }
      return data ?? [];
    }

    // ============================================================
    // VIBES ARC v2 — Tribunal de la Vie
    // ============================================================

    // ===== DESIRES =====

    async createDesire(
        title: string,
        type: 'avoir' | 'être',
        linkedIdentityIds: number[],
        description?: string,
        target?: string,
        motivation?: import('@/types').MotivationData,
        requiredHabitIds?: number[]
    ): Promise<import('@/types').Desire> {
        const user = await this.getCurrentUser();
        if (!user) throw new Error('Utilisateur non authentifié');

        const insertPayload: any = {
            user_id: user.id,
            title,
            type,
            description: description ?? null,
            target: target ?? null,
        };
        if (motivation !== undefined) {
            insertPayload.motivation = motivation;
        }

        const { data, error } = await this.supabase
            .from('desires')
            .insert(insertPayload)
            .select()
            .single();

        if (error) throw error;

        // Insérer les liaisons dans la table junction desire_identities
        if (linkedIdentityIds.length > 0) {
            const links = linkedIdentityIds.map((identityId) => ({
                desire_id: data.id,
                identity_id: identityId,
            }));
            const { error: linkError } = await this.supabase
                .from('desire_identities')
                .insert(links);
            if (linkError) throw linkError;
        }

        // Insérer les habitudes requises dans desire_required_habits
        if (requiredHabitIds && requiredHabitIds.length > 0) {
            const requiredLinks = requiredHabitIds.map((habitId) => ({
                desire_id: data.id,
                habit_id: habitId,
            }));
            const { error: requiredError } = await this.supabase
                .from('desire_required_habits')
                .insert(requiredLinks);
            if (requiredError) throw requiredError;
        }

        return {
            id: data.id,
            title: data.title,
            type: data.type,
            description: data.description,
            target: data.target,
            linkedIdentityIds,
            requiredHabitIds: requiredHabitIds || [],
            motivation: data.motivation || motivation || undefined,
            status: data.status || 'active',
            createdAt: data.created_at,
            updatedAt: data.updated_at,
        };
    }

    async getDesires(): Promise<import('@/types').Desire[]> {
        const user = await this.getCurrentUser();
        if (!user) return [];

        const { data, error } = await this.supabase
            .from('desires')
            .select('*')
            .eq('user_id', user.id)
            .order('created_at', { ascending: false });

        if (error) throw error;

        const result: import('@/types').Desire[] = [];

        for (const d of (data || [])) {
            // Récupérer les identités liées
            const { data: links } = await this.supabase
                .from('desire_identities')
                .select('identity_id')
                .eq('desire_id', d.id);

            // Récupérer les habitudes requises pour les témoins
            const { data: requiredLinks } = await this.supabase
                .from('desire_required_habits')
                .select('habit_id')
                .eq('desire_id', d.id);

            result.push({
                id: d.id,
                title: d.title,
                type: d.type,
                description: d.description,
                target: d.target,
                linkedIdentityIds: (links || []).map((l: any) => l.identity_id),
                requiredHabitIds: (requiredLinks || []).map((l: any) => l.habit_id),
                motivation: d.motivation || undefined,
                status: d.status || 'active',
                createdAt: d.created_at,
                updatedAt: d.updated_at,
            });
        }

        return result;
    }

    async updateDesire(id: number, updates: Partial<import('@/types').Desire>): Promise<boolean> {
        const user = await this.getCurrentUser();
        if (!user) throw new Error('Utilisateur non authentifié');

        const payload: any = { updated_at: new Date().toISOString() };
        if (updates.title !== undefined) payload.title = updates.title;
        if (updates.type !== undefined) payload.type = updates.type;
        if (updates.description !== undefined) payload.description = updates.description;
        if (updates.target !== undefined) payload.target = updates.target;
        if (updates.status !== undefined) payload.status = updates.status;

        const { error } = await this.supabase
            .from('desires')
            .update(payload)
            .eq('id', id)
            .eq('user_id', user.id);

        if (error) return false;

        // Mettre à jour les identités liées si fournies
        if (updates.linkedIdentityIds !== undefined) {
            await this.supabase
                .from('desire_identities')
                .delete()
                .eq('desire_id', id);

            if (updates.linkedIdentityIds.length > 0) {
                const links = updates.linkedIdentityIds.map((identityId) => ({
                    desire_id: id,
                    identity_id: identityId,
                }));
                await this.supabase
                    .from('desire_identities')
                    .insert(links);
            }
        }

        // Mettre à jour les habitudes requises pour les témoins si fournies
        if (updates.requiredHabitIds !== undefined) {
            await this.supabase
                .from('desire_required_habits')
                .delete()
                .eq('desire_id', id);

            if (updates.requiredHabitIds.length > 0) {
                const requiredLinks = updates.requiredHabitIds.map((habitId) => ({
                    desire_id: id,
                    habit_id: habitId,
                }));
                await this.supabase
                    .from('desire_required_habits')
                    .insert(requiredLinks);
            }
        }

        return !error;
    }

    async saveMotivation(desireId: number, motivation: import('@/types').MotivationData): Promise<boolean> {
        const user = await this.getCurrentUser();
        if (!user) throw new Error('Utilisateur non authentifié');

        const { error } = await this.supabase
            .from('desires')
            .update({ motivation, updated_at: new Date().toISOString() })
            .eq('id', desireId)
            .eq('user_id', user.id);

        return !error;
    }

    async deleteDesire(id: number): Promise<boolean> {
        const user = await this.getCurrentUser();
        if (!user) throw new Error('Utilisateur non authentifié');

        const { error } = await this.supabase
            .from('desires')
            .delete()
            .eq('id', id)
            .eq('user_id', user.id);

        return !error;
    }

    // ===== DAILY MOODS =====

    async saveDailyMood(
        date: string,
        score: number,
        dominantEmotion?: string,
        notes?: string,
        causes?: string
    ): Promise<import('@/types').DailyMood> {
        const user = await this.getCurrentUser();
        if (!user) throw new Error('Utilisateur non authentifié');

        const { data, error } = await this.supabase
            .from('daily_moods')
            .upsert(
                {
                    user_id: user.id,
                    date,
                    score,
                    dominant_emotion: dominantEmotion ?? null,
                    notes: notes ?? null,
                    causes: causes ?? null,
                },
                { onConflict: 'user_id,date' }
            )
            .select()
            .single();

        if (error) throw error;

        return {
            id: data.id,
            date: data.date,
            score: data.score as import('@/types').EmotionalFrequency,
            dominantEmotion: data.dominant_emotion,
            notes: data.notes,
            causes: data.causes,
            createdAt: data.created_at,
        };
    }

    async getDailyMoods(daysBack: number = 90): Promise<import('@/types').DailyMood[]> {
        const user = await this.getCurrentUser();
        if (!user) return [];

        const since = new Date();
        since.setDate(since.getDate() - daysBack);

        const { data, error } = await this.supabase
            .from('daily_moods')
            .select('*')
            .eq('user_id', user.id)
            .gte('date', since.toISOString().slice(0, 10))
            .order('date', { ascending: false });

        if (error) throw error;

        return (data || []).map((m: any) => ({
            id: m.id,
            date: m.date,
            score: m.score as import('@/types').EmotionalFrequency,
            dominantEmotion: m.dominant_emotion,
            notes: m.notes,
            causes: m.causes,
            createdAt: m.created_at,
        }));
    }

    async getTodayMood(): Promise<import('@/types').DailyMood | null> {
        const user = await this.getCurrentUser();
        if (!user) return null;

        const today = new Date().toISOString().slice(0, 10);

        const { data, error } = await this.supabase
            .from('daily_moods')
            .select('*')
            .eq('user_id', user.id)
            .eq('date', today)
            .maybeSingle();

        if (error || !data) return null;

        return {
            id: data.id,
            date: data.date,
            score: data.score as import('@/types').EmotionalFrequency,
            dominantEmotion: data.dominant_emotion,
            notes: data.notes,
            causes: data.causes,
            createdAt: data.created_at,
        };
    }

    // ===== ACCUSERS =====

    async createAccuser(
        name: string,
        linkedDesireId: number,
        totalDays: number = 92
    ): Promise<import('@/types').Accuser> {
        const user = await this.getCurrentUser();
        if (!user) throw new Error('Utilisateur non authentifié');

        const { data, error } = await this.supabase
            .from('accusers')
            .insert({
                user_id: user.id,
                name,
                linked_desire_id: linkedDesireId,
                total_days: totalDays,
            })
            .select()
            .single();

        if (error) throw error;

        return {
            id: data.id,
            name: data.name,
            linkedDesireId: data.linked_desire_id,
            totalDays: data.total_days,
            progress: new Array(totalDays).fill(false),
            createdAt: data.created_at,
            startDayIndex: (() => {
                try {
                    const base = new Date(2025, 9, 1);
                    base.setHours(0, 0, 0, 0);
                    const created = new Date(data.created_at);
                    created.setHours(0, 0, 0, 0);
                    return Math.max(0, Math.floor((created.getTime() - base.getTime()) / (1000 * 60 * 60 * 24)));
                } catch {
                    return 0;
                }
            })(),
        };
    }

    async getAccusers(desireId?: number): Promise<import('@/types').Accuser[]> {
        const user = await this.getCurrentUser();
        if (!user) return [];

        let query = this.supabase
            .from('accusers')
            .select('*')
            .eq('user_id', user.id);

        if (desireId !== undefined) {
            query = query.eq('linked_desire_id', desireId);
        }

        const { data, error } = await query.order('created_at', { ascending: false });
        if (error) throw error;

        const result: import('@/types').Accuser[] = [];

        for (const accuser of (data || [])) {
            // Récupérer la progression
            const { data: progressData } = await this.supabase
                .from('accuser_progress')
                .select('day_index, occurred')
                .eq('accuser_id', accuser.id)
                .order('day_index');

            const progress = new Array(accuser.total_days).fill(false);
            progressData?.forEach((p: any) => {
                if (p.day_index < progress.length) {
                    progress[p.day_index] = p.occurred;
                }
            });

            result.push({
                id: accuser.id,
                name: accuser.name,
                linkedDesireId: accuser.linked_desire_id,
                totalDays: accuser.total_days,
                progress,
                createdAt: accuser.created_at,
                startDayIndex: (() => {
                    try {
                        const base = new Date(2025, 9, 1);
                        base.setHours(0, 0, 0, 0);
                        const created = new Date(accuser.created_at);
                        created.setHours(0, 0, 0, 0);
                        return Math.max(0, Math.floor((created.getTime() - base.getTime()) / (1000 * 60 * 60 * 24)));
                    } catch {
                        return 0;
                    }
                })(),
            });
        }

        return result;
    }

    async toggleAccuserDay(accuserId: number, dayIndex: number): Promise<boolean> {
        const user = await this.getCurrentUser();
        if (!user) throw new Error('Utilisateur non authentifié');

        const { data: current } = await this.supabase
            .from('accuser_progress')
            .select('occurred')
            .eq('accuser_id', accuserId)
            .eq('day_index', dayIndex)
            .maybeSingle();

        const newOccurred = !current?.occurred;

        const { error } = await this.supabase
            .from('accuser_progress')
            .upsert(
                {
                    accuser_id: accuserId,
                    day_index: dayIndex,
                    occurred: newOccurred,
                    occurred_at: newOccurred ? new Date().toISOString() : null,
                },
                { onConflict: 'accuser_id,day_index' }
            );

        return !error;
    }

    async deleteAccuser(id: number): Promise<boolean> {
        const user = await this.getCurrentUser();
        if (!user) throw new Error('Utilisateur non authentifié');

        const { error } = await this.supabase
            .from('accusers')
            .delete()
            .eq('id', id)
            .eq('user_id', user.id);

        return !error;
    }

    // ===== Daily Alignment (D15 — Morning Intention → Evening Evidence) =====

    async getTodayAlignment(): Promise<import('@/types').DailyAlignmentEntry | null> {
        const user = await this.getCurrentUser();
        if (!user) throw new Error('Utilisateur non authentifié');

        const today = new Date().toISOString().slice(0, 10);

        const { data, error } = await this.supabase
            .from('daily_alignments')
            .select('*')
            .eq('user_id', user.id)
            .eq('date', today)
            .maybeSingle();

        if (error || !data) return null;

        return {
            date: data.date,
            morning: data.morning ?? null,
            evening: data.evening ?? null,
        };
    }

    async getAlignmentHistory(daysBack: number = 30): Promise<import('@/types').DailyAlignmentEntry[]> {
        const user = await this.getCurrentUser();
        if (!user) throw new Error('Utilisateur non authentifié');

        const sinceDate = new Date();
        sinceDate.setDate(sinceDate.getDate() - daysBack);
        const sinceStr = sinceDate.toISOString().slice(0, 10);

        const { data, error } = await this.supabase
            .from('daily_alignments')
            .select('*')
            .eq('user_id', user.id)
            .gte('date', sinceStr)
            .order('date', { ascending: false });

        if (error || !data) return [];

        return data.map((d: any) => ({
            date: d.date,
            morning: d.morning ?? null,
            evening: d.evening ?? null,
        }));
    }

    async saveMorningIntention(entry: import('@/types').MorningIntention): Promise<boolean> {
        const user = await this.getCurrentUser();
        if (!user) throw new Error('Utilisateur non authentifié');

        const today = new Date().toISOString().slice(0, 10);

        const { error } = await this.supabase
            .from('daily_alignments')
            .upsert(
                {
                    user_id: user.id,
                    date: today,
                    morning: entry,
                    updated_at: new Date().toISOString(),
                },
                { onConflict: 'user_id,date' }
            );

        return !error;
    }

    async saveEveningEvidence(evidence: import('@/types').EveningEvidence): Promise<boolean> {
        const user = await this.getCurrentUser();
        if (!user) throw new Error('Utilisateur non authentifié');

        const today = new Date().toISOString().slice(0, 10);

        const { error } = await this.supabase
            .from('daily_alignments')
            .upsert(
                {
                    user_id: user.id,
                    date: today,
                    evening: evidence,
                    updated_at: new Date().toISOString(),
                },
                { onConflict: 'user_id,date' }
            );

        return !error;
    }

    // ===== Segment Intending (Process #11 — jeu de pré-pavage) =====

    private mapSegmentEntry(d: any): import('@/types').SegmentIntendingEntry {
        return {
            id: d.id,
            date: d.date,
            segmentKey: d.segment_key ?? 'custom',
            segmentLabel: d.segment_label,
            context: d.context ?? undefined,
            intentions: Array.isArray(d.intentions) ? d.intentions : [],
            chosenIntention: d.chosen_intention ?? undefined,
            outcome: d.outcome ?? undefined,
            emotionalSetpoint: d.emotional_setpoint ?? undefined,
            createdAt: d.created_at,
        };
    }

    async getSegmentIntendingEntries(limit: number = 30): Promise<import('@/types').SegmentIntendingEntry[]> {
        const user = await this.getCurrentUser();
        if (!user) throw new Error('Utilisateur non authentifié');

        const { data, error } = await this.supabase
            .from('segment_intending_entries')
            .select('*')
            .eq('user_id', user.id)
            .order('created_at', { ascending: false })
            .limit(limit);

        if (error || !data) return [];
        return data.map((d: any) => this.mapSegmentEntry(d));
    }

    async saveSegmentIntendingEntry(
        entry: import('@/types').SegmentIntendingDraft & { intentions: string[]; chosenIntention?: string }
    ): Promise<number | null> {
        const user = await this.getCurrentUser();
        if (!user) throw new Error('Utilisateur non authentifié');

        const { data, error } = await this.supabase
            .from('segment_intending_entries')
            .insert({
                user_id: user.id,
                date: new Date().toISOString().slice(0, 10),
                segment_key: entry.segmentKey,
                segment_label: entry.segmentLabel,
                context: entry.context ?? null,
                intentions: entry.intentions,
                chosen_intention: entry.chosenIntention ?? null,
                emotional_setpoint: entry.emotionalSetpoint ?? null,
            })
            .select('id')
            .single();

        if (error || !data) return null;
        return data.id as number;
    }

    async updateSegmentOutcome(id: number, outcome: string): Promise<boolean> {
        const user = await this.getCurrentUser();
        if (!user) throw new Error('Utilisateur non authentifié');

        const { error } = await this.supabase
            .from('segment_intending_entries')
            .update({ outcome, updated_at: new Date().toISOString() })
            .eq('id', id)
            .eq('user_id', user.id);

        return !error;
    }

    // ===== Journal de ressenti quotidien (entrées libres multiples par jour) =====

    private mapJournalEntry(d: any): import('@/types').JournalEntry {
        return {
            id: d.id,
            date: d.date,
            content: d.content ?? '',
            prompt: d.prompt ?? undefined,
            createdAt: d.created_at,
            updatedAt: d.updated_at ?? undefined,
        };
    }

    async getJournalEntries(limit: number = 200): Promise<import('@/types').JournalEntry[]> {
        const user = await this.getCurrentUser();
        if (!user) throw new Error('Utilisateur non authentifié');

        const { data, error } = await this.supabase
            .from('journal_entries')
            .select('*')
            .eq('user_id', user.id)
            .order('created_at', { ascending: false })
            .limit(limit);

        if (error || !data) return [];
        return data.map((d: any) => this.mapJournalEntry(d));
    }

    async createJournalEntry(content: string, prompt?: string): Promise<import('@/types').JournalEntry | null> {
        const user = await this.getCurrentUser();
        if (!user) throw new Error('Utilisateur non authentifié');

        const { data, error } = await this.supabase
            .from('journal_entries')
            .insert({
                user_id: user.id,
                date: todayLocalISO(),
                content,
                prompt: prompt ?? null,
            })
            .select()
            .single();

        if (error || !data) return null;
        return this.mapJournalEntry(data);
    }

    async updateJournalEntry(id: number, content: string): Promise<boolean> {
        const user = await this.getCurrentUser();
        if (!user) throw new Error('Utilisateur non authentifié');

        const { error } = await this.supabase
            .from('journal_entries')
            .update({ content, updated_at: new Date().toISOString() })
            .eq('id', id)
            .eq('user_id', user.id);

        return !error;
    }

    async deleteJournalEntry(id: number): Promise<boolean> {
        const user = await this.getCurrentUser();
        if (!user) throw new Error('Utilisateur non authentifié');

        const { error } = await this.supabase
            .from('journal_entries')
            .delete()
            .eq('id', id)
            .eq('user_id', user.id);

        return !error;
    }

    // ===== D17 — Life Experiment Engine =====

    async getExperiments(): Promise<import('@/types').LifeExperiment[]> {
        const user = await this.getCurrentUser();
        if (!user) throw new Error('Utilisateur non authentifié');

        const { data, error } = await this.supabase
            .from('life_experiments')
            .select('*')
            .eq('user_id', user.id)
            .order('created_at', { ascending: false });

        if (error || !data) return [];

        return data.map((d: any) => ({
            id: d.id,
            title: d.title,
            hypothesis: d.hypothesis ?? '',
            desireId: d.desire_id ?? undefined,
            metrics: d.metrics ?? ['mood', 'energy', 'behavior', 'performance', 'momentum'],
            startDate: d.start_date,
            endDate: d.end_date,
            status: d.status ?? 'draft',
            entries: Array.isArray(d.entries) ? d.entries : [],
            conclusion: d.conclusion ?? '',
            createdAt: d.created_at,
            updatedAt: d.updated_at,
        }));
    }

    async createExperiment(data: Omit<import('@/types').LifeExperiment, 'id' | 'createdAt' | 'updatedAt' | 'entries' | 'status'>): Promise<import('@/types').LifeExperiment> {
        const user = await this.getCurrentUser();
        if (!user) throw new Error('Utilisateur non authentifié');

        const { data: experiment, error } = await this.supabase
            .from('life_experiments')
            .insert({
                user_id: user.id,
                title: data.title,
                hypothesis: data.hypothesis ?? '',
                desire_id: data.desireId ?? null,
                metrics: data.metrics ?? ['mood', 'energy', 'behavior', 'performance', 'momentum'],
                start_date: data.startDate,
                end_date: data.endDate,
                status: 'draft',
                entries: [],
            })
            .select()
            .single();

        if (error || !experiment) throw error ?? new Error('Création échouée');

        return {
            id: experiment.id,
            title: experiment.title,
            hypothesis: experiment.hypothesis ?? '',
            desireId: experiment.desire_id ?? undefined,
            metrics: experiment.metrics ?? ['mood', 'energy', 'behavior', 'performance', 'momentum'],
            startDate: experiment.start_date,
            endDate: experiment.end_date,
            status: experiment.status ?? 'draft',
            entries: [],
            conclusion: '',
            createdAt: experiment.created_at,
            updatedAt: experiment.updated_at,
        };
    }

    async updateExperiment(id: number, updates: Partial<import('@/types').LifeExperiment>): Promise<boolean> {
        const user = await this.getCurrentUser();
        if (!user) throw new Error('Utilisateur non authentifié');

        const dbUpdates: Record<string, any> = {};
        if (updates.title !== undefined) dbUpdates.title = updates.title;
        if (updates.hypothesis !== undefined) dbUpdates.hypothesis = updates.hypothesis;
        if (updates.desireId !== undefined) dbUpdates.desire_id = updates.desireId;
        if (updates.metrics !== undefined) dbUpdates.metrics = updates.metrics;
        if (updates.startDate !== undefined) dbUpdates.start_date = updates.startDate;
        if (updates.endDate !== undefined) dbUpdates.end_date = updates.endDate;
        if (updates.status !== undefined) dbUpdates.status = updates.status;
        if (updates.entries !== undefined) dbUpdates.entries = updates.entries;
        if (updates.conclusion !== undefined) dbUpdates.conclusion = updates.conclusion;
        dbUpdates.updated_at = new Date().toISOString();

        const { error } = await this.supabase
            .from('life_experiments')
            .update(dbUpdates)
            .eq('id', id)
            .eq('user_id', user.id);

        return !error;
    }

    async deleteExperiment(id: number): Promise<boolean> {
        const user = await this.getCurrentUser();
        if (!user) throw new Error('Utilisateur non authentifié');

        const { error } = await this.supabase
            .from('life_experiments')
            .delete()
            .eq('id', id)
            .eq('user_id', user.id);

        return !error;
    }

    async recordExperimentDay(experimentId: number, entry: import('@/types').ExperimentDayEntry): Promise<boolean> {
        const user = await this.getCurrentUser();
        if (!user) throw new Error('Utilisateur non authentifié');

        // Récupérer l'expérience existante
        const { data: experiment } = await this.supabase
            .from('life_experiments')
            .select('entries')
            .eq('id', experimentId)
            .eq('user_id', user.id)
            .single();

        const currentEntries: import('@/types').ExperimentDayEntry[] = experiment?.entries ?? [];
        const filtered = currentEntries.filter((e: any) => e.date !== entry.date);
        const newEntries = [...filtered, entry];

        const { error } = await this.supabase
            .from('life_experiments')
            .update({ entries: newEntries, updated_at: new Date().toISOString() })
            .eq('id', experimentId)
            .eq('user_id', user.id);

        return !error;
    }

    // ===== Module Nutrition — profil & objectifs =====

    /**
     * Récupère le profil nutritionnel.
     * Renvoie null si l'utilisateur n'en a pas encore enregistré : ce n'est
     * pas une erreur, c'est l'état initial attendu. Une erreur réseau ou une
     * table absente, en revanche, est bien levée — l'appelant doit pouvoir
     * distinguer « aucune donnée » de « requête échouée ».
     */
    async getNutritionProfile(): Promise<{
        profile: import('@/types/nutrition').NutritionProfile;
        overrides: Partial<Record<import('@/types/nutrition').NutrientKey, number>>;
    } | null> {
        const user = await this.getCurrentUser();
        if (!user) throw new Error('Utilisateur non authentifié');

        const { data, error } = await this.supabase
            .from('nutrition_profiles')
            .select('profile, goal_overrides')
            .eq('user_id', user.id)
            .maybeSingle();

        if (error) throw new Error(error.message);
        if (!data?.profile) return null;

        return {
            profile: data.profile as import('@/types/nutrition').NutritionProfile,
            overrides: (data.goal_overrides ?? {}) as Partial<Record<import('@/types/nutrition').NutrientKey, number>>,
        };
    }

    /** Enregistre (crée ou remplace) le profil nutritionnel et ses surcharges. */
    async saveNutritionProfile(
        profile: import('@/types/nutrition').NutritionProfile,
        overrides: Partial<Record<import('@/types/nutrition').NutrientKey, number>>,
    ): Promise<boolean> {
        const user = await this.getCurrentUser();
        if (!user) throw new Error('Utilisateur non authentifié');

        const { error } = await this.supabase
            .from('nutrition_profiles')
            .upsert(
                {
                    user_id: user.id,
                    profile,
                    goal_overrides: overrides,
                    updated_at: new Date().toISOString(),
                },
                { onConflict: 'user_id' },
            );

        return !error;
    }

    // ===== Module Nutrition — journal alimentaire =====

    private mapFoodEntry(d: any): import('@/types/nutrition').FoodEntry {
        return {
            id: d.id,
            date: typeof d.date === 'string' ? d.date.slice(0, 10) : d.date,
            meal: d.meal,
            source: d.source,
            sourceId: d.source_id,
            name: d.name,
            brand: d.brand ?? undefined,
            grams: Number(d.grams),
            basis: d.basis === 'ml' ? 'ml' : 'g',
            per100g: d.per100g ?? {},
            servingLabel: d.serving_label ?? undefined,
            createdAt: d.created_at,
        };
    }

    /**
     * Récupère les entrées du journal.
     * `sinceDate` (YYYY-MM-DD) limite la fenêtre pour ne pas charger
     * tout l'historique à chaque ouverture.
     * Une liste vide signifie « aucune entrée », pas « échec » : les erreurs
     * sont levées pour que l'appelant puisse basculer en mode hors-ligne.
     */
    async getFoodEntries(sinceDate?: string): Promise<import('@/types/nutrition').FoodEntry[]> {
        const user = await this.getCurrentUser();
        if (!user) throw new Error('Utilisateur non authentifié');

        let query = this.supabase
            .from('food_entries')
            .select('*')
            .eq('user_id', user.id)
            .order('date', { ascending: false })
            .order('created_at', { ascending: true });

        if (sinceDate) query = query.gte('date', sinceDate);

        const { data, error } = await query;
        if (error) throw new Error(error.message);
        return (data ?? []).map((d: any) => this.mapFoodEntry(d));
    }

    async createFoodEntry(
        entry: import('@/types/nutrition').FoodEntryDraft,
    ): Promise<import('@/types/nutrition').FoodEntry | null> {
        const user = await this.getCurrentUser();
        if (!user) throw new Error('Utilisateur non authentifié');

        const { data, error } = await this.supabase
            .from('food_entries')
            .insert({
                user_id: user.id,
                date: entry.date,
                meal: entry.meal,
                source: entry.source,
                source_id: entry.sourceId,
                name: entry.name,
                brand: entry.brand ?? null,
                grams: entry.grams,
                basis: entry.basis,
                per100g: entry.per100g,
                serving_label: entry.servingLabel ?? null,
            })
            .select()
            .single();

        if (error || !data) return null;
        return this.mapFoodEntry(data);
    }

    async updateFoodEntry(id: number, grams: number, meal?: import('@/types/nutrition').MealType): Promise<boolean> {
        const user = await this.getCurrentUser();
        if (!user) throw new Error('Utilisateur non authentifié');

        const updates: Record<string, any> = { grams };
        if (meal) updates.meal = meal;

        const { error } = await this.supabase
            .from('food_entries')
            .update(updates)
            .eq('id', id)
            .eq('user_id', user.id);

        return !error;
    }

    async deleteFoodEntry(id: number): Promise<boolean> {
        const user = await this.getCurrentUser();
        if (!user) throw new Error('Utilisateur non authentifié');

        const { error } = await this.supabase
            .from('food_entries')
            .delete()
            .eq('id', id)
            .eq('user_id', user.id);

        return !error;
    }

    // ===== ARC — Boussole de vision (migration 20261116_arc_vision_inner_world) =====

    /** `null` si aucune boussole n'est enregistrée. Lève une erreur si la table est absente. */
    async getArcVision(): Promise<{ statement: string; updatedAt: string } | null> {
        const user = await this.getCurrentUser();
        if (!user) throw new Error('Utilisateur non authentifié');

        const { data, error } = await this.supabase
            .from('arc_vision')
            .select('statement, updated_at')
            .eq('user_id', user.id)
            .maybeSingle();

        if (error) throw error;
        if (!data) return null;
        return { statement: data.statement ?? '', updatedAt: data.updated_at };
    }

    async saveArcVision(statement: string): Promise<boolean> {
        const user = await this.getCurrentUser();
        if (!user) throw new Error('Utilisateur non authentifié');

        const { error } = await this.supabase
            .from('arc_vision')
            .upsert(
                { user_id: user.id, statement, updated_at: new Date().toISOString() },
                { onConflict: 'user_id' },
            );

        if (error) throw error;
        return true;
    }

    // ===== Monde intérieur — instantané Image Streaming × rêves =====

    async getInnerWorldSnapshot(): Promise<{ snapshot: import('@/types/innerWorld').InnerWorldSnapshot; syncedAt: string } | null> {
        const user = await this.getCurrentUser();
        if (!user) throw new Error('Utilisateur non authentifié');

        const { data, error } = await this.supabase
            .from('inner_world_snapshots')
            .select('snapshot, synced_at')
            .eq('user_id', user.id)
            .maybeSingle();

        if (error) throw error;
        if (!data?.snapshot) return null;
        return { snapshot: data.snapshot, syncedAt: data.synced_at };
    }

    async saveInnerWorldSnapshot(snapshot: import('@/types/innerWorld').InnerWorldSnapshot): Promise<string> {
        const user = await this.getCurrentUser();
        if (!user) throw new Error('Utilisateur non authentifié');

        const syncedAt = new Date().toISOString();
        const { error } = await this.supabase
            .from('inner_world_snapshots')
            .upsert(
                {
                    user_id: user.id,
                    snapshot,
                    generated_at: snapshot.generatedAt,
                    synced_at: syncedAt,
                },
                { onConflict: 'user_id' },
            );

        if (error) throw error;
        return syncedAt;
    }

    // ===== Cohérence cardiaque — séances (migration 20261123_coherence_sessions) =====
    // Lignes brutes (snake_case) : la conversion vit dans services/coherenceSessionService.ts.

    /** Toutes les séances de l'utilisateur, plus anciennes d'abord. Lève une erreur si la table est absente. */
    async getCoherenceSessionRows(): Promise<Record<string, unknown>[]> {
        const user = await this.getCurrentUser();
        if (!user) throw new Error('Utilisateur non authentifié');

        const { data, error } = await this.supabase
            .from('coherence_sessions')
            .select('id, ended_at, mode, source, duration_ms, beats, avg_score, high_pct, avg_bpm, rmssd, sdnn, algo_version')
            .eq('user_id', user.id)
            .order('ended_at', { ascending: true });

        if (error) throw error;
        return (data ?? []) as Record<string, unknown>[];
    }

    /** Ajoute ou met à jour des séances (clé : user_id + id) — idempotent. */
    async upsertCoherenceSessionRows(rows: Record<string, unknown>[]): Promise<void> {
        if (rows.length === 0) return;
        const user = await this.getCurrentUser();
        if (!user) throw new Error('Utilisateur non authentifié');

        const { error } = await this.supabase
            .from('coherence_sessions')
            .upsert(rows.map((row) => ({ ...row, user_id: user.id })), { onConflict: 'user_id,id' });

        if (error) throw error;
    }

    /** Efface toutes les séances de l'utilisateur (tous appareils). */
    async deleteAllCoherenceSessions(): Promise<void> {
        const user = await this.getCurrentUser();
        if (!user) throw new Error('Utilisateur non authentifié');

        const { error } = await this.supabase
            .from('coherence_sessions')
            .delete()
            .eq('user_id', user.id);

        if (error) throw error;
    }

    // ===== Symbole & émotion (migration 20261222_desire_symbols) =====
    // Lignes brutes (snake_case) : la conversion vit dans utils/symbols/symbolModel.ts.

    /** Lignes de l'utilisateur, toutes pages confondues (PostgREST en renvoie 1000 au plus). Lève une erreur si la table est absente. */
    private async selectAllOwnRows(table: string, columns: string): Promise<Record<string, unknown>[]> {
        const user = await this.getCurrentUser();
        if (!user) throw new Error('Utilisateur non authentifié');

        const pageSize = 1000;
        const rows: Record<string, unknown>[] = [];
        for (;;) {
            const { data, error } = await this.supabase
                .from(table)
                .select(columns)
                .eq('user_id', user.id)
                .order('id', { ascending: true })
                .range(rows.length, rows.length + pageSize - 1);

            if (error) throw error;
            const page = (data ?? []) as unknown as Record<string, unknown>[];
            rows.push(...page);
            if (page.length < pageSize) return rows;
        }
    }

    /** Ajoute ou met à jour des lignes (clé : user_id + id) — idempotent. */
    private async upsertOwnRows(table: string, rows: Record<string, unknown>[]): Promise<void> {
        if (rows.length === 0) return;
        const user = await this.getCurrentUser();
        if (!user) throw new Error('Utilisateur non authentifié');

        const { error } = await this.supabase
            .from(table)
            .upsert(rows.map((row) => ({ ...row, user_id: user.id })), { onConflict: 'user_id,id' });

        if (error) throw error;
    }

    getDesireSymbolRows(): Promise<Record<string, unknown>[]> {
        return this.selectAllOwnRows(
            'desire_symbols',
            'id, desire_id, glyph, color, intentions, emotions, memory, created_at, updated_at, deleted_at',
        );
    }

    upsertDesireSymbolRows(rows: Record<string, unknown>[]): Promise<void> {
        return this.upsertOwnRows('desire_symbols', rows);
    }

    getSymbolSessionRows(): Promise<Record<string, unknown>[]> {
        return this.selectAllOwnRows(
            'symbol_sessions',
            'id, symbol_id, desire_id, mode, cycles, before_score, alone_score, note, ended_at',
        );
    }

    upsertSymbolSessionRows(rows: Record<string, unknown>[]): Promise<void> {
        return this.upsertOwnRows('symbol_sessions', rows);
    }
}

export default SupabaseDatabaseClient;
