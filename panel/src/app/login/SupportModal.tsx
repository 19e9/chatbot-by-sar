'use client';

import { useState, useEffect, useCallback } from 'react';
import { MessageSquare, X, Send, ShieldAlert } from 'lucide-react';
import { api } from '@/lib/api';
import { AxiosError } from 'axios';

const PROBLEM_TYPES = [
    { value: 'forgot_password', label: 'Forgot Password' },
    { value: 'update_password', label: 'Update Password' },
    { value: 'change_email', label: 'Change Email' },
    { value: 'system_error', label: 'System Error' },
    { value: 'other', label: 'Other' },
];

const LOCKOUT_STORAGE_KEY = 'support_lockout_until';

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

export default function SupportModal() {
    const [isOpen, setIsOpen] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isSuccess, setIsSuccess] = useState(false);
    const [error, setError] = useState('');
    const [lockoutUntil, setLockoutUntil] = useState<number | null>(getSavedLockout());
    const [countdown, setCountdown] = useState(0);
    const [formData, setFormData] = useState({
        fullName: '',
        email: '',
        idNumber: '',
        problemType: 'forgot_password',
        message: '',
    });

    // Countdown timer
    const updateCountdown = useCallback(() => {
        if (lockoutUntil && lockoutUntil > Date.now()) {
            setCountdown(Math.ceil((lockoutUntil - Date.now()) / 1000));
        } else {
            setCountdown(0);
            if (lockoutUntil) {
                localStorage.removeItem(LOCKOUT_STORAGE_KEY);
                setLockoutUntil(null);
            }
        }
    }, [lockoutUntil]);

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
        setError('');
        setIsSubmitting(true);

        try {
            await api.post('/auth/support', formData);
            setIsSuccess(true);
            setFormData({
                fullName: '',
                email: '',
                idNumber: '',
                problemType: 'forgot_password',
                message: '',
            });
            setTimeout(() => {
                setIsOpen(false);
                setIsSuccess(false);
            }, 3000);
        } catch (err) {
            if (err instanceof AxiosError && err.response?.data) {
                const data = err.response.data;

                if (data.error === 'SUPPORT_LOCKED') {
                    const lockoutSeconds = data.data?.lockoutSeconds || 300;
                    const until = Date.now() + lockoutSeconds * 1000;
                    localStorage.setItem(LOCKOUT_STORAGE_KEY, until.toString());
                    setLockoutUntil(until);
                    setError(data.message);
                } else if (data.error === 'INVALID_IDENTITY') {
                    setError(data.message);
                } else {
                    setError(data.message || 'Failed to submit ticket. Please try again.');
                }
            } else {
                setError('Failed to submit ticket. Please try again.');
            }
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <>
            {/* Floating Action Button */}
            <button
                onClick={() => setIsOpen(true)}
                className="fixed bottom-6 right-6 p-4 bg-blue-600 hover:bg-blue-700 text-white rounded-full shadow-lg transition-all duration-300 hover:scale-110 z-50 flex items-center justify-center"
                aria-label="Contact Support"
            >
                <MessageSquare className="w-6 h-6" />
            </button>

            {/* Modal Backdrop */}
            {isOpen && (
                <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-4 sm:p-0">
                    {/* Modal Content */}
                    <div
                        className="bg-gray-900 w-full max-w-md rounded-t-2xl sm:rounded-2xl shadow-2xl border border-gray-800 transform transition-all duration-300 animate-in slide-in-from-bottom-10 fade-in"
                        role="dialog"
                        aria-modal="true"
                    >
                        {/* Header */}
                        <div className="flex items-center justify-between p-4 border-b border-gray-800">
                            <div className="flex items-center space-x-2">
                                <div className="p-2 bg-blue-500/10 rounded-lg">
                                    <MessageSquare className="w-5 h-5 text-blue-500" />
                                </div>
                                <h2 className="text-lg font-semibold text-white">Contact Support</h2>
                            </div>
                            <button
                                onClick={() => setIsOpen(false)}
                                className="p-2 text-gray-400 hover:text-white rounded-lg hover:bg-gray-800 transition-colors"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        {/* Body */}
                        <div className="p-6">
                            {isSuccess ? (
                                <div className="text-center py-8">
                                    <div className="w-16 h-16 bg-green-500/10 rounded-full flex items-center justify-center mx-auto mb-4">
                                        <div className="w-8 h-8 text-green-500">✓</div>
                                    </div>
                                    <h3 className="text-xl font-bold text-white mb-2">Message Sent!</h3>
                                    <p className="text-gray-400">
                                        Thank you for contacting us. We will get back to you shortly.
                                    </p>
                                </div>
                            ) : (
                                <form onSubmit={handleSubmit} className="space-y-4">
                                    {/* Lockout Banner */}
                                    {isLocked && (
                                        <div className="p-4 bg-red-900/60 border border-red-600 rounded-lg text-center">
                                            <ShieldAlert className="h-7 w-7 text-red-400 mx-auto mb-2" />
                                            <p className="text-sm text-red-300 font-medium mb-1">
                                                Too many attempts. Temporarily blocked.
                                            </p>
                                            <div className="text-2xl font-mono font-bold text-red-400 tabular-nums">
                                                {formatCountdown(countdown)}
                                            </div>
                                        </div>
                                    )}

                                    {/* Error */}
                                    {!isLocked && error && (
                                        <div className="p-3 bg-red-900/50 border border-red-700 rounded-lg">
                                            <p className="text-sm text-red-300">{error}</p>
                                        </div>
                                    )}

                                    {/* Full Name */}
                                    <div>
                                        <label className="block text-sm font-medium text-gray-400 mb-1">
                                            Full Name
                                        </label>
                                        <input
                                            type="text"
                                            required
                                            disabled={isLocked}
                                            value={formData.fullName}
                                            onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                                            className="w-full px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white focus:outline-none focus:border-blue-500 disabled:opacity-40 disabled:cursor-not-allowed"
                                            placeholder="Your Name"
                                        />
                                    </div>

                                    {/* Email */}
                                    <div>
                                        <label className="block text-sm font-medium text-gray-400 mb-1">
                                            Email Address
                                        </label>
                                        <input
                                            type="email"
                                            required
                                            disabled={isLocked}
                                            value={formData.email}
                                            onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                                            className="w-full px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white focus:outline-none focus:border-blue-500 disabled:opacity-40 disabled:cursor-not-allowed"
                                            placeholder="you@example.com"
                                        />
                                    </div>

                                    {/* ID Number */}
                                    <div>
                                        <label className="block text-sm font-medium text-gray-400 mb-1">
                                            ID Number
                                        </label>
                                        <input
                                            type="text"
                                            required
                                            disabled={isLocked}
                                            inputMode="numeric"
                                            value={formData.idNumber}
                                            onChange={(e) => {
                                                const val = e.target.value.replace(/\D/g, '');
                                                setFormData({ ...formData, idNumber: val });
                                            }}
                                            className="w-full px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white focus:outline-none focus:border-blue-500 disabled:opacity-40 disabled:cursor-not-allowed"
                                            placeholder="Enter your ID Number"
                                        />
                                    </div>

                                    {/* Problem Type */}
                                    <div>
                                        <label className="block text-sm font-medium text-gray-400 mb-1">
                                            Problem Type
                                        </label>
                                        <div className="relative">
                                            <select
                                                required
                                                disabled={isLocked}
                                                value={formData.problemType}
                                                onChange={(e) => setFormData({ ...formData, problemType: e.target.value })}
                                                className="w-full px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white focus:outline-none focus:border-blue-500 appearance-none cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                                            >
                                                {PROBLEM_TYPES.map((type) => (
                                                    <option key={type.value} value={type.value}>
                                                        {type.label}
                                                    </option>
                                                ))}
                                            </select>
                                            <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none">
                                                <svg className="w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                                                </svg>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Message */}
                                    <div>
                                        <label className="block text-sm font-medium text-gray-400 mb-1">
                                            Message
                                        </label>
                                        <textarea
                                            required
                                            rows={4}
                                            disabled={isLocked}
                                            value={formData.message}
                                            onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                                            className="w-full px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white focus:outline-none focus:border-blue-500 resize-none disabled:opacity-40 disabled:cursor-not-allowed"
                                            placeholder="Type your message here..."
                                            minLength={10}
                                        />
                                    </div>

                                    {/* Submit Button */}
                                    <button
                                        type="submit"
                                        disabled={isSubmitting || isLocked}
                                        className="w-full py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-800 disabled:cursor-not-allowed text-white font-medium rounded-lg transition-colors flex items-center justify-center space-x-2 disabled:opacity-40"
                                    >
                                        {isSubmitting ? (
                                            <>
                                                <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                                <span>Sending...</span>
                                            </>
                                        ) : isLocked ? (
                                            <span>Locked</span>
                                        ) : (
                                            <>
                                                <Send className="w-5 h-5" />
                                                <span>Send Message</span>
                                            </>
                                        )}
                                    </button>
                                </form>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}
