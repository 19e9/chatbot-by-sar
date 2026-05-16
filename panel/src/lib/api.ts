import axios, { AxiosInstance, AxiosError, InternalAxiosRequestConfig } from 'axios';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/v1';

// Get the API base URL without the /v1 suffix, for constructing file URLs
const API_BASE = API_URL.replace(/\/v1\/?$/, '');

/**
 * Convert a file URL (relative or absolute) to a full URL.
 * Handles both relative paths (/uploads/...) and legacy absolute URLs.
 */
export function getFileUrl(url: string): string {
    if (!url) return url;
    if (url.startsWith('/')) return `${API_BASE}${url}`;
    return url;
}

// Token storage helpers
const getAccessToken = () => {
    if (typeof window === 'undefined') return null;
    return localStorage.getItem('accessToken');
};

const getRefreshToken = () => {
    if (typeof window === 'undefined') return null;
    return localStorage.getItem('refreshToken');
};

const setTokens = (accessToken: string, refreshToken: string) => {
    localStorage.setItem('accessToken', accessToken);
    localStorage.setItem('refreshToken', refreshToken);
};

const clearTokens = () => {
    localStorage.removeItem('accessToken');
    localStorage.removeItem('refreshToken');
};

// Create axios instance
const api: AxiosInstance = axios.create({
    baseURL: API_URL,
    timeout: 30000,
    headers: {
        'Content-Type': 'application/json',
    },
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

// Request interceptor
api.interceptors.request.use(
    (config: InternalAxiosRequestConfig) => {
        const token = getAccessToken();
        if (token) {
            config.headers.Authorization = `Bearer ${token}`;
        }
        return config;
    },
    (error) => Promise.reject(error)
);

// Response interceptor with token refresh
api.interceptors.response.use(
    (response) => response,
    async (error: AxiosError) => {
        const originalRequest = error.config;

        if (!originalRequest || error.response?.status !== 401) {
            return Promise.reject(error);
        }

        if ((originalRequest as unknown as { _retry?: boolean })._retry) {
            clearTokens();
            window.location.href = '/login';
            return Promise.reject(error);
        }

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
            const refreshToken = getRefreshToken();

            if (!refreshToken) {
                throw new Error('No refresh token');
            }

            const response = await axios.post(`${API_URL}/auth/refresh`, {
                refreshToken,
                deviceId: 'web-admin-panel',
            });

            const { accessToken: newAccessToken, refreshToken: newRefreshToken } = response.data.data;

            setTokens(newAccessToken, newRefreshToken);
            originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
            onRefreshed(newAccessToken);

            isRefreshing = false;
            return api(originalRequest);
        } catch (refreshError) {
            isRefreshing = false;
            refreshSubscribers = [];
            clearTokens();
            window.location.href = '/login';
            return Promise.reject(refreshError);
        }
    }
);

export const analytics = {
    trackSearch: (term: string) => api.post('/admin/analytics/track-search', { term }),
    trackView: (incidentId: string) => api.post(`/admin/analytics/track-view/${incidentId}`),
    getTopIncidents: () => api.get('/admin/analytics/top-incidents'),
    getTopKeywords: () => api.get('/admin/analytics/top-keywords'),
    getSystemStats: () => api.get('/admin/analytics/system-stats'),
};

export { api, setTokens, clearTokens, getAccessToken };
export default api;
