'use client';

import { create } from 'zustand';
import { api, setTokens, clearTokens, getAccessToken } from '@/lib/api';
import type { User, ApiResponse, LoginResponse } from '@/types';
import { AxiosError } from 'axios';

interface CaptchaData {
    captchaId: string;
    captchaCode: string;
}

interface AuthState {
    user: User | null;
    isAuthenticated: boolean;
    isLoading: boolean;
    error: string | null;
    captcha: CaptchaData | null;
    lockoutUntil: number | null; // timestamp in ms

    login: (email: string, password: string, captchaId?: string, captchaCode?: string) => Promise<void>;
    logout: () => Promise<void>;
    checkAuth: () => Promise<void>;
    clearError: () => void;
    clearCaptcha: () => void;
    checkLockout: () => boolean;
    clearLockout: () => void;
}

const LOCKOUT_STORAGE_KEY = 'login_lockout_until';

function getSavedLockout(): number | null {
    if (typeof window === 'undefined') return null;
    const saved = localStorage.getItem(LOCKOUT_STORAGE_KEY);
    if (!saved) return null;
    const ts = parseInt(saved, 10);
    if (isNaN(ts) || ts <= Date.now()) {
        localStorage.removeItem(LOCKOUT_STORAGE_KEY);
        return null;
    }
    return ts;
}

function saveLockout(until: number): void {
    if (typeof window === 'undefined') return;
    localStorage.setItem(LOCKOUT_STORAGE_KEY, until.toString());
}

function removeLockout(): void {
    if (typeof window === 'undefined') return;
    localStorage.removeItem(LOCKOUT_STORAGE_KEY);
}

export const useAuthStore = create<AuthState>((set, get) => ({
    user: null,
    isAuthenticated: false,
    isLoading: true,
    error: null,
    captcha: null,
    lockoutUntil: getSavedLockout(),

    login: async (email: string, password: string, captchaId?: string, captchaCode?: string) => {
        // Client-side lockout check
        const currentLockout = get().lockoutUntil;
        if (currentLockout && currentLockout > Date.now()) {
            const secs = Math.ceil((currentLockout - Date.now()) / 1000);
            set({ error: `Too many failed attempts. Please try again in ${secs} seconds.` });
            throw new Error('Account locked');
        }

        set({ isLoading: true, error: null });

        try {
            const payload: Record<string, string> = {
                email,
                password,
                deviceId: 'web-admin-panel',
            };
            if (captchaId) payload.captchaId = captchaId;
            if (captchaCode) payload.captchaCode = captchaCode;

            const response = await api.post<ApiResponse<LoginResponse>>('/auth/login', payload);

            if (!response.data.success || !response.data.data) {
                throw new Error(response.data.message || 'Login failed');
            }

            const { accessToken, refreshToken, user } = response.data.data;

            const allowedRoles = ['system_owner', 'teamleader', 'l1_team_leader', 'technical', 'manager', 'section_head', 'audit'];
            if (!allowedRoles.includes(user.role)) {
                throw new Error('Access denied. Panel privileges required.');
            }

            removeLockout();
            setTokens(accessToken, refreshToken);
            set({ user, isAuthenticated: true, isLoading: false, captcha: null, lockoutUntil: null });
        } catch (error) {
            if (error instanceof AxiosError && error.response?.data) {
                const data = error.response.data;

                // Handle lockout
                if (data.error === 'ACCOUNT_LOCKED') {
                    const lockoutSeconds = data.data?.lockoutSeconds || 300;
                    const lockoutUntil = Date.now() + lockoutSeconds * 1000;
                    saveLockout(lockoutUntil);
                    set({
                        error: data.message,
                        captcha: null,
                        lockoutUntil,
                        isLoading: false,
                    });
                    throw new Error(data.message);
                }

                // Handle captcha
                if (data.error === 'CAPTCHA_REQUIRED' || data.error === 'CAPTCHA_INVALID') {
                    set({
                        error: data.message || 'Verification required',
                        captcha: data.data as CaptchaData,
                        isLoading: false,
                    });
                    throw new Error(data.message);
                }
            }

            const message = error instanceof Error ? error.message : 'Login failed';
            set({ error: message, isLoading: false });
            throw error;
        }
    },

    logout: async () => {
        try {
            await api.post('/auth/logout', {
                refreshToken: localStorage.getItem('refreshToken'),
                deviceId: 'web-admin-panel',
            });
        } catch {
            // Ignore logout API errors
        } finally {
            clearTokens();
            set({ user: null, isAuthenticated: false, isLoading: false });
        }
    },

    checkAuth: async () => {
        const token = getAccessToken();

        if (!token) {
            set({ isAuthenticated: false, isLoading: false });
            return;
        }

        try {
            const response = await api.get<ApiResponse<{ user: User }>>('/auth/me');

            if (response.data.success && response.data.data?.user) {
                set({
                    user: response.data.data.user,
                    isAuthenticated: true,
                    isLoading: false
                });
            } else {
                throw new Error('Not authenticated');
            }
        } catch {
            clearTokens();
            set({ user: null, isAuthenticated: false, isLoading: false });
        }
    },

    clearError: () => set({ error: null }),
    clearCaptcha: () => set({ captcha: null }),
    checkLockout: () => {
        const lockout = get().lockoutUntil;
        if (lockout && lockout <= Date.now()) {
            removeLockout();
            set({ lockoutUntil: null, error: null });
            return false;
        }
        return !!(lockout && lockout > Date.now());
    },
    clearLockout: () => {
        removeLockout();
        set({ lockoutUntil: null });
    },
}));
