import React, { useState, useEffect, useRef } from 'react';
import {
    View,
    Text,
    TextInput,
    TouchableOpacity,
    StyleSheet,
    ActivityIndicator,
    KeyboardAvoidingView,
    Platform,
    Alert,
} from 'react-native';
import { SvgXml } from 'react-native-svg';
import { router } from 'expo-router';
import { login } from '../../src/services/auth.service';
import { useAuthStore } from '../../src/store/authStore';
import { useSyncStore } from '../../src/store/syncStore';
import { useNetworkStatus } from '../../src/hooks/useNetworkStatus';

export default function LoginScreen(): React.ReactElement {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [lockoutSeconds, setLockoutSeconds] = useState(0);
    const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null);

    // Captcha State
    const [captchaRequired, setCaptchaRequired] = useState(false);
    const [captchaSvg, setCaptchaSvg] = useState<string | null>(null);
    const [captchaId, setCaptchaId] = useState<string | null>(null);
    const [captchaInput, setCaptchaInput] = useState('');

    // Countdown timer for lockout
    useEffect(() => {
        if (lockoutSeconds > 0) {
            countdownRef.current = setInterval(() => {
                setLockoutSeconds(prev => {
                    if (prev <= 1) {
                        clearInterval(countdownRef.current!);
                        setError(null);
                        return 0;
                    }
                    return prev - 1;
                });
            }, 1000);
        }
        return () => { if (countdownRef.current) clearInterval(countdownRef.current); };
    }, [lockoutSeconds]);

    const { setUser } = useAuthStore();
    const { performFullSync } = useSyncStore();
    const { isConnected } = useNetworkStatus();

    const handleLogin = async () => {
        if (!email.trim() || !password.trim()) {
            setError('Please enter email and password');
            return;
        }

        if (lockoutSeconds > 0) {
            setError(`Account locked. Try again in ${lockoutSeconds} seconds.`);
            return;
        }

        if (!isConnected) {
            Alert.alert(
                'No Internet Connection',
                'Internet is required for first login. Please connect and try again.',
                [{ text: 'OK' }]
            );
            return;
        }

        setIsLoading(true);
        setError(null);

        try {
            const user = await login({
                email,
                password,
                ...(captchaRequired ? { captchaId: captchaId!, captchaCode: captchaInput } : {})
            });
            setUser(user);
            await performFullSync();
            router.replace('/(main)');
        } catch (err: any) {
            const responseData = err?.response?.data;
            if (responseData?.error === 'ACCOUNT_LOCKED') {
                const secs = responseData?.data?.lockoutSeconds || 60;
                setLockoutSeconds(secs);
                setError(`🔐 Account locked for ${secs}s due to too many failed attempts.`);
            } else if (responseData?.error === 'CAPTCHA_REQUIRED' || responseData?.error === 'CAPTCHA_INVALID') {
                setCaptchaRequired(true);
                setCaptchaSvg(responseData.data.captchaCode); // Because captchaCode is actual SVG data from service
                setCaptchaId(responseData.data.captchaId);
                setCaptchaInput('');
                setError(responseData.message || 'Please enter the verification code');
            } else {
                const message = responseData?.message || (err instanceof Error ? err.message : 'Login failed');
                setError(message);
            }
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <KeyboardAvoidingView
            style={styles.container}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
            <View style={styles.content}>
                <View style={styles.header}>
                    <Text style={styles.title}>⚡ Chatbot SAR</Text>
                    <Text style={styles.subtitle}>Technical Assistant</Text>
                </View>

                <View style={styles.form}>
                    {error && (
                        <View style={lockoutSeconds > 0 ? styles.lockoutContainer : styles.errorContainer}>
                            <Text style={lockoutSeconds > 0 ? styles.lockoutText : styles.errorText}>{error}</Text>
                            {lockoutSeconds > 0 && (
                                <Text style={styles.countdownText}>{lockoutSeconds}s remaining</Text>
                            )}
                        </View>
                    )}

                    <TextInput
                        style={styles.input}
                        placeholder="Email or ID Number"
                        placeholderTextColor="#9CA3AF"
                        value={email}
                        onChangeText={setEmail}
                        autoCapitalize="none"
                        autoComplete="email"
                        editable={!isLoading && lockoutSeconds === 0}
                    />

                    <TextInput
                        style={styles.input}
                        placeholder="Password"
                        placeholderTextColor="#9CA3AF"
                        value={password}
                        onChangeText={setPassword}
                        secureTextEntry
                        autoComplete="password"
                        editable={!isLoading && lockoutSeconds === 0}
                    />

                    {captchaRequired && captchaSvg && lockoutSeconds === 0 && (
                        <View style={styles.captchaContainer}>
                            <View style={styles.captchaImageContainer}>
                                <SvgXml xml={captchaSvg} width="150" height="50" fallback={
                                    <Text style={styles.captchaFallbackText}>CAPTCHA Image</Text>
                                } />
                            </View>
                            <TextInput
                                style={styles.input}
                                placeholder="Enter Verification Code"
                                placeholderTextColor="#9CA3AF"
                                value={captchaInput}
                                onChangeText={setCaptchaInput}
                                autoCapitalize="none"
                                editable={!isLoading && lockoutSeconds === 0}
                            />
                        </View>
                    )}

                    <TouchableOpacity
                        style={[styles.button, isLoading && styles.buttonDisabled]}
                        onPress={handleLogin}
                        disabled={isLoading}
                    >
                        {isLoading ? (
                            <ActivityIndicator color="#FFFFFF" />
                        ) : (
                            <Text style={styles.buttonText}>Sign In & Sync</Text>
                        )}
                    </TouchableOpacity>

                    {!isConnected && (
                        <View style={styles.offlineWarning}>
                            <Text style={styles.offlineText}>
                                ⚠️ No internet connection. Login requires internet for first-time sync.
                            </Text>
                        </View>
                    )}
                </View>
            </View>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#000000', // Pure Black
    },
    content: {
        flex: 1,
        justifyContent: 'center',
        paddingHorizontal: 24,
    },
    header: {
        alignItems: 'center',
        marginBottom: 60, // More spacing
    },
    title: {
        fontSize: 32,
        fontWeight: '700',
        color: '#FFFFFF',
        marginBottom: 8,
        letterSpacing: 0.5,
    },
    subtitle: {
        color: '#6B7280', // Lighter grey
        letterSpacing: 2,
        textTransform: 'uppercase',
        fontSize: 11,
        fontWeight: '700',
    },
    form: {
        gap: 16,
    },
    input: {
        backgroundColor: '#1C1C1E', // Darker grey for inputs
        borderRadius: 16, // More rounded
        padding: 18,
        fontSize: 16,
        color: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#2C2C2E', // Subtle border
    },
    button: {
        backgroundColor: '#2563EB', // Blue 600
        borderRadius: 16,
        paddingVertical: 18,
        alignItems: 'center',
        marginTop: 24,
        shadowColor: '#2563EB',
        shadowOffset: {
            width: 0,
            height: 4,
        },
        shadowOpacity: 0.3,
        shadowRadius: 8,
        elevation: 5,
    },
    buttonDisabled: {
        backgroundColor: '#1F2937',
        shadowOpacity: 0,
    },
    buttonText: {
        color: '#FFFFFF',
        fontSize: 16,
        fontWeight: '600',
        letterSpacing: 0.5,
    },
    errorContainer: {
        backgroundColor: 'rgba(239, 68, 68, 0.1)', // Red 500 with opacity
        padding: 12,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: 'rgba(239, 68, 68, 0.2)',
    },
    errorText: {
        color: '#EF4444', // Red 500
        fontSize: 14,
        textAlign: 'center',
    },
    offlineWarning: {
        backgroundColor: '#451a03',
        padding: 12,
        borderRadius: 12,
        marginTop: 8,
    },
    offlineText: {
        color: '#fbbf24',
        fontSize: 13,
        textAlign: 'center',
    },
    hint: {
        color: '#4B5563',
        fontSize: 12,
        textAlign: 'center',
        marginTop: 40,
    },
    captchaContainer: {
        alignItems: 'center',
        gap: 12,
        marginTop: 8,
    },
    captchaImageContainer: {
        backgroundColor: '#FFFFFF',
        borderRadius: 8,
        padding: 4,
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: 60,
        minWidth: 160,
    },
    captchaFallbackText: {
        color: '#000',
        fontSize: 12,
    },
    lockoutContainer: {
        backgroundColor: 'rgba(251, 191, 36, 0.1)',
        padding: 12,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: 'rgba(251, 191, 36, 0.3)',
        alignItems: 'center',
    },
    lockoutText: {
        color: '#FCD34D',
        fontSize: 14,
        textAlign: 'center',
        fontWeight: '600',
    },
    countdownText: {
        color: '#F59E0B',
        fontSize: 22,
        fontWeight: '700',
        marginTop: 6,
    },
});
