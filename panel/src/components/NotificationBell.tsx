'use client';

import { useState, useEffect, useRef } from 'react';
import { Bell, X, CheckCheck, Send } from 'lucide-react';
import api from '@/lib/api';
import type { ApiResponse, User } from '@/types';
import { useAuthStore } from '@/store/authStore';

interface NotificationItem {
    _id: string;
    type: string;
    title: string;
    body: string;
    isRead: boolean;
    createdAt: string;
    createdBy?: { firstName: string; lastName: string };
}

const TYPE_ICONS: Record<string, string> = {
    new_incident: '📋',
    new_user: '👤',
    failed_login: '🔐',
    system_change: '⚙️',
    custom: '💬',
    incident_updated: '✏️',
    incident_deleted: '🗑️',
    user_updated: '✏️',
    user_deleted: '🗑️',
};

function timeAgo(dateStr: string) {
    const diff = Date.now() - new Date(dateStr).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    return `${Math.floor(hrs / 24)}d ago`;
}

export function NotificationBell() {
    const { user } = useAuthStore();
    const [open, setOpen] = useState(false);
    const [notifications, setNotifications] = useState<NotificationItem[]>([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const [isLoading, setIsLoading] = useState(false);
    const prevUnreadCount = useRef(0);

    const dropdownRef = useRef<HTMLDivElement>(null);

    const playNotificationSound = () => {
        try {
            const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.type = 'sine';
            osc.frequency.setValueAtTime(880, ctx.currentTime); // A5 note
            gain.gain.setValueAtTime(0.05, ctx.currentTime); // Very soft volume
            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
            osc.start(ctx.currentTime);
            osc.stop(ctx.currentTime + 0.3);
        } catch (e) {
            // Web Audio API not supported or blocked
        }
    };

    const fetchUnread = async () => {
        try {
            const res = await api.get<ApiResponse<{ count: number }>>('/admin/notifications/unread-count');
            if (res.data.success) setUnreadCount(res.data.data?.count ?? 0);
        } catch { /* silent */ }
    };

    const fetchNotifications = async () => {
        setIsLoading(true);
        try {
            const res = await api.get<ApiResponse<{ notifications: NotificationItem[] }>>('/admin/notifications?limit=15');
            if (res.data.success) setNotifications(res.data.data?.notifications ?? []);
        } catch { /* silent */ } finally { setIsLoading(false); }
    };

    useEffect(() => {
        fetchUnread();
        const interval = setInterval(fetchUnread, 30000);
        return () => clearInterval(interval);
    }, []);

    useEffect(() => {
        if (open) fetchNotifications();
    }, [open]);

    // Play sound when unread count increases
    useEffect(() => {
        if (unreadCount > prevUnreadCount.current && prevUnreadCount.current !== 0) {
            playNotificationSound();
        }
        prevUnreadCount.current = unreadCount;
    }, [unreadCount]);

    // Close on outside click
    useEffect(() => {
        const handler = (e: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
                setOpen(false);
            }
        };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, []);

    const markRead = async (id: string) => {
        await api.put(`/admin/notifications/${id}/read`);
        setNotifications(prev => prev.map(n => n._id === id ? { ...n, isRead: true } : n));
        setUnreadCount(prev => Math.max(0, prev - 1));
    };

    const markAllRead = async () => {
        await api.put('/admin/notifications/read-all');
        setNotifications(prev => prev.map(n => ({ ...n, isRead: true })));
        setUnreadCount(0);
    };

    return (
        <div className="relative" ref={dropdownRef}>
            {/* Bell Button */}
            <button
                onClick={() => setOpen(!open)}
                className="relative p-2 rounded-xl bg-gray-800 hover:bg-gray-700 border border-gray-700 transition-all duration-200 group"
            >
                <Bell className="h-5 w-5 text-gray-400 group-hover:text-white transition-colors" />
                {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white ring-2 ring-gray-950 animate-pulse">
                        {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                )}
            </button>

            {/* Dropdown */}
            {open && (
                <div className="absolute right-0 top-12 w-96 bg-gray-900 border border-gray-700 rounded-2xl shadow-2xl z-50 overflow-hidden">
                    {/* Header */}
                    <div className="flex items-center justify-between px-5 py-4 border-b border-gray-800">
                        <div className="flex items-center gap-2">
                            <Bell className="h-4 w-4 text-blue-400" />
                            <h3 className="font-semibold text-white text-sm">Notifications</h3>
                            {unreadCount > 0 && (
                                <span className="px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-400 text-xs font-medium">
                                    {unreadCount} new
                                </span>
                            )}
                        </div>
                        <div className="flex items-center gap-2">
                            {unreadCount > 0 && (
                                <button onClick={markAllRead} className="flex items-center gap-1 text-xs text-gray-400 hover:text-white transition-colors">
                                    <CheckCheck className="h-3.5 w-3.5" />
                                    Mark all read
                                </button>
                            )}
                            <button onClick={() => setOpen(false)} className="text-gray-500 hover:text-white transition-colors">
                                <X className="h-4 w-4" />
                            </button>
                        </div>
                    </div>

                    {/* Notifications List */}
                    <div className="max-h-80 overflow-y-auto">
                        {isLoading ? (
                            <div className="flex justify-center items-center py-8">
                                <div className="animate-spin rounded-full h-6 w-6 border-t-2 border-blue-500" />
                            </div>
                        ) : notifications.length === 0 ? (
                            <div className="flex flex-col items-center justify-center py-10 text-gray-500">
                                <Bell className="h-10 w-10 mb-2 opacity-30" />
                                <p className="text-sm">No notifications yet</p>
                            </div>
                        ) : (
                            <div className="divide-y divide-gray-800">
                                {notifications.map((notif) => (
                                    <div
                                        key={notif._id}
                                        onClick={() => !notif.isRead && markRead(notif._id)}
                                        className={`px-5 py-4 flex gap-3 cursor-pointer transition-colors hover:bg-gray-800/50 ${!notif.isRead ? 'bg-blue-500/5' : ''}`}
                                    >
                                        <span className="text-xl flex-shrink-0 mt-0.5">{TYPE_ICONS[notif.type] || '🔔'}</span>
                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-start justify-between gap-2">
                                                <p className={`text-sm font-medium leading-tight ${notif.isRead ? 'text-gray-300' : 'text-white'}`}>
                                                    {notif.title}
                                                </p>
                                                {!notif.isRead && (
                                                    <span className="flex-shrink-0 w-2 h-2 rounded-full bg-blue-500 mt-1.5" />
                                                )}
                                            </div>
                                            <p className="text-xs text-gray-500 mt-1 line-clamp-2">{notif.body}</p>
                                            <p className="text-xs text-gray-600 mt-1">{timeAgo(notif.createdAt)}</p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
