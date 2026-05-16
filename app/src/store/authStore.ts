import { create } from 'zustand';
import type { User } from '../types';
import { getUserProfile, saveUserProfile, clearUserProfile } from '../db/queries';
import { syncPushToken } from '../utils/pushNotifications';

interface AuthState {
    user: User | null;
    isAuthenticated: boolean;
    isLoading: boolean;

    // Actions
    setUser: (user: User) => void;
    loadUser: () => Promise<void>;
    clearUser: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
    user: null,
    isAuthenticated: false,
    isLoading: true,

    setUser: (user: User) => {
        // Save to SQLite
        saveUserProfile(user).catch(console.error);
        set({ user, isAuthenticated: true, isLoading: false });
        syncPushToken();
    },

    loadUser: async () => {
        try {
            const user = await getUserProfile();
            set({ user, isAuthenticated: !!user, isLoading: false });
            if (user) {
                syncPushToken();
            }
        } catch (error) {
            console.error('Failed to load user:', error);
            set({ user: null, isAuthenticated: false, isLoading: false });
        }
    },

    clearUser: async () => {
        await clearUserProfile();
        set({ user: null, isAuthenticated: false, isLoading: false });
    },
}));
