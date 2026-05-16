import api from './api';
import { saveTokens, getRefreshToken, clearTokens, getDeviceId } from './secureStorage';
import type { User, LoginResponse, ApiResponse } from '../types';

export interface LoginCredentials {
    email: string;
    password: string;
    captchaId?: string;
    captchaCode?: string;
}

/**
 * Login user and store tokens
 */
export async function login(credentials: LoginCredentials): Promise<User> {
    try {
        console.log('🔐 Starting login...');
        const deviceId = await getDeviceId();
        console.log('📱 Device ID:', deviceId);

        console.log('📡 Sending login request...');
        const response = await api.post<ApiResponse<LoginResponse>>('/auth/login', {
            ...credentials,
            deviceId,
        });

        console.log('✅ Login response received:', response.status);

        if (!response.data.success || !response.data.data) {
            throw new Error(response.data.message || 'Login failed');
        }

        const { accessToken, refreshToken, user } = response.data.data;

        // Store tokens securely
        await saveTokens(accessToken, refreshToken);

        console.log('✅ Login successful for:', user.email);
        console.log('👤 User Data:', JSON.stringify(user, null, 2));
        return user;
    } catch (error: any) {
        console.error('❌ Login error:', {
            message: error.message,
            code: error.code,
            response: error.response?.data,
            config: {
                url: error.config?.url,
                baseURL: error.config?.baseURL,
            }
        });

        // Handle network errors
        if (error.code === 'ERR_NETWORK' || error.message === 'Network Error') {
            throw new Error('Cannot connect to server. Please check your network connection.');
        }

        // Handle timeout errors
        if (error.code === 'ECONNABORTED') {
            throw new Error('Connection timeout. Please try again.');
        }

        // Re-throw with original error to preserve the data payload for the UI
        throw error;
    }
}

/**
 * Logout user
 */
export async function logout(): Promise<void> {
    try {
        const refreshToken = await getRefreshToken();
        const deviceId = await getDeviceId();

        if (refreshToken) {
            await api.post('/auth/logout', {
                refreshToken,
                deviceId,
            });
        }
    } catch {
        // Ignore logout API errors
    } finally {
        // Always clear local tokens
        await clearTokens();
    }
}

/**
 * Check if user is authenticated (has valid tokens)
 */
export async function checkAuth(): Promise<boolean> {
    const refreshToken = await getRefreshToken();
    return !!refreshToken;
}
