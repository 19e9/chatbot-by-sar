'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/authStore';
import SupportModal from './SupportModal';
import { ShieldAlert } from 'lucide-react';

export default function LoginPage() {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [captchaInput, setCaptchaInput] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [captchaError, setCaptchaError] = useState('');
    const [countdown, setCountdown] = useState(0);
    const captchaInputRef = useRef<HTMLInputElement>(null);
    const { login, error, clearError, isAuthenticated, checkAuth, isLoading, captcha, lockoutUntil, checkLockout } = useAuthStore();
    const router = useRouter();

    useEffect(() => {
        checkAuth();
    }, [checkAuth]);

    useEffect(() => {
        if (!isLoading && isAuthenticated) {
            router.push('/dashboard');
        }
    }, [isAuthenticated, isLoading, router]);

    useEffect(() => {
        if (captcha) {
            setCaptchaInput('');
            setCaptchaError('');
            setTimeout(() => captchaInputRef.current?.focus(), 100);
        }
    }, [captcha]);

    // Countdown timer for lockout
    const updateCountdown = useCallback(() => {
        if (lockoutUntil && lockoutUntil > Date.now()) {
            setCountdown(Math.ceil((lockoutUntil - Date.now()) / 1000));
        } else {
            setCountdown(0);
            checkLockout();
        }
    }, [lockoutUntil, checkLockout]);

    useEffect(() => {
        updateCountdown();
        if (!lockoutUntil) return;

        const interval = setInterval(updateCountdown, 1000);
        return () => clearInterval(interval);
    }, [lockoutUntil, updateCountdown]);

    const isLocked = countdown > 0;

    const formatCountdown = (seconds: number) => {
        const m = Math.floor(seconds / 60);
        const s = seconds % 60;
        return `${m}:${s.toString().padStart(2, '0')}`;
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (isLocked) return;

        clearError();
        setCaptchaError('');
        setIsSubmitting(true);

        try {
            if (captcha) {
                if (!captchaInput || captchaInput.length !== 5) {
                    setCaptchaError('Please enter the 5-digit verification code');
                    setIsSubmitting(false);
                    return;
                }
                await login(email, password, captcha.captchaId, captchaInput);
            } else {
                await login(email, password);
            }
            router.push('/dashboard');
        } catch {
            setCaptchaInput('');
        } finally {
            setIsSubmitting(false);
        }
    };

    if (isLoading) {
        return (
            <div className="min-h-screen bg-gray-950 flex items-center justify-center">
                <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-500"></div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-gray-950 flex items-center justify-center p-4">
            <div className="w-full max-w-md">
                {/* Logo */}
                <div className="text-center mb-8">
                    <span className="text-5xl">🔧</span>
                    <h1 className="mt-4 text-3xl font-bold text-white">TroubleAdmin</h1>
                    <p className="mt-2 text-gray-400">Sign in to manage your knowledge base</p>
                </div>

                {/* Login Form */}
                <form onSubmit={handleSubmit} className="bg-gray-900 rounded-xl p-8 shadow-xl">
                    {/* Lockout Banner */}
                    {isLocked && (
                        <div className="mb-6 p-4 bg-red-900/60 border border-red-600 rounded-lg text-center">
                            <ShieldAlert className="h-8 w-8 text-red-400 mx-auto mb-2" />
                            <p className="text-sm text-red-300 font-medium mb-2">
                                Too many failed attempts. Account temporarily locked.
                            </p>
                            <div className="text-3xl font-mono font-bold text-red-400 tabular-nums">
                                {formatCountdown(countdown)}
                            </div>
                            <p className="text-xs text-red-400/70 mt-1">Please wait before trying again</p>
                        </div>
                    )}

                    {!isLocked && error && (
                        <div className="mb-6 p-4 bg-red-900/50 border border-red-700 rounded-lg">
                            <p className="text-sm text-red-300">{error}</p>
                        </div>
                    )}

                    <div className="space-y-5">
                        <div>
                            <label htmlFor="email" className="block text-sm font-medium text-gray-300 mb-2">
                                Email or ID Number
                            </label>
                            <input
                                id="email"
                                type="text"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                required
                                disabled={isLocked}
                                autoComplete="username"
                                className="w-full px-4 py-3 bg-gray-800 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:opacity-40 disabled:cursor-not-allowed"
                                placeholder="Enter Email or ID Number"
                            />
                        </div>

                        <div>
                            <label htmlFor="password" className="block text-sm font-medium text-gray-300 mb-2">
                                Password
                            </label>
                            <input
                                id="password"
                                type="password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                required
                                disabled={isLocked}
                                autoComplete="current-password"
                                className="w-full px-4 py-3 bg-gray-800 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:opacity-40 disabled:cursor-not-allowed"
                                placeholder="••••••••"
                            />
                        </div>

                        {/* Captcha Section */}
                        {captcha && !isLocked && (
                            <div className="space-y-3">
                                <div className="border border-yellow-600/50 bg-yellow-900/20 rounded-lg p-4">
                                    <p className="text-sm text-yellow-300 mb-3 text-center font-medium">
                                        Enter the verification code below
                                    </p>

                                    {/* Captcha Display */}
                                    <div className="flex justify-center mb-4 overflow-hidden rounded-lg border-2 border-gray-600">
                                        <div
                                            dangerouslySetInnerHTML={{ __html: captcha.captchaCode }}
                                            className="bg-[#1E3A5F] flex items-center justify-center"
                                        />
                                    </div>

                                    {/* Captcha Input */}
                                    <input
                                        ref={captchaInputRef}
                                        type="text"
                                        inputMode="numeric"
                                        maxLength={5}
                                        value={captchaInput}
                                        onChange={(e) => {
                                            const val = e.target.value.replace(/\D/g, '');
                                            setCaptchaInput(val);
                                            setCaptchaError('');
                                        }}
                                        className="w-full px-4 py-3 bg-gray-800 border border-gray-600 rounded-lg text-white text-center text-xl tracking-[0.5em] placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-yellow-500 focus:border-transparent font-mono"
                                        placeholder="_ _ _ _ _"
                                    />

                                    {captchaError && (
                                        <p className="text-xs text-red-400 mt-2 text-center">{captchaError}</p>
                                    )}
                                </div>
                            </div>
                        )}

                        <button
                            type="submit"
                            disabled={isSubmitting || isLocked}
                            className="w-full py-3 px-4 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-800 disabled:cursor-not-allowed text-white font-medium rounded-lg transition-colors duration-150 flex items-center justify-center disabled:opacity-40"
                        >
                            {isSubmitting ? (
                                <>
                                    <div className="animate-spin rounded-full h-5 w-5 border-t-2 border-b-2 border-white mr-2"></div>
                                    Signing in...
                                </>
                            ) : isLocked ? (
                                'Locked'
                            ) : (
                                'Sign In'
                            )}
                        </button>
                    </div>
                </form>
            </div>

            {/* Support Modal */}
            <SupportModal />
        </div>
    );
}
