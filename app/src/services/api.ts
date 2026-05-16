import axios, { AxiosInstance, AxiosError, InternalAxiosRequestConfig } from 'axios';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import {
    getAccessToken,
    getRefreshToken,
    saveTokens,
    clearTokens,
    getDeviceId,
} from './secureStorage';

const DEV_API_PORT = 3001;
const API_PATH = '/v1';

type ApiConfigSource = 'expo-host' | 'app-config' | 'android-emulator' | 'localhost';

function ensureApiPath(url: string): string {
    const normalizedUrl = url.replace(/\/+$/, '');
    return normalizedUrl.endsWith(API_PATH) ? normalizedUrl : `${normalizedUrl}${API_PATH}`;
}

function getExpoHostApiUrl(): string | null {
    const hostUri = Constants.expoConfig?.hostUri;

    if (!hostUri) {
        return null;
    }

    const host = hostUri.split(':')[0]?.trim();

    if (!host) {
        return null;
    }

    return `http://${host}:${DEV_API_PORT}${API_PATH}`;
}

function resolveApiConfig(): { apiUrl: string; source: ApiConfigSource } {
    const configuredApiUrl = Constants.expoConfig?.extra?.apiUrl;

    if (__DEV__) {
        const expoHostApiUrl = getExpoHostApiUrl();

        if (expoHostApiUrl) {
            return {
                apiUrl: expoHostApiUrl,
                source: 'expo-host',
            };
        }
    }

    if (configuredApiUrl) {
        return {
            apiUrl: ensureApiPath(configuredApiUrl),
            source: 'app-config',
        };
    }

    if (__DEV__ && Platform.OS === 'android') {
        return {
            apiUrl: `http://10.0.2.2:${DEV_API_PORT}${API_PATH}`,
            source: 'android-emulator',
        };
    }

    return {
        apiUrl: `http://localhost:${DEV_API_PORT}${API_PATH}`,
        source: 'localhost',
    };
}

const { apiUrl: API_URL, source: API_URL_SOURCE } = resolveApiConfig();

// Base URL without /v1 — used for downloading files (images, attachments)
export const API_BASE_URL = API_URL.replace(/\/v1\/?$/, '');

// Log API URL for debugging
console.log('🌐 API URL:', API_URL);
console.log('🌐 API BASE URL:', API_BASE_URL);
console.log('📱 Expo Config Extra:', Constants.expoConfig?.extra);

// Create axios instance
console.log('API URL source:', API_URL_SOURCE);

const api: AxiosInstance = axios.create({
    baseURL: API_URL,
    timeout: 60000,
    headers: {
        'Content-Type': 'application/json',
    },
});

// Clear Content-Type for FormData so axios sets multipart/form-data with correct boundary automatically
api.interceptors.request.use((config) => {
    if (config.data instanceof FormData) {
        delete config.headers['Content-Type'];
    }
    return config;
});

// Flag to prevent multiple refresh attempts
let isRefreshing = false;
let refreshSubscribers: ((token: string) => void)[] = [];

function subscribeTokenRefresh(callback: (token: string) => void): void {
    refreshSubscribers.push(callback);
}

function onRefreshed(token: string): void {
    refreshSubscribers.forEach((callback) => callback(token));
    refreshSubscribers = [];
}

// Request interceptor - add auth token
api.interceptors.request.use(
    async (config: InternalAxiosRequestConfig) => {
        const token = await getAccessToken();
        if (token) {
            config.headers.Authorization = `Bearer ${token}`;
        }
        return config;
    },
    (error) => Promise.reject(error)
);

// Response interceptor - handle token refresh
api.interceptors.response.use(
    (response) => response,
    async (error: AxiosError) => {
        const originalRequest = error.config;

        // If not 401 or no original request, reject
        if (!originalRequest || error.response?.status !== 401) {
            return Promise.reject(error);
        }

        // If already retried, reject
        if ((originalRequest as unknown as { _retry?: boolean })._retry) {
            return Promise.reject(error);
        }

        // If currently refreshing, wait for refresh to complete
        if (isRefreshing) {
            return new Promise((resolve) => {
                subscribeTokenRefresh((token: string) => {
                    originalRequest.headers.Authorization = `Bearer ${token}`;
                    resolve(api(originalRequest));
                });
            });
        }

        (originalRequest as unknown as { _retry?: boolean })._retry = true;
        isRefreshing = true;

        try {
            const refreshToken = await getRefreshToken();
            const deviceId = await getDeviceId();

            if (!refreshToken) {
                throw new Error('No refresh token');
            }

            // Call refresh endpoint
            const response = await axios.post(`${API_URL}/auth/refresh`, {
                refreshToken,
                deviceId,
            });

            const { accessToken: newAccessToken, refreshToken: newRefreshToken } = response.data.data;

            // Save new tokens
            await saveTokens(newAccessToken, newRefreshToken);

            // Update header and retry
            originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;

            // Notify subscribers
            onRefreshed(newAccessToken);

            isRefreshing = false;
            return api(originalRequest);
        } catch (refreshError) {
            isRefreshing = false;
            refreshSubscribers = [];

            // Clear tokens on refresh failure
            await clearTokens();

            return Promise.reject(refreshError);
        }
    }
);

export const analytics = {
    trackSearch: (term: string) => api.post('/admin/analytics/track-search', { term }),
    trackView: (issueId: string) => api.post(`/admin/analytics/track-view/${issueId}`),
};

export default api;
export { API_URL };
