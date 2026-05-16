import React, { useEffect, useState, useCallback } from 'react';
import {
    View, Text, FlatList, StyleSheet, ActivityIndicator,
    RefreshControl, ScrollView, TouchableOpacity, Animated,
} from 'react-native';
import { Stack } from 'expo-router';
import api from '../../../src/services/api';

interface LogItem {
    id: string;
    userEmail: string;
    action: string;
    entityType: string;
    entityName: string;
    ipAddress: string;
    timestamp: string;
}

const ACTION_COLORS: Record<string, string> = {
    create: '#10B981', update: '#3B82F6', delete: '#EF4444',
    login: '#059669', logout: '#D97706', failed_login: '#DC2626',
};

const ACTION_LABELS: Record<string, string> = {
    create: 'Create', update: 'Update', delete: 'Delete',
    login: 'Login', logout: 'Logout', failed_login: 'Failed Login',
};

const ENTITY_LABELS: Record<string, string> = {
    auth: 'Authentication', incident: 'Incident', solution: 'Solution',
    system: 'System', user: 'User',
};

const DAYS_OPTIONS = [
    { label: 'Last 7 days', value: '7' },
    { label: 'Last 14 days', value: '14' },
    { label: 'Last 30 days', value: '30' },
];

const ENTITY_OPTIONS = [
    { label: 'All', value: '' },
    { label: 'Auth', value: 'auth' },
    { label: 'Incidents', value: 'incident' },
    { label: 'Solutions', value: 'solution' },
    { label: 'Systems', value: 'system' },
    { label: 'Users', value: 'user' },
];

const ACTION_OPTIONS = [
    { label: 'All', value: '' },
    { label: 'Create', value: 'create' },
    { label: 'Update', value: 'update' },
    { label: 'Delete', value: 'delete' },
    { label: 'Login', value: 'login' },
    { label: 'Logout', value: 'logout' },
    { label: 'Failed', value: 'failed_login' },
];

export default function LogsScreen(): React.ReactElement {
    const [logs, setLogs] = useState<LogItem[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [filtersExpanded, setFiltersExpanded] = useState(true);
    const [filterHeight] = useState(new Animated.Value(1));

    // Filters
    const [days, setDays] = useState('7');
    const [entityType, setEntityType] = useState('');
    const [action, setAction] = useState('');

    const activeFilterCount = (days !== '7' ? 1 : 0) + (entityType ? 1 : 0) + (action ? 1 : 0);

    const load = useCallback(async (isRefreshing = false) => {
        if (!isRefreshing) setIsLoading(true);
        try {
            const params = new URLSearchParams({
                limit: '100',
                days,
                ...(entityType && { entityType }),
                ...(action && { action }),
            });
            const res = await api.get(`/admin/logs?${params.toString()}`);
            if (res.data?.success && res.data.data?.items) {
                setLogs(res.data.data.items);
            }
        } catch (e) {
            console.error('Failed to load logs:', e);
        } finally {
            setIsLoading(false);
            setRefreshing(false);
        }
    }, [days, entityType, action]);

    useEffect(() => { load(); }, [days, entityType, action]);

    const onRefresh = () => { setRefreshing(true); load(true); };

    const resetFilters = () => { setDays('7'); setEntityType(''); setAction(''); };

    const toggleFilters = () => {
        const toValue = filtersExpanded ? 0 : 1;
        Animated.timing(filterHeight, {
            toValue,
            duration: 250,
            useNativeDriver: false,
        }).start();
        setFiltersExpanded(!filtersExpanded);
    };

    const formatDate = (d: string) => {
        const date = new Date(d);
        return date.toLocaleDateString('en-US', {
            month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
        });
    };

    const renderChipRow = (
        options: { label: string; value: string }[],
        selected: string,
        onSelect: (v: string) => void,
        label: string,
    ) => (
        <View style={s.filterRow}>
            <Text style={s.filterLabel}>{label}</Text>
            <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={s.chipContainer}
            >
                {options.map((opt) => {
                    const isActive = selected === opt.value;
                    return (
                        <TouchableOpacity
                            key={opt.value}
                            activeOpacity={0.7}
                            style={[s.chip, isActive && s.chipSelected]}
                            onPress={() => onSelect(opt.value)}
                        >
                            <Text style={[s.chipLabel, isActive && s.chipLabelSelected]}>
                                {opt.label}
                            </Text>
                        </TouchableOpacity>
                    );
                })}
            </ScrollView>
        </View>
    );

    const renderItem = ({ item }: { item: LogItem }) => (
        <View style={s.card}>
            <View style={s.cardTop}>
                <View style={[s.badge, { backgroundColor: (ACTION_COLORS[item.action] || '#6B7280') + '22' }]}>
                    <View style={[s.badgeDot, { backgroundColor: ACTION_COLORS[item.action] || '#6B7280' }]} />
                    <Text style={[s.badgeLabel, { color: ACTION_COLORS[item.action] || '#6B7280' }]}>
                        {ACTION_LABELS[item.action] || item.action}
                    </Text>
                </View>
                <Text style={s.cardDate}>{formatDate(item.timestamp)}</Text>
            </View>
            <Text style={s.cardEmail}>{item.userEmail}</Text>
            <View style={s.cardMeta}>
                <Text style={s.cardEntityType}>
                    {ENTITY_LABELS[item.entityType] || item.entityType}
                </Text>
                <Text style={s.cardSep}>•</Text>
                <Text style={s.cardEntityName} numberOfLines={1}>
                    {item.entityName}
                </Text>
            </View>
            <Text style={s.cardIp}>{item.ipAddress}</Text>
        </View>
    );

    return (
        <>
            <Stack.Screen options={{ title: 'Activity Logs' }} />
            <View style={s.container}>
                {/* ── Filter Panel ── */}
                <View style={s.filterPanel}>
                    <TouchableOpacity
                        style={s.filterToggle}
                        onPress={toggleFilters}
                        activeOpacity={0.7}
                    >
                        <View style={s.filterToggleLeft}>
                            <Text style={s.filterIcon}>⚙</Text>
                            <Text style={s.filterToggleText}>Filters</Text>
                            {activeFilterCount > 0 && (
                                <View style={s.countBadge}>
                                    <Text style={s.countBadgeText}>{activeFilterCount}</Text>
                                </View>
                            )}
                        </View>
                        <View style={s.filterToggleRight}>
                            {activeFilterCount > 0 && (
                                <TouchableOpacity
                                    onPress={resetFilters}
                                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                                    style={s.resetBtn}
                                >
                                    <Text style={s.resetBtnText}>Clear All</Text>
                                </TouchableOpacity>
                            )}
                            <Text style={s.chevron}>{filtersExpanded ? '▲' : '▼'}</Text>
                        </View>
                    </TouchableOpacity>

                    <Animated.View
                        style={[
                            s.filterBody,
                            {
                                maxHeight: filterHeight.interpolate({
                                    inputRange: [0, 1],
                                    outputRange: [0, 220],
                                }),
                                opacity: filterHeight,
                            },
                        ]}
                    >
                        {renderChipRow(DAYS_OPTIONS, days, setDays, '📅 Period')}
                        {renderChipRow(ENTITY_OPTIONS, entityType, setEntityType, '📂 Entity')}
                        {renderChipRow(ACTION_OPTIONS, action, setAction, '⚡ Action')}
                    </Animated.View>
                </View>

                {/* ── Results Count ── */}
                {!isLoading && (
                    <View style={s.resultBar}>
                        <Text style={s.resultText}>
                            {logs.length} {logs.length === 1 ? 'result' : 'results'}
                        </Text>
                    </View>
                )}

                {/* ── Log List ── */}
                {isLoading && !refreshing ? (
                    <View style={s.centerBox}>
                        <ActivityIndicator size="large" color="#2563EB" />
                        <Text style={s.loadingText}>Loading logs…</Text>
                    </View>
                ) : (
                    <FlatList
                        data={logs}
                        keyExtractor={(i) => i.id}
                        renderItem={renderItem}
                        contentContainerStyle={s.list}
                        refreshControl={
                            <RefreshControl
                                refreshing={refreshing}
                                onRefresh={onRefresh}
                                tintColor="#2563EB"
                            />
                        }
                        ListEmptyComponent={
                            <View style={s.emptyBox}>
                                <Text style={s.emptyIcon}>🔍</Text>
                                <Text style={s.emptyTitle}>No logs found</Text>
                                <Text style={s.emptySub}>Try adjusting your filters</Text>
                            </View>
                        }
                    />
                )}
            </View>
        </>
    );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#000000' },

    /* Filter Panel */
    filterPanel: {
        marginHorizontal: 16,
        marginTop: 12,
        backgroundColor: '#111111',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#1F1F1F',
        overflow: 'hidden',
    },
    filterToggle: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 14,
    },
    filterToggleLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    filterIcon: { fontSize: 16 },
    filterToggleText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
    countBadge: {
        backgroundColor: '#2563EB',
        width: 20,
        height: 20,
        borderRadius: 10,
        justifyContent: 'center',
        alignItems: 'center',
    },
    countBadgeText: { color: '#FFF', fontSize: 11, fontWeight: '700' },
    filterToggleRight: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    resetBtn: {
        backgroundColor: '#1E3A5F',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 8,
    },
    resetBtnText: { color: '#60A5FA', fontSize: 12, fontWeight: '600' },
    chevron: { color: '#4B5563', fontSize: 10 },

    filterBody: { overflow: 'hidden', paddingHorizontal: 16 },

    /* Filter Rows */
    filterRow: { marginBottom: 12 },
    filterLabel: {
        color: '#6B7280',
        fontSize: 12,
        fontWeight: '600',
        marginBottom: 8,
        letterSpacing: 0.3,
    },
    chipContainer: { gap: 8 },
    chip: {
        paddingHorizontal: 14,
        paddingVertical: 7,
        borderRadius: 10,
        backgroundColor: '#1A1A1A',
        borderWidth: 1,
        borderColor: '#2A2A2A',
    },
    chipSelected: {
        backgroundColor: '#1E3A5F',
        borderColor: '#2563EB',
    },
    chipLabel: { color: '#6B7280', fontSize: 13, fontWeight: '500' },
    chipLabelSelected: { color: '#60A5FA', fontWeight: '600' },

    /* Result Bar */
    resultBar: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 4 },
    resultText: { color: '#4B5563', fontSize: 12, fontWeight: '500' },

    /* List */
    list: { padding: 16, paddingBottom: 40 },

    /* Cards */
    card: {
        backgroundColor: '#111111',
        borderRadius: 14,
        padding: 16,
        marginBottom: 10,
        borderWidth: 1,
        borderColor: '#1F1F1F',
    },
    cardTop: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 10,
    },
    badge: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 8,
        gap: 6,
    },
    badgeDot: { width: 7, height: 7, borderRadius: 4 },
    badgeLabel: { fontSize: 12, fontWeight: '700' },
    cardDate: { color: '#6B7280', fontSize: 12 },
    cardEmail: { color: '#FFFFFF', fontSize: 15, fontWeight: '600', marginBottom: 6 },
    cardMeta: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 },
    cardEntityType: { color: '#9CA3AF', fontSize: 13, fontWeight: '600' },
    cardSep: { color: '#374151', fontSize: 10 },
    cardEntityName: { color: '#6B7280', fontSize: 13, flex: 1 },
    cardIp: { color: '#374151', fontSize: 11, fontFamily: 'monospace' },

    /* States */
    centerBox: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12 },
    loadingText: { color: '#6B7280', fontSize: 14 },
    emptyBox: { alignItems: 'center', marginTop: 60, gap: 8 },
    emptyIcon: { fontSize: 40 },
    emptyTitle: { color: '#9CA3AF', fontSize: 17, fontWeight: '600' },
    emptySub: { color: '#4B5563', fontSize: 13 },
});
