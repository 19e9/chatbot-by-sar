import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity, ActivityIndicator, RefreshControl } from 'react-native';
import { router } from 'expo-router';
import { useAuthStore } from '../../../src/store/authStore';
import api from '../../../src/services/api';
import type { UserRole } from '../../../src/types';

interface DashboardStats {
    role: string;
    totalIncidents?: number;
    totalUsers?: number;
    totalSystems?: number;
    mostSearchedLast24h?: string | null;
    totalTeamleaders?: number;
    incidentsLast24h?: number;
    totalCreatedUsers?: number;
    totalTickets?: number;
}

interface MenuItem {
    title: string;
    icon: string;
    route: string;
    roles: UserRole[];
    color: string;
}

const MENU_ITEMS: MenuItem[] = [
    { title: 'Users', icon: '👥', route: '/(main)/dashboard/users', roles: ['system_owner', 'teamleader', 'l1_team_leader', 'manager', 'section_head', 'audit'], color: '#3B82F6' },
    { title: 'Incidents', icon: '🔧', route: '/(main)/dashboard/incidents', roles: ['system_owner', 'technical', 'manager', 'section_head', 'audit', 'l1_team_leader'], color: '#EF4444' },
    { title: 'Systems', icon: '⚙️', route: '/(main)/dashboard/systems', roles: ['system_owner', 'manager', 'section_head', 'audit', 'l1_team_leader'], color: '#8B5CF6' },
    { title: 'Activity Logs', icon: '📝', route: '/(main)/dashboard/logs', roles: ['system_owner', 'audit'], color: '#F59E0B' },
    { title: 'Support Tickets', icon: '💬', route: '/(main)/dashboard/support', roles: ['system_owner', 'teamleader'], color: '#10B981' },
];

const STATS_ROLES: UserRole[] = ['system_owner', 'technical', 'manager', 'section_head', 'audit', 'l1_team_leader'];

export default function DashboardHome(): React.ReactElement {
    const { user } = useAuthStore();
    const [stats, setStats] = useState<DashboardStats | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    const showStats = user?.role && STATS_ROLES.includes(user.role);
    const visibleItems = MENU_ITEMS.filter(item => user?.role && item.roles.includes(user.role));

    const loadStats = async () => {
        if (!showStats) { setIsLoading(false); return; }
        try {
            const res = await api.get('/admin/analytics/stats');
            if (res.data?.success && res.data.data) setStats(res.data.data);
        } catch (e) {
            console.error('Failed to load stats:', e);
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => { loadStats(); }, []);

    const onRefresh = async () => {
        setRefreshing(true);
        await loadStats();
        setRefreshing(false);
    };

    const ROLE_LABELS: Record<string, string> = {
        system_owner: 'System Owner',
        teamleader: 'Team Leader',
        l1_team_leader: 'L1 Team Leader',
        technical: 'Technical',
        manager: 'Manager',
        section_head: 'Section Head',
        audit: 'Audit',
    };

    const renderStatCard = (num: number | string | undefined | null, label: string, color: string) => (
        <View style={[styles.statCard, { backgroundColor: color }]}>
            <Text style={styles.statNumber}>{num ?? '-'}</Text>
            <Text style={styles.statLabel}>{label}</Text>
        </View>
    );

    const renderStatsContent = () => {
        if (!stats) return null;
        const { role } = stats;

        if (role === 'system_owner') {
            return (
                <View style={styles.statsGrid}>
                    {renderStatCard(stats.totalIncidents, 'Total Incidents', '#1E3A5F')}
                    {renderStatCard(stats.totalUsers, 'Total Users', '#1A3A2A')}
                    {renderStatCard(stats.totalSystems, 'Total Systems', '#2D1B4E')}
                    {renderStatCard(stats.mostSearchedLast24h || 'None', 'Top Search (24h)', '#3A2A1A')}
                </View>
            );
        }

        if (role === 'manager' || role === 'section_head') {
            return (
                <View style={styles.statsGrid}>
                    {renderStatCard(stats.totalIncidents, 'Total Incidents', '#1E3A5F')}
                    {renderStatCard(stats.totalUsers, 'Total Users', '#1A3A2A')}
                    {renderStatCard(stats.totalTeamleaders, 'Total Teamleaders', '#1B313E')}
                    {renderStatCard(stats.totalSystems, 'Total Systems', '#2D1B4E')}
                    {renderStatCard(stats.mostSearchedLast24h || 'None', 'Top Search (24h)', '#3A2A1A')}
                </View>
            );
        }

        if (role === 'audit' || role === 'l1_team_leader') {
            return (
                <View style={styles.statsGrid}>
                    {renderStatCard(stats.totalIncidents, 'Total Incidents', '#1E3A5F')}
                    {renderStatCard(stats.incidentsLast24h, 'Incidents (24h)', '#3C1B2A')}
                    {renderStatCard(stats.totalUsers, 'Total Users', '#1A3A2A')}
                    {renderStatCard(stats.totalTeamleaders, 'Total Teamleaders', '#1B313E')}
                    {renderStatCard(stats.totalSystems, 'Total Systems', '#2D1B4E')}
                </View>
            );
        }

        if (role === 'technical') {
            return (
                <View style={styles.statsGrid}>
                    {renderStatCard(stats.totalIncidents, 'My Incidents', '#1E3A5F')}
                    {renderStatCard(stats.totalUsers, 'My Section Users', '#1A3A2A')}
                    {renderStatCard(stats.mostSearchedLast24h || 'None', 'Top Search (24h)', '#3A2A1A')}
                </View>
            );
        }

        if (role === 'teamleader') {
            return (
                <View style={styles.statsGrid}>
                    {renderStatCard(stats.totalCreatedUsers, 'Users Created', '#1A3A2A')}
                    {renderStatCard(stats.totalTickets, 'Total Tickets', '#1E3A5F')}
                </View>
            );
        }

        return null;
    };

    return (
        <ScrollView
            style={styles.container}
            contentContainerStyle={styles.content}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#3B82F6" colors={['#3B82F6']} />}
        >
            <View style={styles.header}>
                <Text style={styles.greeting}>Welcome, {user?.firstName}</Text>
                <View style={styles.roleBadge}>
                    <Text style={styles.roleText}>{ROLE_LABELS[user?.role || ''] || user?.role}</Text>
                </View>
            </View>

            {showStats && (
                <View style={styles.statsSection}>
                    {isLoading ? (
                        <ActivityIndicator size="small" color="#3B82F6" style={{ marginVertical: 20 }} />
                    ) : (
                        renderStatsContent()
                    )}
                </View>
            )}

            <Text style={styles.sectionTitle}>Management</Text>
            <View style={styles.menuGrid}>
                {visibleItems.map((item) => (
                    <TouchableOpacity
                        key={item.route}
                        style={styles.menuCard}
                        onPress={() => router.push(item.route as any)}
                        activeOpacity={0.7}
                    >
                        <View style={[styles.menuIconContainer, { backgroundColor: item.color + '20' }]}>
                            <Text style={styles.menuIcon}>{item.icon}</Text>
                        </View>
                        <Text style={styles.menuTitle}>{item.title}</Text>
                    </TouchableOpacity>
                ))}
            </View>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#000000' },
    content: { padding: 16, paddingBottom: 32 },
    header: { marginBottom: 24 },
    greeting: { fontSize: 24, fontWeight: '700', color: '#FFFFFF', marginBottom: 8 },
    roleBadge: { alignSelf: 'flex-start', backgroundColor: '#2563EB', paddingHorizontal: 12, paddingVertical: 4, borderRadius: 12 },
    roleText: { color: '#FFFFFF', fontSize: 12, fontWeight: '600' },
    statsSection: { marginBottom: 24 },
    statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    statCard: { width: '47%', flexGrow: 1, borderRadius: 16, padding: 18, minWidth: 150, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 6, elevation: 4 },
    statNumber: { fontSize: 26, fontWeight: '700', color: '#FFFFFF', marginBottom: 6 },
    statLabel: { fontSize: 13, color: '#CBD5E1', fontWeight: '500' },
    sectionTitle: { fontSize: 16, fontWeight: '600', color: '#64748B', marginBottom: 16, textTransform: 'uppercase', letterSpacing: 1.2 },
    menuGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    menuCard: { width: '47%', flexGrow: 1, backgroundColor: '#111111', borderRadius: 12, padding: 20, alignItems: 'center', borderWidth: 1, borderColor: '#1F1F1F', minWidth: 150 },
    menuIconContainer: { width: 56, height: 56, borderRadius: 28, justifyContent: 'center', alignItems: 'center', marginBottom: 12 },
    menuIcon: { fontSize: 28 },
    menuTitle: { fontSize: 15, fontWeight: '600', color: '#FFFFFF', textAlign: 'center' },
});
