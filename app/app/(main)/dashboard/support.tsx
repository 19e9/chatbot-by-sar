import React, { useEffect, useState } from 'react';
import { View, Text, FlatList, StyleSheet, ActivityIndicator, RefreshControl, TouchableOpacity, Alert } from 'react-native';
import { Stack } from 'expo-router';
import api from '../../../src/services/api';
import { useAuthStore } from '../../../src/store/authStore';

interface Ticket {
    _id: string;
    fullName: string;
    email: string;
    problemType: string;
    message: string;
    status: string;
    createdAt: string;
}

const STATUS_COLORS: Record<string, { bg: string; text: string }> = {
    open: { bg: '#064E3B', text: '#6EE7B7' },
    in_progress: { bg: '#1E3A5F', text: '#93C5FD' },
    resolved: { bg: '#1F2937', text: '#9CA3AF' },
    closed: { bg: '#1F1F1F', text: '#6B7280' },
};

const STATUS_OPTIONS = ['open', 'in_progress', 'resolved', 'closed'];

const PROBLEM_LABELS: Record<string, string> = {
    forgot_password: 'Forgot Password', update_password: 'Update Password',
    change_email: 'Change Email', system_error: 'System Error', other: 'Other',
};

export default function SupportScreen(): React.ReactElement {
    const { user } = useAuthStore();
    const [tickets, setTickets] = useState<Ticket[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    const canManage = user?.role === 'system_owner' || user?.role === 'teamleader';

    const load = async () => {
        try {
            const res = await api.get('/admin/support?limit=100');
            const data = res.data?.data;
            if (res.data?.success && data) {
                setTickets(data.tickets || data.items || []);
            }
        } catch (e) { console.error('Failed to load tickets:', e); }
        finally { setIsLoading(false); }
    };

    useEffect(() => { load(); }, []);
    const onRefresh = async () => { setRefreshing(true); await load(); setRefreshing(false); };

    const changeStatus = (ticket: Ticket) => {
        const options = STATUS_OPTIONS.filter(s => s !== ticket.status).map(s => ({
            text: s.replace('_', ' ').toUpperCase(),
            onPress: async () => {
                try {
                    await api.patch(`/admin/support/${ticket._id}`, { status: s });
                    Alert.alert('Success', 'Status updated.');
                    setIsLoading(true);
                    await load();
                } catch (e: any) {
                    Alert.alert('Error', e.response?.data?.message || 'Failed to update status.');
                }
            },
        }));
        Alert.alert('Change Status', `Current: ${ticket.status.replace('_', ' ').toUpperCase()}`, [
            ...options, { text: 'Cancel', style: 'cancel' },
        ]);
    };

    const handleDelete = (ticket: Ticket) => {
        Alert.alert('Delete Ticket', 'Are you sure?', [
            { text: 'Cancel', style: 'cancel' },
            {
                text: 'Delete', style: 'destructive', onPress: async () => {
                    try {
                        await api.delete(`/admin/support/${ticket._id}`);
                        Alert.alert('Success', 'Ticket deleted.');
                        setIsLoading(true);
                        await load();
                    } catch (e: any) {
                        Alert.alert('Error', e.response?.data?.message || 'Failed to delete.');
                    }
                },
            },
        ]);
    };

    const formatDate = (d: string) => new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

    const renderItem = ({ item }: { item: Ticket }) => {
        const sc = STATUS_COLORS[item.status] || STATUS_COLORS.open;
        return (
            <View style={s.card}>
                <View style={s.headerRow}>
                    <TouchableOpacity
                        style={[s.statusBadge, { backgroundColor: sc.bg }]}
                        onPress={canManage ? () => changeStatus(item) : undefined}
                        disabled={!canManage}
                    >
                        <Text style={[s.statusText, { color: sc.text }]}>{item.status.replace('_', ' ').toUpperCase()}</Text>
                    </TouchableOpacity>
                    <Text style={s.date}>{formatDate(item.createdAt)}</Text>
                </View>
                <Text style={s.name}>{item.fullName}</Text>
                <Text style={s.email}>{item.email}</Text>
                <View style={s.typeBadge}>
                    <Text style={s.typeText}>{PROBLEM_LABELS[item.problemType] || item.problemType}</Text>
                </View>
                <Text style={s.message} numberOfLines={3}>{item.message}</Text>
                {canManage && (
                    <View style={s.actions}>
                        <TouchableOpacity style={s.statusBtn} onPress={() => changeStatus(item)}>
                            <Text style={s.statusBtnText}>Change Status</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={s.deleteBtn} onPress={() => handleDelete(item)}>
                            <Text style={s.deleteBtnText}>Delete</Text>
                        </TouchableOpacity>
                    </View>
                )}
            </View>
        );
    };

    return (
        <><Stack.Screen options={{ title: 'Support Tickets' }} />
            <View style={s.container}>
                {isLoading ? <ActivityIndicator size="large" color="#3B82F6" style={{ marginTop: 40 }} /> : (
                    <FlatList data={tickets} keyExtractor={(i) => i._id} renderItem={renderItem} contentContainerStyle={s.list}
                        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#3B82F6" />}
                        ListEmptyComponent={<Text style={s.emptyText}>No support tickets found</Text>} />
                )}
            </View>
        </>
    );
}

const s = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#000000' },
    list: { padding: 16, paddingBottom: 32 },
    card: { backgroundColor: '#111111', borderRadius: 12, padding: 16, marginBottom: 10, borderWidth: 1, borderColor: '#1F1F1F' },
    headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
    statusBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 4 },
    statusText: { fontSize: 11, fontWeight: '700' },
    date: { color: '#6B7280', fontSize: 12 },
    name: { color: '#FFFFFF', fontSize: 16, fontWeight: '600', marginBottom: 2 },
    email: { color: '#6B7280', fontSize: 13, marginBottom: 8 },
    typeBadge: { alignSelf: 'flex-start', backgroundColor: '#1F2937', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 4, marginBottom: 8 },
    typeText: { color: '#93C5FD', fontSize: 12, fontWeight: '500' },
    message: { color: '#9CA3AF', fontSize: 14, lineHeight: 20 },
    actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#1F1F1F' },
    statusBtn: { backgroundColor: '#1E3A5F', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 },
    statusBtnText: { color: '#93C5FD', fontSize: 13, fontWeight: '600' },
    deleteBtn: { backgroundColor: '#3B1111', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 },
    deleteBtnText: { color: '#FCA5A5', fontSize: 13, fontWeight: '600' },
    emptyText: { color: '#6B7280', textAlign: 'center', marginTop: 40, fontSize: 16 },
});
