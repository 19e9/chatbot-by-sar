import React, { useEffect, useState } from 'react';
import {
    View, Text, FlatList, StyleSheet, ActivityIndicator, RefreshControl,
    TouchableOpacity, Modal, TextInput, Alert, ScrollView, KeyboardAvoidingView, Platform,
} from 'react-native';
import { Stack } from 'expo-router';
import api from '../../../src/services/api';
import { useAuthStore } from '../../../src/store/authStore';
import type { UserRole } from '../../../src/types';

interface UserItem {
    id: string;
    _id?: string;
    firstName: string;
    lastName: string;
    email: string;
    role: string;
    idNumber?: string;
    isActive: boolean;
    city?: string;
    assignedSystemId?: { _id: string; name: string } | string | null;
    createdBy?: { _id: string; firstName: string; lastName: string; city?: string } | null;
}

interface UserForm {
    firstName: string;
    lastName: string;
    email: string;
    password: string;
    idNumber: string;
    role: string;
    isActive: boolean;
}

const EMPTY_FORM: UserForm = { firstName: '', lastName: '', email: '', password: '', idNumber: '', role: 'teammember', isActive: true };

const ROLE_COLORS: Record<string, string> = {
    system_owner: '#7C3AED', teamleader: '#2563EB', l1_team_leader: '#3B82F6', teammember: '#10B981',
    technical: '#10B981', manager: '#4F46E5', section_head: '#0D9488', audit: '#D97706',
};
const ROLE_LABELS: Record<string, string> = {
    system_owner: 'System Owner', teamleader: 'Team Leader', l1_team_leader: 'L1 Team Leader', teammember: 'Team Member',
    technical: 'Technical', manager: 'Manager', section_head: 'Section Head', audit: 'Audit',
};

const WRITE_ROLES: UserRole[] = ['system_owner', 'teamleader'];
const ALL_ROLES_LIST = ['system_owner', 'teamleader', 'l1_team_leader', 'teammember', 'technical', 'manager', 'section_head', 'audit'];
const TEAMLEADER_ROLES_LIST = ['teammember', 'technical'];

export default function UsersScreen(): React.ReactElement {
    const { user: currentUser } = useAuthStore();
    const [users, setUsers] = useState<UserItem[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [showModal, setShowModal] = useState(false);
    const [editingUser, setEditingUser] = useState<UserItem | null>(null);
    const [form, setForm] = useState<UserForm>(EMPTY_FORM);
    const [saving, setSaving] = useState(false);

    const canWrite = WRITE_ROLES.includes(currentUser?.role as UserRole);
    const isTeamleader = currentUser?.role === 'teamleader';

    const loadUsers = async () => {
        try {
            const res = await api.get('/admin/users?limit=100');
            if (res.data?.success && res.data.data?.items) {
                setUsers(res.data.data.items);
            }
        } catch (e) {
            console.error('Failed to load users:', e);
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => { loadUsers(); }, []);
    const onRefresh = async () => { setRefreshing(true); await loadUsers(); setRefreshing(false); };

    const openAdd = () => {
        setEditingUser(null);
        setForm(EMPTY_FORM);
        setShowModal(true);
    };

    const openEdit = (u: UserItem) => {
        setEditingUser(u);
        setForm({
            firstName: u.firstName, lastName: u.lastName, email: u.email,
            password: '', idNumber: u.idNumber || '', role: u.role, isActive: u.isActive,
        });
        setShowModal(true);
    };

    const handleSave = async () => {
        if (!form.firstName || !form.lastName || !form.email) {
            Alert.alert('Error', 'First name, last name, and email are required.');
            return;
        }
        if (!editingUser && !form.password) {
            Alert.alert('Error', 'Password is required for new users.');
            return;
        }
        if (!form.idNumber || !/^\d{1,4}$/.test(form.idNumber)) {
            Alert.alert('Error', 'ID Number must be 1-4 digits.');
            return;
        }

        setSaving(true);
        try {
            const isOwner = currentUser?.role === 'system_owner';
            if (editingUser) {
                const body: Record<string, unknown> = {
                    firstName: form.firstName, lastName: form.lastName,
                    email: form.email, idNumber: form.idNumber, isActive: form.isActive,
                };
                if (isOwner) body.role = form.role;
                if (form.password) body.password = form.password;
                await api.put(`/admin/users/${editingUser.id || editingUser._id}`, body);
                Alert.alert('Success', 'User updated.');
            } else {
                await api.post('/admin/users', {
                    firstName: form.firstName, lastName: form.lastName,
                    email: form.email, password: form.password,
                    role: isOwner ? form.role : 'teammember',
                    idNumber: form.idNumber, isActive: form.isActive,
                });
                Alert.alert('Success', 'User created.');
            }
            setShowModal(false);
            setIsLoading(true);
            await loadUsers();
        } catch (e: any) {
            Alert.alert('Error', e.response?.data?.message || 'Failed to save user.');
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = (u: UserItem) => {
        Alert.alert('Delete User', `Are you sure you want to delete ${u.firstName} ${u.lastName}?`, [
            { text: 'Cancel', style: 'cancel' },
            {
                text: 'Delete', style: 'destructive', onPress: async () => {
                    try {
                        await api.delete(`/admin/users/${u.id || u._id}`);
                        Alert.alert('Success', 'User deleted.');
                        setIsLoading(true);
                        await loadUsers();
                    } catch (e: any) {
                        Alert.alert('Error', e.response?.data?.message || 'Failed to delete user.');
                    }
                },
            },
        ]);
    };

    const renderUser = ({ item }: { item: UserItem }) => {
        const systemName = item.assignedSystemId && typeof item.assignedSystemId === 'object'
            ? item.assignedSystemId.name : null;
        const creatorCity = item.createdBy && typeof item.createdBy === 'object'
            ? item.createdBy.city : null;

        return (
            <View style={s.card}>
                <View style={s.row}>
                    <View style={s.avatar}>
                        <Text style={s.avatarText}>{item.firstName?.[0]}{item.lastName?.[0]}</Text>
                    </View>
                    <View style={s.info}>
                        <Text style={s.name}>{item.firstName} {item.lastName}</Text>
                        <Text style={s.email}>{item.email}</Text>
                        <View style={s.metaRow}>
                            <View style={[s.roleBadge, { backgroundColor: ROLE_COLORS[item.role] || '#6B7280' }]}>
                                <Text style={s.roleText}>{ROLE_LABELS[item.role] || item.role}</Text>
                            </View>
                            {item.role === 'teamleader' && item.city && (
                                <View style={[s.roleBadge, { backgroundColor: '#374151' }]}>
                                    <Text style={s.roleText}>{item.city}</Text>
                                </View>
                            )}
                            {item.role === 'teammember' && creatorCity && (
                                <View style={[s.roleBadge, { backgroundColor: '#581C87' }]}>
                                    <Text style={s.roleText}>{creatorCity}</Text>
                                </View>
                            )}
                            {item.role === 'technical' && systemName && (
                                <View style={[s.roleBadge, { backgroundColor: '#374151' }]}>
                                    <Text style={s.roleText}>{systemName}</Text>
                                </View>
                            )}
                            {item.idNumber && <Text style={s.idText}>ID: {item.idNumber}</Text>}
                            <View style={[s.statusDot, { backgroundColor: item.isActive ? '#10B981' : '#EF4444' }]} />
                        </View>
                    </View>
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
    };

    return (
        <>
            <Stack.Screen options={{ title: 'Users' }} />
            <View style={s.container}>
                {canWrite && (
                    <TouchableOpacity style={s.addBtn} onPress={openAdd}>
                        <Text style={s.addBtnText}>+ Add User</Text>
                    </TouchableOpacity>
                )}
                {isLoading ? <ActivityIndicator size="large" color="#3B82F6" style={{ marginTop: 40 }} /> : (
                    <FlatList data={users} keyExtractor={(i) => i.id || i._id || ''} renderItem={renderUser}
                        contentContainerStyle={s.list}
                        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#3B82F6" />}
                        ListEmptyComponent={<Text style={s.emptyText}>No users found</Text>} />
                )}
            </View>

            <Modal visible={showModal} animationType="slide" transparent onRequestClose={() => setShowModal(false)}>
                <KeyboardAvoidingView style={s.modalOverlay} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
                    <View style={s.modalBox}>
                        <ScrollView showsVerticalScrollIndicator={false}>
                            <Text style={s.modalTitle}>{editingUser ? 'Edit User' : 'Add User'}</Text>

                            <Text style={s.label}>First Name</Text>
                            <TextInput style={s.input} value={form.firstName} onChangeText={v => setForm(f => ({ ...f, firstName: v }))} placeholderTextColor="#6B7280" placeholder="First name" />

                            <Text style={s.label}>Last Name</Text>
                            <TextInput style={s.input} value={form.lastName} onChangeText={v => setForm(f => ({ ...f, lastName: v }))} placeholderTextColor="#6B7280" placeholder="Last name" />

                            <Text style={s.label}>Email</Text>
                            <TextInput style={s.input} value={form.email} onChangeText={v => setForm(f => ({ ...f, email: v }))} placeholderTextColor="#6B7280" placeholder="Email" autoCapitalize="none" keyboardType="email-address" />

                            <Text style={s.label}>{editingUser ? 'New Password (leave empty to keep)' : 'Password'}</Text>
                            <TextInput style={s.input} value={form.password} onChangeText={v => setForm(f => ({ ...f, password: v }))} placeholderTextColor="#6B7280" placeholder="Password" secureTextEntry />

                            <Text style={s.label}>ID Number (1-4 digits)</Text>
                            <TextInput style={s.input} value={form.idNumber} onChangeText={v => setForm(f => ({ ...f, idNumber: v }))} placeholderTextColor="#6B7280" placeholder="e.g. 1234" keyboardType="number-pad" maxLength={4} />

                            {currentUser?.role === 'system_owner' && (
                                <>
                                    <Text style={s.label}>Role</Text>
                                    <View style={s.roleSelector}>
                                        {ALL_ROLES_LIST.map(r => (
                                            <TouchableOpacity key={r}
                                                style={[s.roleOption, form.role === r && s.roleOptionActive]}
                                                onPress={() => setForm(f => ({ ...f, role: r }))}>
                                                <Text style={[s.roleOptionText, form.role === r && s.roleOptionTextActive]}>
                                                    {ROLE_LABELS[r] || r}
                                                </Text>
                                            </TouchableOpacity>
                                        ))}
                                    </View>
                                </>
                            )}

                            <View style={s.switchRow}>
                                <Text style={s.label}>Active</Text>
                                <TouchableOpacity
                                    style={[s.toggle, form.isActive && s.toggleActive]}
                                    onPress={() => setForm(f => ({ ...f, isActive: !f.isActive }))}>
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
    avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#1F2937', justifyContent: 'center', alignItems: 'center', marginRight: 12 },
    avatarText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
    info: { flex: 1 },
    name: { color: '#FFFFFF', fontSize: 16, fontWeight: '600', marginBottom: 2 },
    email: { color: '#6B7280', fontSize: 13, marginBottom: 6 },
    metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    roleBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 4 },
    roleText: { color: '#FFFFFF', fontSize: 11, fontWeight: '600' },
    idText: { color: '#6B7280', fontSize: 12 },
    statusDot: { width: 8, height: 8, borderRadius: 4 },
    detailRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 4 },
    detailText: { color: '#6B7280', fontSize: 11 },
    actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#1F1F1F' },
    editBtn: { backgroundColor: '#1E3A5F', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 8 },
    editBtnText: { color: '#93C5FD', fontSize: 13, fontWeight: '600' },
    deleteBtn: { backgroundColor: '#3B1111', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 8 },
    deleteBtnText: { color: '#FCA5A5', fontSize: 13, fontWeight: '600' },
    emptyText: { color: '#6B7280', textAlign: 'center', marginTop: 40, fontSize: 16 },

    modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' },
    modalBox: { backgroundColor: '#111111', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 24, maxHeight: '90%' },
    modalTitle: { color: '#FFFFFF', fontSize: 20, fontWeight: '700', marginBottom: 20, textAlign: 'center' },
    label: { color: '#9CA3AF', fontSize: 13, fontWeight: '500', marginBottom: 6, marginTop: 12 },
    input: { backgroundColor: '#1C1C1E', borderRadius: 10, padding: 14, fontSize: 15, color: '#FFFFFF', borderWidth: 1, borderColor: '#2C2C2E' },
    roleSelector: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 4 },
    roleOption: { backgroundColor: '#1F1F1F', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: '#333' },
    roleOptionActive: { backgroundColor: '#2563EB', borderColor: '#2563EB' },
    roleOptionText: { color: '#9CA3AF', fontSize: 13, fontWeight: '500' },
    roleOptionTextActive: { color: '#FFFFFF' },
    switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 },
    toggle: { backgroundColor: '#7F1D1D', paddingHorizontal: 20, paddingVertical: 8, borderRadius: 8 },
    toggleActive: { backgroundColor: '#064E3B' },
    toggleText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
    modalActions: { flexDirection: 'row', gap: 12, marginTop: 24, marginBottom: 16 },
    cancelBtn: { flex: 1, backgroundColor: '#1F1F1F', paddingVertical: 14, borderRadius: 10, alignItems: 'center' },
    cancelBtnText: { color: '#9CA3AF', fontSize: 15, fontWeight: '600' },
    saveBtn: { flex: 1, backgroundColor: '#2563EB', paddingVertical: 14, borderRadius: 10, alignItems: 'center' },
    saveBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
});
