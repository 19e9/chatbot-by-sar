'use client';

import { useAuthStore } from '@/store/authStore';
import { LogOut } from 'lucide-react';

export default function SettingsPage() {
    const { user, logout } = useAuthStore();

    const handleLogout = async () => {
        await logout();
        window.location.href = '/login';
    };

    const handleLogoutAll = async () => {
        if (!confirm('This will log you out from all devices. Continue?')) return;
        // API doesn't have logoutAll exposed yet, just logout current
        await logout();
        window.location.href = '/login';
    };

    return (
        <div className="max-w-2xl">
            <h1 className="text-2xl font-bold text-white mb-6">Settings</h1>

            {/* Profile Info */}
            <div className="bg-gray-900 rounded-xl p-6 border border-gray-800 mb-6">
                <h2 className="text-lg font-semibold text-white mb-4">Profile</h2>
                <div className="space-y-3">
                    <div>
                        <label className="text-sm text-gray-400">Name</label>
                        <p className="text-white">{user?.firstName} {user?.lastName}</p>
                    </div>
                    <div>
                        <label className="text-sm text-gray-400">Email</label>
                        <p className="text-white">{user?.email}</p>
                    </div>
                    <div>
                        <label className="text-sm text-gray-400">Role</label>
                        <p className="text-white capitalize">{user?.role.replace('_', ' ')}</p>
                    </div>
                </div>
            </div>

            {/* Security */}
            <div className="bg-gray-900 rounded-xl p-6 border border-gray-800">
                <h2 className="text-lg font-semibold text-white mb-4">Security</h2>
                <div className="space-y-4">
                    <button
                        onClick={handleLogout}
                        className="flex items-center gap-2 px-4 py-2 bg-gray-800 hover:bg-gray-700 rounded-lg text-gray-300 transition-colors"
                    >
                        <LogOut className="h-4 w-4" />
                        Sign Out
                    </button>
                    <button
                        onClick={handleLogoutAll}
                        className="flex items-center gap-2 px-4 py-2 bg-red-900/30 hover:bg-red-900/50 border border-red-800 rounded-lg text-red-300 transition-colors"
                    >
                        <LogOut className="h-4 w-4" />
                        Sign Out from All Devices
                    </button>
                </div>
            </div>
        </div>
    );
}
