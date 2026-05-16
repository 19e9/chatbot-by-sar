'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuthStore } from '@/store/authStore';
import {
    LayoutDashboard,
    Users,
    FolderTree,
    FileQuestion,
    LogOut,
    Settings,
    Menu,
    X,
    FileText,
    MessageSquare,
    BellPlus,
} from 'lucide-react';
import { useState } from 'react';

const navigation = [
    { name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
    { name: 'Users', href: '/dashboard/users', icon: Users },
    { name: 'Systems', href: '/dashboard/systems', icon: FolderTree },
    { name: 'Incidents', href: '/dashboard/incidents', icon: FileQuestion },
    { name: 'Activity Logs', href: '/dashboard/logs', icon: FileText },
    { name: 'Support Tickets', href: '/dashboard/support', icon: MessageSquare },
    { name: 'Send Notification', href: '/dashboard/notifications', icon: BellPlus },
];

export function Sidebar() {
    const pathname = usePathname();
    const { user, logout } = useAuthStore();
    const [mobileOpen, setMobileOpen] = useState(false);

    const handleLogout = async () => {
        await logout();
        window.location.href = '/login';
    };

    const SidebarContent = () => (
        <>
            {/* Logo */}
            <div className="flex h-16 items-center gap-2 px-6 border-b border-gray-800">
                <span className="text-2xl">🔧</span>
                <span className="text-lg font-semibold text-white">TroubleAdmin</span>
            </div>

            {/* Navigation */}
            <nav className="flex-1 px-4 py-6 space-y-1">
                {navigation.filter(item => {
                    if (user?.role === 'system_owner') {
                        return true;
                    }

                    if (user?.role === 'teamleader') {
                        return ['Users', 'Support Tickets', 'Send Notification'].includes(item.name);
                    }

                    if (user?.role === 'manager' || user?.role === 'section_head') {
                        return ['Dashboard', 'Users', 'Incidents', 'Systems'].includes(item.name);
                    }

                    if (user?.role === 'audit') {
                        return ['Dashboard', 'Users', 'Incidents', 'Systems', 'Activity Logs'].includes(item.name);
                    }

                    if (user?.role === 'l1_team_leader') {
                        return ['Dashboard', 'Users', 'Incidents', 'Systems'].includes(item.name);
                    }

                    // Teammember and Technical: Dashboard, Incidents
                    return ['Dashboard', 'Incidents'].includes(item.name);
                }).map((item) => {
                    const isActive = pathname === item.href || pathname.startsWith(item.href + '/');
                    return (
                        <Link
                            key={item.name}
                            href={item.href}
                            onClick={() => setMobileOpen(false)}
                            className={`
                flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium
                transition-colors duration-150
                ${isActive
                                    ? 'bg-blue-600 text-white'
                                    : 'text-gray-400 hover:text-white hover:bg-gray-800'
                                }
              `}
                        >
                            <item.icon className="h-5 w-5" />
                            {item.name}
                        </Link>
                    );
                })}
            </nav>

            {/* User & Logout */}
            <div className="mt-auto border-t border-gray-800 p-4">
                {user && (
                    <div className="mb-3 px-3">
                        <p className="text-sm font-medium text-white">
                            {user.firstName} {user.lastName}
                        </p>
                        <p className="text-xs text-gray-400 capitalize">{user.role.replace('_', ' ')}</p>
                    </div>
                )}
                <Link
                    href="/dashboard/settings"
                    className="flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-gray-400 hover:text-white hover:bg-gray-800 transition-colors"
                >
                    <Settings className="h-5 w-5" />
                    Settings
                </Link>
                <button
                    onClick={handleLogout}
                    className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-gray-400 hover:text-red-400 hover:bg-gray-800 transition-colors"
                >
                    <LogOut className="h-5 w-5" />
                    Sign Out
                </button>
            </div>
        </>
    );

    return (
        <>
            {/* Mobile menu button */}
            <button
                onClick={() => setMobileOpen(!mobileOpen)}
                className="lg:hidden fixed top-4 left-4 z-50 p-2 bg-gray-900 rounded-lg text-white"
            >
                {mobileOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
            </button>

            {/* Mobile sidebar */}
            {mobileOpen && (
                <div className="lg:hidden fixed inset-0 z-40">
                    <div className="absolute inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
                    <div className="absolute left-0 top-0 bottom-0 w-64 bg-gray-900 flex flex-col">
                        <SidebarContent />
                    </div>
                </div>
            )}

            {/* Desktop sidebar */}
            <div className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-gray-900">
                <SidebarContent />
            </div>
        </>
    );
}
