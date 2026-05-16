import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Modal, FlatList, ActivityIndicator } from 'react-native';
import { Mail, X, CheckCheck } from 'lucide-react-native';
import api from '../services/api';

interface NotificationItem {
    _id: string;
    type: string;
    title: string;
    body: string;
    isRead: boolean;
    createdAt: string;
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
    if (mins < 1) return 'now';
    if (mins < 60) return `${mins}m`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h`;
    return `${Math.floor(hrs / 24)}d`;
}

export function NotificationBell() {
    const [unreadCount, setUnreadCount] = useState(0);
    const [open, setOpen] = useState(false);
    const [notifications, setNotifications] = useState<NotificationItem[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [expandedId, setExpandedId] = useState<string | null>(null);

    const fetchUnread = async () => {
        try {
            const res = await api.get('/admin/notifications/unread-count');
            if (res.data.success) {
                setUnreadCount(res.data.data.count);
            }
        } catch { /* ignore */ }
    };

    const fetchNotifications = async () => {
        setIsLoading(true);
        try {
            const res = await api.get('/admin/notifications?limit=20');
            if (res.data.success) {
                setNotifications(res.data.data.notifications);
            }
        } catch { /* ignore */ } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        fetchUnread();
        const interval = setInterval(fetchUnread, 30000);
        return () => clearInterval(interval);
    }, []);

    useEffect(() => {
        if (open) {
            fetchNotifications();
        }
    }, [open]);

    const markReadAndToggle = async (id: string, isRead: boolean) => {
        // Toggle expand/collapse
        setExpandedId(prev => prev === id ? null : id);

        // Only mark as read on the backend if it's currently unread
        if (!isRead) {
            try {
                await api.put(`/admin/notifications/${id}/read`);
                setNotifications(prev => prev.map(n => n._id === id ? { ...n, isRead: true } : n));
                setUnreadCount(prev => Math.max(0, prev - 1));
            } catch { }
        }
    };

    const markAllRead = async () => {
        try {
            await api.put('/admin/notifications/read-all');
            setNotifications(prev => prev.map(n => ({ ...n, isRead: true })));
            setUnreadCount(0);
        } catch { }
    };

    return (
        <View style={styles.container}>
            <TouchableOpacity onPress={() => setOpen(true)} style={styles.bellButton}>
                <Mail color="#9CA3AF" size={24} />
                {unreadCount > 0 && (
                    <View style={styles.badge}>
                        <Text style={styles.badgeText}>{unreadCount > 9 ? '9+' : unreadCount}</Text>
                    </View>
                )}
            </TouchableOpacity>

            <Modal visible={open} animationType="slide" transparent={true} onRequestClose={() => setOpen(false)}>
                <View style={styles.modalBg}>
                    <View style={styles.modalContent}>
                        <View style={styles.modalHeader}>
                            <View style={styles.flexRow}>
                                <Text style={styles.modalTitle}>Notifications</Text>
                                {unreadCount > 0 && (
                                    <View style={styles.unreadBadge}>
                                        <Text style={styles.unreadBadgeText}>{unreadCount} new</Text>
                                    </View>
                                )}
                            </View>
                            <View style={styles.flexRow}>
                                {unreadCount > 0 && (
                                    <TouchableOpacity onPress={markAllRead} style={styles.markAllButton}>
                                        <CheckCheck color="#60A5FA" size={16} />
                                    </TouchableOpacity>
                                )}
                                <TouchableOpacity onPress={() => setOpen(false)} style={styles.closeButton}>
                                    <X color="#9CA3AF" size={24} />
                                </TouchableOpacity>
                            </View>
                        </View>

                        {isLoading ? (
                            <View style={styles.centerBox}>
                                <ActivityIndicator color="#3B82F6" />
                            </View>
                        ) : notifications.length === 0 ? (
                            <View style={styles.centerBox}>
                                <Mail color="#4B5563" size={48} />
                                <Text style={styles.emptyText}>No notifications yet</Text>
                            </View>
                        ) : (
                            <FlatList
                                data={notifications}
                                keyExtractor={item => item._id}
                                renderItem={({ item }) => (
                                    <TouchableOpacity
                                        style={[styles.itemRef, !item.isRead && styles.itemUnread]}
                                        onPress={() => markReadAndToggle(item._id, item.isRead)}
                                    >
                                        <Text style={styles.icon}>{TYPE_ICONS[item.type] || '🔔'}</Text>
                                        <View style={styles.textContainer}>
                                            <View style={styles.itemHeader}>
                                                <Text style={[styles.itemTitle, !item.isRead && styles.textWhite]}>
                                                    {item.title}
                                                </Text>
                                                <Text style={styles.timeAgo}>{timeAgo(item.createdAt)}</Text>
                                            </View>
                                            <Text
                                                style={styles.itemBody}
                                                numberOfLines={expandedId === item._id ? undefined : 2}
                                            >
                                                {item.body}
                                            </Text>
                                        </View>
                                    </TouchableOpacity>
                                )}
                            />
                        )}
                    </View>
                </View>
            </Modal>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { marginRight: 16, backgroundColor: 'transparent' },
    bellButton: { position: 'relative', padding: 4 },
    badge: {
        position: 'absolute', top: 0, right: 0,
        backgroundColor: '#EF4444', borderRadius: 999,
        paddingHorizontal: 4, height: 18, minWidth: 18,
        justifyContent: 'center', alignItems: 'center',
        borderWidth: 2, borderColor: '#000000',
    },
    badgeText: { color: 'white', fontSize: 10, fontWeight: 'bold' },
    modalBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
    modalContent: {
        backgroundColor: '#000000', height: '80%',
        borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 16,
    },
    modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
    flexRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    modalTitle: { fontSize: 20, fontWeight: 'bold', color: 'white' },
    unreadBadge: { backgroundColor: 'rgba(59, 130, 246, 0.2)', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12 },
    unreadBadgeText: { color: '#60A5FA', fontSize: 12, fontWeight: 'bold' },
    markAllButton: { padding: 4 },
    closeButton: { padding: 4 },
    centerBox: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    emptyText: { color: '#9CA3AF', marginTop: 16, fontSize: 16 },
    itemRef: { flexDirection: 'row', padding: 16, borderBottomWidth: 1, borderBottomColor: '#374151', gap: 12 },
    itemUnread: { backgroundColor: 'rgba(59, 130, 246, 0.05)' },
    icon: { fontSize: 24 },
    textContainer: { flex: 1 },
    itemHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
    itemTitle: { fontSize: 15, fontWeight: '500', color: '#D1D5DB', flex: 1, marginRight: 8 },
    textWhite: { color: 'white' },
    timeAgo: { fontSize: 12, color: '#6B7280' },
    itemBody: { fontSize: 14, color: '#9CA3AF', marginTop: 4 },
});
