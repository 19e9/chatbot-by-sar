'use client';

import { useEffect, useState } from 'react';
import { RefreshCw, Users, FolderTree, AlertCircle, UserCheck, Search, Ticket, TrendingUp, Activity } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import api from '@/lib/api';
import type { ApiResponse } from '@/types';

interface DashboardStats {
    role: string;
    // system_owner / manager / section_head
    totalUsers?: number;
    totalIncidents?: number;
    totalSystems?: number;
    mostSearchedLast24h?: string | null;
    // manager / section_head / audit / l1_team_leader
    totalTeamleaders?: number;
    // audit / l1_team_leader
    incidentsLast24h?: number;
    // teamleader
    totalCreatedUsers?: number;
    totalTickets?: number;
}

const ROLE_LABELS: Record<string, string> = {
    system_owner: 'System Owner', teamleader: 'Team Leader', teammember: 'Team Member',
    technical: 'Technical', manager: 'Manager', section_head: 'Section Head',
    audit: 'Audit', l1_team_leader: 'L1 Team Leader',
};

interface StatCardProps {
    icon: React.ElementType;
    label: string;
    value: string | number;
    gradient: string;
    iconBg: string;
    delay?: number;
}

function StatCard({ icon: Icon, label, value, gradient, iconBg, delay = 0 }: StatCardProps) {
    return (
        <div className={`relative rounded-2xl p-6 overflow-hidden border border-white/5 shadow-xl ${gradient} group hover:scale-[1.02] transition-all duration-300`}
            style={{ animationDelay: `${delay}ms` }}>
            <div className="absolute inset-0 opacity-10 bg-[radial-gradient(circle_at_top_right,white,transparent)]" />
            <div className="relative z-10 flex items-start justify-between">
                <div>
                    <p className="text-sm font-medium text-white/70 mb-1 uppercase tracking-wider">{label}</p>
                    <p className="text-4xl font-bold text-white mt-2">{value}</p>
                </div>
                <div className={`p-3 rounded-xl ${iconBg} shadow-lg`}>
                    <Icon className="h-6 w-6 text-white" />
                </div>
            </div>
        </div>
    );
}

function SearchHighlight({ term }: { term: string | null | undefined }) {
    if (!term) {
        return (
            <div className="rounded-2xl border border-white/5 bg-gray-900/80 p-6 flex items-center gap-4">
                <div className="p-3 rounded-xl bg-purple-600/30"><Search className="h-6 w-6 text-purple-400" /></div>
                <div>
                    <p className="text-xs text-gray-500 uppercase tracking-wider">Most Searched (24h)</p>
                    <p className="text-gray-500 text-sm mt-1 italic">No searches yet</p>
                </div>
            </div>
        );
    }
    return (
        <div className="rounded-2xl border border-purple-500/20 bg-gradient-to-r from-purple-900/40 to-indigo-900/40 p-6 flex items-center gap-4">
            <div className="p-3 rounded-xl bg-purple-600/40"><Search className="h-6 w-6 text-purple-300" /></div>
            <div>
                <p className="text-xs text-purple-400/70 uppercase tracking-wider">Most Searched (24h)</p>
                <p className="text-white font-semibold text-lg mt-1">"{term}"</p>
            </div>
            <div className="ml-auto">
                <span className="px-3 py-1 rounded-full bg-purple-500/20 text-purple-300 text-xs font-medium">🔥 Trending</span>
            </div>
        </div>
    );
}

export default function DashboardPage() {
    const { user } = useAuthStore();
    const [stats, setStats] = useState<DashboardStats | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    const loadData = async () => {
        setIsLoading(true);
        try {
            const res = await api.get<ApiResponse<DashboardStats>>('/admin/analytics/stats');
            if (res.data.success && res.data.data) setStats(res.data.data);
        } catch (error) {
            console.error('Failed to load dashboard data:', error);
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => { loadData(); }, []);

    const renderCards = () => {
        if (!stats) return null;
        const role = user?.role;

        if (role === 'system_owner') return (
            <>
                <StatCard icon={Users} label="Total Users" value={stats.totalUsers ?? 0} gradient="bg-gradient-to-br from-blue-700 to-blue-900" iconBg="bg-blue-500/30" delay={0} />
                <StatCard icon={AlertCircle} label="Total Incidents" value={stats.totalIncidents ?? 0} gradient="bg-gradient-to-br from-rose-700 to-rose-900" iconBg="bg-rose-500/30" delay={50} />
                <StatCard icon={FolderTree} label="Total Systems" value={stats.totalSystems ?? 0} gradient="bg-gradient-to-br from-emerald-700 to-emerald-900" iconBg="bg-emerald-500/30" delay={100} />
            </>
        );

        if (role === 'manager' || role === 'section_head') return (
            <>
                <StatCard icon={Users} label="Total Users" value={stats.totalUsers ?? 0} gradient="bg-gradient-to-br from-blue-700 to-blue-900" iconBg="bg-blue-500/30" delay={0} />
                <StatCard icon={UserCheck} label="Total Team Leaders" value={stats.totalTeamleaders ?? 0} gradient="bg-gradient-to-br from-violet-700 to-violet-900" iconBg="bg-violet-500/30" delay={50} />
                <StatCard icon={AlertCircle} label="Total Incidents" value={stats.totalIncidents ?? 0} gradient="bg-gradient-to-br from-rose-700 to-rose-900" iconBg="bg-rose-500/30" delay={100} />
                <StatCard icon={FolderTree} label="Total Systems" value={stats.totalSystems ?? 0} gradient="bg-gradient-to-br from-emerald-700 to-emerald-900" iconBg="bg-emerald-500/30" delay={150} />
            </>
        );

        if (role === 'audit' || role === 'l1_team_leader') return (
            <>
                <StatCard icon={Users} label="Total Users" value={stats.totalUsers ?? 0} gradient="bg-gradient-to-br from-blue-700 to-blue-900" iconBg="bg-blue-500/30" delay={0} />
                <StatCard icon={UserCheck} label="Total Team Leaders" value={stats.totalTeamleaders ?? 0} gradient="bg-gradient-to-br from-violet-700 to-violet-900" iconBg="bg-violet-500/30" delay={50} />
                <StatCard icon={TrendingUp} label="Incidents (Last 24h)" value={stats.incidentsLast24h ?? 0} gradient="bg-gradient-to-br from-orange-700 to-orange-900" iconBg="bg-orange-500/30" delay={100} />
                <StatCard icon={AlertCircle} label="Total Incidents" value={stats.totalIncidents ?? 0} gradient="bg-gradient-to-br from-rose-700 to-rose-900" iconBg="bg-rose-500/30" delay={150} />
                <StatCard icon={FolderTree} label="Total Systems" value={stats.totalSystems ?? 0} gradient="bg-gradient-to-br from-emerald-700 to-emerald-900" iconBg="bg-emerald-500/30" delay={200} />
            </>
        );

        if (role === 'technical') return (
            <>
                <StatCard icon={AlertCircle} label="Incidents (My System)" value={stats.totalIncidents ?? 0} gradient="bg-gradient-to-br from-rose-700 to-rose-900" iconBg="bg-rose-500/30" delay={0} />
                <StatCard icon={Users} label="Users (My System)" value={stats.totalUsers ?? 0} gradient="bg-gradient-to-br from-blue-700 to-blue-900" iconBg="bg-blue-500/30" delay={50} />
            </>
        );

        if (role === 'teamleader') return (
            <>
                <StatCard icon={Users} label="My Team Members" value={stats.totalCreatedUsers ?? 0} gradient="bg-gradient-to-br from-blue-700 to-blue-900" iconBg="bg-blue-500/30" delay={0} />
                <StatCard icon={Ticket} label="Open Tickets" value={stats.totalTickets ?? 0} gradient="bg-gradient-to-br from-amber-700 to-amber-900" iconBg="bg-amber-500/30" delay={50} />
            </>
        );

        return (
            <StatCard icon={AlertCircle} label="Total Incidents" value={stats.totalIncidents ?? 0} gradient="bg-gradient-to-br from-rose-700 to-rose-900" iconBg="bg-rose-500/30" />
        );
    };

    const showSearch = user?.role && ['system_owner', 'manager', 'section_head', 'technical'].includes(user.role);

    return (
        <div className="space-y-8 pb-8">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div>
                    <p className="text-xs font-semibold text-gray-500 uppercase tracking-widest mb-1">
                        {user?.role ? ROLE_LABELS[user.role] : 'Dashboard'}
                    </p>
                    <h1 className="text-3xl font-bold text-white">
                        Welcome back, <span className="text-blue-400">{user?.firstName}</span>
                    </h1>
                    <p className="text-gray-400 text-sm mt-1">Here's what's happening in your system today.</p>
                </div>
                <button
                    onClick={loadData}
                    disabled={isLoading}
                    className="flex items-center gap-2 px-4 py-2 bg-gray-800 hover:bg-gray-700 border border-gray-700 rounded-xl text-gray-300 transition-all duration-200 disabled:opacity-50"
                >
                    <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
                    Refresh
                </button>
            </div>

            {isLoading ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                    {[...Array(4)].map((_, i) => (
                        <div key={i} className="h-32 rounded-2xl bg-gray-800/60 animate-pulse border border-white/5" />
                    ))}
                </div>
            ) : (
                <>
                    {/* Stats Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                        {renderCards()}
                    </div>

                    {/* Most Searched - Only for relevant roles */}
                    {showSearch && (
                        <SearchHighlight term={stats?.mostSearchedLast24h} />
                    )}

                    {/* System Owner: Role Distribution */}
                    {user?.role === 'system_owner' && (
                        <div className="bg-gray-900/80 rounded-2xl border border-white/5 p-6">
                            <div className="flex items-center gap-3 mb-6">
                                <Activity className="h-5 w-5 text-blue-400" />
                                <h2 className="text-lg font-semibold text-white">System Overview</h2>
                            </div>
                            <p className="text-gray-400 text-sm">Manage your organization's systems, users, and incidents from the sidebar navigation.</p>
                        </div>
                    )}
                </>
            )}
        </div>
    );
}
