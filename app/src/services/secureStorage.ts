import * as SecureStore from 'expo-secure-store';

const KEYS = {
    ACCESS_TOKEN: 'auth_access_token',
    REFRESH_TOKEN: 'auth_refresh_token',
    DEVICE_ID: 'device_id',
} as const;

/**
 * Store access token securely
 */
export async function saveAccessToken(token: string): Promise<void> {
    await SecureStore.setItemAsync(KEYS.ACCESS_TOKEN, token);
}

/**
 * Get access token
 */
export async function getAccessToken(): Promise<string | null> {
    return await SecureStore.getItemAsync(KEYS.ACCESS_TOKEN);
}

/**
 * Store refresh token securely
 */
export async function saveRefreshToken(token: string): Promise<void> {
    await SecureStore.setItemAsync(KEYS.REFRESH_TOKEN, token);
}

/**
 * Get refresh token
 */
export async function getRefreshToken(): Promise<string | null> {
    return await SecureStore.getItemAsync(KEYS.REFRESH_TOKEN);
}

/**
 * Save both tokens
 */
export async function saveTokens(accessToken: string, refreshToken: string): Promise<void> {
    await Promise.all([
        saveAccessToken(accessToken),
        saveRefreshToken(refreshToken),
    ]);
}

/**
 * Clear all tokens (logout)
 */
export async function clearTokens(): Promise<void> {
    await Promise.all([
        SecureStore.deleteItemAsync(KEYS.ACCESS_TOKEN),
        SecureStore.deleteItemAsync(KEYS.REFRESH_TOKEN),
    ]);
}

/**
 * Get or create device ID
 */
export async function getDeviceId(): Promise<string> {
    let deviceId = await SecureStore.getItemAsync(KEYS.DEVICE_ID);

    if (!deviceId) {
        // Generate a simple UUID
        deviceId = 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
            const r = (Math.random() * 16) | 0;
            const v = c === 'x' ? r : (r & 0x3) | 0x8;
            return v.toString(16);
        });
        await SecureStore.setItemAsync(KEYS.DEVICE_ID, deviceId);
    }

    return deviceId;
}

/**
 * Check if user has stored credentials
 */
export async function hasStoredCredentials(): Promise<boolean> {
    const [accessToken, refreshToken] = await Promise.all([
        getAccessToken(),
        getRefreshToken(),
    ]);
    return !!(accessToken && refreshToken);
}
