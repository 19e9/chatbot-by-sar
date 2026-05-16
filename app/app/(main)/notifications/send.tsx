import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity, ScrollView, Alert, KeyboardAvoidingView, Platform, ActivityIndicator } from 'react-native';
import { Stack, router } from 'expo-router';
import api from '../../../src/services/api';
import { useAuthStore } from '../../../src/store/authStore';
import { Mail, Lock } from 'lucide-react-native';
import { Picker } from '@react-native-picker/picker';

export default function SendNotificationScreen() {
    const { user } = useAuthStore();
    const [title, setTitle] = useState('');
    const [body, setBody] = useState('');
    const [targetType, setTargetType] = useState('role'); // 'role' or 'user'
    const [recipientRole, setRecipientRole] = useState('');
    const [recipientId, setRecipientId] = useState('');

    const [teamMembers, setTeamMembers] = useState<any[]>([]);
    const [allUsers, setAllUsers] = useState<any[]>([]);
    const [isSending, setIsSending] = useState(false);
    const [isLoadingUsers, setIsLoadingUsers] = useState(false);

    useEffect(() => {
        const fetchUsers = async () => {
            setIsLoadingUsers(true);
            try {
                if (user?.role === 'teamleader') {
                    const res = await api.get('/admin/users?limit=100');
                    if (res.data?.success) {
                        setTeamMembers(res.data.data.items || []);
                    }
                } else if (user?.role === 'system_owner') {
                    const res = await api.get('/admin/users?limit=500');
                    if (res.data?.success) {
                        setAllUsers(res.data.data.items || []);
                    }
                }
            } catch (error) {
                console.error('Failed to load users:', error);
            } finally {
                setIsLoadingUsers(false);
            }
        };

        if (user?.role === 'system_owner' || user?.role === 'teamleader') {
            fetchUsers();
        }
    }, [user?.role]);

    const handleSend = async () => {
        if (!title.trim() || !body.trim()) {
            Alert.alert('Validation Error', 'Please enter a title and message body.');
            return;
        }

        if (targetType === 'user' && !recipientId && user?.role === 'system_owner') {
            Alert.alert('Validation Error', 'Please select a specific user to notify.');
            return;
        }

        setIsSending(true);
        try {
            await api.post('/admin/notifications/send', {
                title,
                body,
                type: 'custom',
                ...(targetType === 'role' && recipientRole ? { recipientRole } : {}),
                ...(targetType === 'user' && recipientId ? { recipientId } : {}),
                ...(user?.role === 'teamleader' && recipientId && targetType !== 'user' ? { recipientId } : {}),
            });

            Alert.alert('Success', 'Notification dispatched successfully.', [
                { text: 'OK', onPress: () => router.back() }
            ]);
        } catch (error: any) {
            const msg = error?.response?.data?.message || 'Failed to send notification.';
            Alert.alert('Error', msg);
        } finally {
            setIsSending(false);
        }
    };

    if (user?.role !== 'system_owner' && user?.role !== 'teamleader') {
        return (
            <View style={styles.container}>
                <Stack.Screen options={{ title: 'Access Denied', headerBackVisible: false }} />
                <View style={styles.errorContainer}>
                    <Lock size={64} color="#6B7280" />
                    <Text style={styles.errorText}>You do not have permission to send notifications.</Text>
                    <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
                        <Text style={styles.backBtnText}>Go Back</Text>
                    </TouchableOpacity>
                </View>
            </View>
        );
    }

    return (
        <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <Stack.Screen options={{
                title: 'Send Notification',
                headerBackVisible: true,
                headerStyle: { backgroundColor: '#000000' },
                headerTintColor: '#FFF',
                headerShadowVisible: false,
            }} />

            <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
                <View style={styles.header}>
                    <View style={styles.iconContainer}>
                        <Mail size={24} color="#3B82F6" />
                    </View>
                    <View>
                        <Text style={styles.headerTitle}>Compose Message</Text>
                        <Text style={styles.headerSubtitle}>Dispatch a push notification to users</Text>
                    </View>
                </View>

                <View style={styles.card}>
                    <View style={styles.formGroup}>
                        <Text style={styles.label}>Message Title <Text style={styles.required}>*</Text></Text>
                        <TextInput
                            style={styles.input}
                            placeholder="e.g. System Update"
                            placeholderTextColor="#6B7280"
                            value={title}
                            onChangeText={setTitle}
                        />
                    </View>

                    {user?.role === 'system_owner' && (
                        <>
                            <View style={styles.formGroup}>
                                <Text style={styles.label}>Target Type</Text>
                                <View style={styles.segmentedControl}>
                                    <TouchableOpacity
                                        style={[styles.segment, targetType === 'role' && styles.segmentActive]}
                                        onPress={() => { setTargetType('role'); setRecipientId(''); }}
                                        activeOpacity={0.8}
                                    >
                                        <Text style={[styles.segmentText, targetType === 'role' && styles.segmentTextActive]}>By Role</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={[styles.segment, targetType === 'user' && styles.segmentActive]}
                                        onPress={() => { setTargetType('user'); setRecipientRole(''); }}
                                        activeOpacity={0.8}
                                    >
                                        <Text style={[styles.segmentText, targetType === 'user' && styles.segmentTextActive]}>Specific User</Text>
                                    </TouchableOpacity>
                                </View>
                            </View>

                            {targetType === 'role' ? (
                                <View style={styles.formGroup}>
                                    <Text style={styles.label}>Target Role</Text>
                                    <View style={styles.pickerContainer}>
                                        <Picker
                                            selectedValue={recipientRole}
                                            onValueChange={setRecipientRole}
                                            style={styles.picker}
                                            itemStyle={{ color: '#FFF' }}
                                            dropdownIconColor="#9CA3AF"
                                        >
                                            <Picker.Item label="All Roles (Global Broadcast)" value="" />
                                            <Picker.Item label="System Owners" value="system_owner" />
                                            <Picker.Item label="Managers" value="manager" />
                                            <Picker.Item label="Section Heads" value="section_head" />
                                            <Picker.Item label="Audit" value="audit" />
                                            <Picker.Item label="Team Leaders" value="teamleader" />
                                            <Picker.Item label="L1 Team Leaders" value="l1_team_leader" />
                                            <Picker.Item label="Team Members" value="teammember" />
                                            <Picker.Item label="Technical" value="technical" />
                                        </Picker>
                                    </View>
                                </View>
                            ) : (
                                <View style={styles.formGroup}>
                                    <Text style={styles.label}>Select User <Text style={styles.required}>*</Text></Text>
                                    {isLoadingUsers ? (
                                        <ActivityIndicator size="small" color="#3B82F6" style={{ alignSelf: 'center', marginVertical: 10 }} />
                                    ) : (
                                        <View style={styles.pickerContainer}>
                                            <Picker
                                                selectedValue={recipientId}
                                                onValueChange={setRecipientId}
                                                style={styles.picker}
                                                itemStyle={{ color: '#FFF' }}
                                                dropdownIconColor="#9CA3AF"
                                            >
                                                <Picker.Item label="Select a user..." value="" />
                                                {allUsers.map((u) => (
                                                    <Picker.Item key={u.id} label={`${u.firstName} ${u.lastName}`} value={u.id} />
                                                ))}
                                            </Picker>
                                        </View>
                                    )}
                                </View>
                            )}
                        </>
                    )}

                    {user?.role === 'teamleader' && (
                        <View style={styles.formGroup}>
                            <Text style={styles.label}>Target Member</Text>
                            {isLoadingUsers ? (
                                <ActivityIndicator size="small" color="#3B82F6" style={{ alignSelf: 'center', marginVertical: 10 }} />
                            ) : (
                                <View style={styles.pickerContainer}>
                                    <Picker
                                        selectedValue={recipientId}
                                        onValueChange={(val: string) => {
                                            setRecipientId(val);
                                            if (!val) setRecipientRole('teammember');
                                        }}
                                        style={styles.picker}
                                        itemStyle={{ color: '#FFF' }}
                                        dropdownIconColor="#9CA3AF"
                                    >
                                        <Picker.Item label="All My Team Members" value="" />
                                        {teamMembers.map((member) => (
                                            <Picker.Item key={member.id} label={`${member.firstName} ${member.lastName}`} value={member.id} />
                                        ))}
                                    </Picker>
                                </View>
                            )}
                            <Text style={styles.helperText}>Leave blank to broadcast to all members assigned to you.</Text>
                        </View>
                    )}

                    <View style={styles.formGroup}>
                        <Text style={styles.label}>Message Body <Text style={styles.required}>*</Text></Text>
                        <TextInput
                            style={[styles.input, styles.textArea]}
                            placeholder="Enter the full details of your notification here..."
                            placeholderTextColor="#6B7280"
                            value={body}
                            onChangeText={setBody}
                            multiline
                            numberOfLines={5}
                            textAlignVertical="top"
                        />
                    </View>

                    <TouchableOpacity
                        style={[styles.submitBtn, isSending && styles.submitBtnDisabled]}
                        onPress={handleSend}
                        disabled={isSending}
                        activeOpacity={0.8}
                    >
                        {isSending ? (
                            <ActivityIndicator color="#FFF" />
                        ) : (
                            <>
                                <Mail size={20} color="#FFF" />
                                <Text style={styles.submitBtnText}>Dispatch Notification</Text>
                            </>
                        )}
                    </TouchableOpacity>
                </View>
            </ScrollView>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#000000',
    },
    scrollContent: {
        padding: 16,
        paddingBottom: 40,
    },
    errorContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 24,
    },
    errorText: {
        color: '#D1D5DB',
        fontSize: 16,
        textAlign: 'center',
        marginTop: 16,
        marginBottom: 24,
    },
    backBtn: {
        backgroundColor: '#1F1F1F',
        paddingHorizontal: 24,
        paddingVertical: 12,
        borderRadius: 8,
    },
    backBtnText: {
        color: '#FFF',
        fontWeight: '600',
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 16,
        marginBottom: 24,
        paddingTop: 8,
    },
    iconContainer: {
        width: 52,
        height: 52,
        borderRadius: 26,
        backgroundColor: '#111111',
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#1F1F1F',
    },
    headerTitle: {
        fontSize: 22,
        fontWeight: '700',
        color: '#FFFFFF',
        letterSpacing: 0.5,
    },
    headerSubtitle: {
        fontSize: 13,
        color: '#9CA3AF',
        marginTop: 4,
    },
    card: {
        backgroundColor: '#111111',
        borderRadius: 16,
        padding: 20,
        borderWidth: 1,
        borderColor: '#1F1F1F',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
        elevation: 6,
    },
    formGroup: {
        marginBottom: 20,
    },
    label: {
        fontSize: 13,
        fontWeight: '600',
        color: '#9CA3AF',
        marginBottom: 8,
        letterSpacing: 0.5,
        textTransform: 'uppercase',
    },
    required: {
        color: '#EF4444',
    },
    input: {
        backgroundColor: '#1C1C1E',
        borderWidth: 1,
        borderColor: '#2C2C2E',
        borderRadius: 12,
        paddingHorizontal: 16,
        paddingVertical: 14,
        color: '#FFFFFF',
        fontSize: 15,
    },
    textArea: {
        minHeight: 140,
        paddingTop: 16,
    },
    segmentedControl: {
        flexDirection: 'row',
        backgroundColor: '#1C1C1E',
        borderRadius: 12,
        padding: 4,
        borderWidth: 1,
        borderColor: '#2C2C2E',
    },
    segment: {
        flex: 1,
        paddingVertical: 12,
        alignItems: 'center',
        borderRadius: 8,
    },
    segmentActive: {
        backgroundColor: '#2563EB',
    },
    segmentText: {
        color: '#9CA3AF',
        fontWeight: '600',
        fontSize: 14,
    },
    segmentTextActive: {
        color: '#FFFFFF',
    },
    pickerContainer: {
        backgroundColor: '#1C1C1E',
        borderWidth: 1,
        borderColor: '#2C2C2E',
        borderRadius: 12,
        overflow: 'hidden',
    },
    picker: {
        color: '#FFFFFF',
        height: 54,
        width: '100%',
        backgroundColor: 'transparent',
    },
    helperText: {
        color: '#6B7280',
        fontSize: 12,
        marginTop: 6,
        fontStyle: 'italic',
    },
    submitBtn: {
        backgroundColor: '#2563EB',
        borderRadius: 12,
        paddingVertical: 16,
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 10,
        marginTop: 12,
        shadowColor: '#2563EB',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
        elevation: 6,
    },
    submitBtnDisabled: {
        opacity: 0.5,
        shadowOpacity: 0,
        elevation: 0,
    },
    submitBtnText: {
        color: '#FFFFFF',
        fontWeight: 'bold',
        fontSize: 16,
        letterSpacing: 0.5,
    },
});
