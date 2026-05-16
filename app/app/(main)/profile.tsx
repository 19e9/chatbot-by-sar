import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert } from 'react-native';
import { Stack, router } from 'expo-router';
import { useAuthStore } from '../../src/store/authStore';
import { useSyncStore } from '../../src/store/syncStore';

export default function ProfileScreen(): React.ReactElement {
    const { user, clearUser } = useAuthStore();
    const { isSyncing, lastSyncAt, performFullSync } = useSyncStore();

    const handleLogout = async () => {
        Alert.alert(
            'Logout',
            'Are you sure you want to logout?',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Logout',
                    style: 'destructive',
                    onPress: async () => {
                        await clearUser();
                        router.replace('/(auth)/login');
                    },
                },
            ]
        );
    };

    const handleSync = async () => {
        try {
            await performFullSync();
            Alert.alert('Success', 'Data synced successfully');
        } catch (error) {
            Alert.alert('Error', 'Failed to sync data');
        }
    };

    if (!user) return <View />;

    return (
        <>
            <Stack.Screen options={{ title: 'Profile' }} />
            <View style={styles.container}>
                {/* User Info Card */}
                <View style={styles.card}>
                    <View style={styles.avatar}>
                        <Text style={styles.avatarText}>
                            {user.firstName[0]}{user.lastName[0]}
                        </Text>
                    </View>
                    <Text style={styles.name}>
                        {user.firstName} {user.lastName}
                    </Text>
                    <View style={styles.roleContainer}>
                        <View style={styles.rolePill}>
                            <Text style={styles.roleText}>
                                {user.role === 'teamleader' ? 'Team Leader' : user.role === 'teammember' ? 'Team Member' : user.role.toUpperCase().replace('_', ' ')}
                            </Text>
                        </View>
                        {user.role === 'teamleader' && user.city && (
                            <View style={[styles.codePill, styles.teamLeaderCode]}>
                                <Text style={styles.codeText}>{user.city}</Text>
                            </View>
                        )}
                        {user.role === 'teammember' && user.teamLeaderCity && (
                            <View style={[styles.codePill, styles.teamMemberCode]}>
                                <Text style={styles.codeText}>{user.teamLeaderCity}</Text>
                            </View>
                        )}
                        {user.role === 'technical' && user.assignedSystemName && (
                            <View style={[styles.codePill, styles.technicalCode]}>
                                <Text style={styles.codeText}>{user.assignedSystemName}</Text>
                            </View>
                        )}
                    </View>

                    <View style={styles.divider} />

                    <View style={styles.infoRow}>
                        <Text style={styles.label}>Email:</Text>
                        <Text style={styles.value}>{user.email}</Text>
                    </View>

                    {user.idNumber && (
                        <View style={styles.infoRow}>
                            <Text style={styles.label}>ID Number:</Text>
                            <Text style={styles.value}>{user.idNumber}</Text>
                        </View>
                    )}

                    <View style={styles.infoRow}>
                        <Text style={styles.label}>Organization ID:</Text>
                        <Text style={styles.value}>{user.orgId}</Text>
                    </View>
                </View>

                {/* Sync Status */}
                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>Data Synchronization</Text>
                    <View style={styles.card}>
                        <View style={styles.infoRow}>
                            <Text style={styles.label}>Last Synced:</Text>
                            <Text style={styles.value}>
                                {lastSyncAt ? new Date(lastSyncAt).toLocaleString() : 'Never'}
                            </Text>
                        </View>
                        <TouchableOpacity
                            style={[styles.button, styles.syncButton, isSyncing && styles.buttonDisabled]}
                            onPress={handleSync}
                            disabled={isSyncing}
                        >
                            <Text style={styles.buttonText}>
                                {isSyncing ? 'Syncing...' : 'Sync Now'}
                            </Text>
                        </TouchableOpacity>
                    </View>
                </View>

                {/* Logout Button */}
                <TouchableOpacity style={[styles.button, styles.logoutButton]} onPress={handleLogout}>
                    <Text style={[styles.buttonText, styles.logoutText]}>Logout</Text>
                </TouchableOpacity>

                <Text style={styles.version}>App Version 1.0.0</Text>
            </View>
        </>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#000000',
        padding: 16,
    },
    card: {
        backgroundColor: '#111111',
        borderRadius: 12,
        padding: 16,
        marginBottom: 24,
        borderWidth: 1,
        borderColor: '#1F1F1F',
    },
    avatar: {
        width: 80,
        height: 80,
        borderRadius: 40,
        backgroundColor: '#2563EB',
        justifyContent: 'center',
        alignItems: 'center',
        alignSelf: 'center',
        marginBottom: 16,
        borderWidth: 1,
        borderColor: '#333',
    },
    avatarText: {
        color: '#FFFFFF',
        fontSize: 32,
        fontWeight: 'bold',
    },
    name: {
        color: '#FFFFFF',
        fontSize: 24,
        fontWeight: 'bold',
        textAlign: 'center',
        marginBottom: 4,
    },
    roleContainer: {
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 8,
        marginBottom: 16,
    },
    rolePill: {
        backgroundColor: '#10B981',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 6,
    },
    roleText: {
        color: '#FFFFFF',
        fontSize: 14,
        fontWeight: '600',
        letterSpacing: 0.5,
    },
    codePill: {
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 6,
    },
    teamLeaderCode: {
        backgroundColor: '#374151',
    },
    teamMemberCode: {
        backgroundColor: '#6B21A8',
    },
    technicalCode: {
        backgroundColor: '#065F46',
    },
    codeText: {
        color: '#E9D5FF',
        fontSize: 14,
        fontWeight: 'bold',
    },
    divider: {
        height: 1,
        backgroundColor: '#1F1F1F',
        marginVertical: 16,
    },
    infoRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: 12,
    },
    label: {
        color: '#6B7280',
        fontSize: 15,
    },
    value: {
        color: '#FFFFFF',
        fontSize: 15,
        fontWeight: '500',
        flexShrink: 1,
        textAlign: 'right',
        marginLeft: 8,
    },
    section: {
        marginBottom: 24,
    },
    sectionTitle: {
        color: '#9CA3AF',
        fontSize: 13,
        fontWeight: '600',
        marginBottom: 12,
        marginLeft: 4,
        textTransform: 'uppercase',
        letterSpacing: 1,
    },
    button: {
        padding: 16,
        borderRadius: 10,
        alignItems: 'center',
    },
    syncButton: {
        backgroundColor: '#2563EB',
        marginTop: 8,
    },
    logoutButton: {
        backgroundColor: '#1A0000',
        borderWidth: 1,
        borderColor: '#7F1D1D',
    },
    buttonDisabled: {
        opacity: 0.7,
    },
    buttonText: {
        color: '#FFFFFF',
        fontSize: 16,
        fontWeight: '600',
    },
    logoutText: {
        color: '#EF4444',
    },
    version: {
        color: '#4B5563',
        textAlign: 'center',
        marginTop: 'auto',
        marginBottom: 16,
    },
});
