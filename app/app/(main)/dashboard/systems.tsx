import React, { useEffect, useState } from 'react';
import {
    View, Text, FlatList, StyleSheet, ActivityIndicator, RefreshControl,
    TouchableOpacity, Modal, TextInput, Alert, KeyboardAvoidingView, Platform, ScrollView,
} from 'react-native';
import { Stack } from 'expo-router';
import api from '../../../src/services/api';
import { useAuthStore } from '../../../src/store/authStore';

interface SystemItem {
    _id?: string;
    id: string;
    name: string;
    description: string;
    isActive: boolean;
}

interface SystemForm { name: string; description: string; isActive: boolean; }
const EMPTY_FORM: SystemForm = { name: '', description: '', isActive: true };

// Only system_owner can write systems
const WRITE_ROLES = ['system_owner'];

export default function SystemsScreen(): React.ReactElement {
    const { user } = useAuthStore();
    const [systems, setSystems] = useState<SystemItem[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [showModal, setShowModal] = useState(false);
    const [editingItem, setEditingItem] = useState<SystemItem | null>(null);
    const [form, setForm] = useState<SystemForm>(EMPTY_FORM);
    const [saving, setSaving] = useState(false);

    const canWrite = WRITE_ROLES.includes(user?.role || '');

    const load = async () => {
        try {
            const res = await api.get('/admin/systems');
            if (res.data?.success && res.data.data) setSystems(res.data.data);
        } catch (e) { console.error('Failed to load systems:', e); }
        finally { setIsLoading(false); }
    };

    useEffect(() => { load(); }, []);
    const onRefresh = async () => { setRefreshing(true); await load(); setRefreshing(false); };

    const openAdd = () => { setEditingItem(null); setForm(EMPTY_FORM); setShowModal(true); };
    const openEdit = (item: SystemItem) => {
        setEditingItem(item);
        setForm({ name: item.name, description: item.description || '', isActive: item.isActive });
        setShowModal(true);
    };

    const handleSave = async () => {
        if (!form.name.trim()) { Alert.alert('Error', 'Name is required.'); return; }
        setSaving(true);
        try {
            const body = { name: form.name.trim(), description: form.description.trim(), isActive: form.isActive };
            if (editingItem) {
                await api.put(`/admin/systems/${editingItem.id || editingItem._id}`, body);
                Alert.alert('Success', 'System updated.');
            } else {
                await api.post('/admin/systems', body);
                Alert.alert('Success', 'System created.');
            }
            setShowModal(false);
            setIsLoading(true);
            await load();
        } catch (e: any) {
            Alert.alert('Error', e.response?.data?.message || 'Failed to save system.');
        } finally { setSaving(false); }
    };

    const handleDelete = (item: SystemItem) => {
        Alert.alert('Delete System', `Delete "${item.name}"?`, [
            { text: 'Cancel', style: 'cancel' },
            {
                text: 'Delete', style: 'destructive', onPress: async () => {
                    try {
                        await api.delete(`/admin/systems/${item.id || item._id}`);
                        Alert.alert('Success', 'System deleted.');
                        setIsLoading(true);
                        await load();
                    } catch (e: any) { Alert.alert('Error', e.response?.data?.message || 'Failed to delete.'); }
                },
            },
        ]);
    };

    const renderItem = ({ item }: { item: SystemItem }) => (
        <View style={s.card}>
            <View style={s.row}>
                <View style={s.iconContainer}>
                    <Text style={s.icon}>⚙️</Text>
                </View>
                <View style={s.info}>
                    <Text style={s.name}>{item.name}</Text>
                    {item.description ? <Text style={s.desc} numberOfLines={2}>{item.description}</Text> : null}
                </View>
                <View style={[s.statusDot, { backgroundColor: item.isActive ? '#10B981' : '#EF4444' }]} />
            </View>
            {canWrite && (
                <View style={s.actions}>
                    <TouchableOpacity style={s.editBtn} onPress={() => openEdit(item)}>
                        <Text style={s.editBtnText}>Edit</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={s.deleteBtn} onPress={() => handleDelete(item)}>
                        <Text style={s.deleteBtnText}>Delete</Text>
                    </TouchableOpacity>
                </View>
            )}
        </View>
    );

    return (
        <>
            <Stack.Screen options={{ title: 'Systems' }} />
            <View style={s.container}>
                {canWrite && (
                    <TouchableOpacity style={s.addBtn} onPress={openAdd}>
                        <Text style={s.addBtnText}>+ Add System</Text>
                    </TouchableOpacity>
                )}
                {isLoading ? <ActivityIndicator size="large" color="#3B82F6" style={{ marginTop: 40 }} /> : (
                    <FlatList data={systems} keyExtractor={(i) => i.id || i._id || ''} renderItem={renderItem}
                        contentContainerStyle={s.list}
                        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#3B82F6" />}
                        ListEmptyComponent={<Text style={s.emptyText}>No systems found</Text>} />
                )}
            </View>

            <Modal visible={showModal} animationType="slide" transparent onRequestClose={() => setShowModal(false)}>
                <KeyboardAvoidingView style={s.overlay} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
                    <View style={s.modalBox}>
                        <ScrollView showsVerticalScrollIndicator={false}>
                            <Text style={s.modalTitle}>{editingItem ? 'Edit System' : 'Add System'}</Text>

                            <Text style={s.label}>Name *</Text>
                            <TextInput style={s.input} value={form.name} onChangeText={v => setForm(f => ({ ...f, name: v }))} placeholder="System name" placeholderTextColor="#6B7280" />

                            <Text style={s.label}>Description</Text>
                            <TextInput style={[s.input, { height: 80 }]} value={form.description} onChangeText={v => setForm(f => ({ ...f, description: v }))} placeholder="Description" placeholderTextColor="#6B7280" multiline />

                            <View style={s.switchRow}>
                                <Text style={s.label}>Active</Text>
                                <TouchableOpacity style={[s.toggle, form.isActive && s.toggleOn]} onPress={() => setForm(f => ({ ...f, isActive: !f.isActive }))}>
                                    <Text style={s.toggleText}>{form.isActive ? 'Yes' : 'No'}</Text>
                                </TouchableOpacity>
                            </View>

                            <View style={s.modalActions}>
                                <TouchableOpacity style={s.cancelBtn} onPress={() => setShowModal(false)}>
                                    <Text style={s.cancelBtnText}>Cancel</Text>
                                </TouchableOpacity>
                                <TouchableOpacity style={[s.saveBtn, saving && { opacity: 0.6 }]} onPress={handleSave} disabled={saving}>
                                    <Text style={s.saveBtnText}>{saving ? 'Saving...' : 'Save'}</Text>
                                </TouchableOpacity>
                            </View>
                        </ScrollView>
                    </View>
                </KeyboardAvoidingView>
            </Modal>
        </>
    );
}

const s = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#000000' },
    list: { padding: 16, paddingBottom: 32 },
    addBtn: { marginHorizontal: 16, marginTop: 12, backgroundColor: '#2563EB', paddingVertical: 12, borderRadius: 10, alignItems: 'center' },
    addBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
    card: { backgroundColor: '#111111', borderRadius: 12, padding: 16, marginBottom: 10, borderWidth: 1, borderColor: '#1F1F1F' },
    row: { flexDirection: 'row', alignItems: 'center' },
    iconContainer: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#1F1F1F', justifyContent: 'center', alignItems: 'center', marginRight: 12 },
    icon: { fontSize: 22 },
    info: { flex: 1 },
    name: { color: '#FFFFFF', fontSize: 16, fontWeight: '600', marginBottom: 2 },
    desc: { color: '#6B7280', fontSize: 13, lineHeight: 18 },
    statusDot: { width: 10, height: 10, borderRadius: 5 },
    actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#1F1F1F' },
    editBtn: { backgroundColor: '#1E3A5F', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 8 },
    editBtnText: { color: '#93C5FD', fontSize: 13, fontWeight: '600' },
    deleteBtn: { backgroundColor: '#3B1111', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 8 },
    deleteBtnText: { color: '#FCA5A5', fontSize: 13, fontWeight: '600' },
    emptyText: { color: '#6B7280', textAlign: 'center', marginTop: 40, fontSize: 16 },
    overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' },
    modalBox: { backgroundColor: '#111111', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 24, maxHeight: '85%' },
    modalTitle: { color: '#FFFFFF', fontSize: 20, fontWeight: '700', marginBottom: 20, textAlign: 'center' },
    label: { color: '#9CA3AF', fontSize: 13, fontWeight: '500', marginBottom: 6, marginTop: 12 },
    input: { backgroundColor: '#1C1C1E', borderRadius: 10, padding: 14, fontSize: 15, color: '#FFFFFF', borderWidth: 1, borderColor: '#2C2C2E' },
    switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 },
    toggle: { backgroundColor: '#7F1D1D', paddingHorizontal: 20, paddingVertical: 8, borderRadius: 8 },
    toggleOn: { backgroundColor: '#064E3B' },
    toggleText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
    modalActions: { flexDirection: 'row', gap: 12, marginTop: 24, marginBottom: 16 },
    cancelBtn: { flex: 1, backgroundColor: '#1F1F1F', paddingVertical: 14, borderRadius: 10, alignItems: 'center' },
    cancelBtnText: { color: '#9CA3AF', fontSize: 15, fontWeight: '600' },
    saveBtn: { flex: 1, backgroundColor: '#2563EB', paddingVertical: 14, borderRadius: 10, alignItems: 'center' },
    saveBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
});
