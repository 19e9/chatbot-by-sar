import React, { useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    Modal,
    Animated,
    Dimensions,
    TouchableWithoutFeedback,
} from 'react-native';
import { router } from 'expo-router';
import { useAuthStore } from '../store/authStore';
import { useSyncStore } from '../store/syncStore';
import { useUIStore } from '../store/uiStore';
import { SafeAreaView } from 'react-native-safe-area-context';

const SCREEN_WIDTH = Dimensions.get('window').width;
const MENU_WIDTH = SCREEN_WIDTH * 0.75;

const ROLE_LABELS: Record<string, string> = {
    system_owner: 'System Owner', teamleader: 'Team Leader', l1_team_leader: 'L1 Team Leader', teammember: 'Team Member',
    technical: 'Technical', manager: 'Manager', section_head: 'Section Head', audit: 'Audit',
};

const ROLE_COLORS: Record<string, string> = {
    system_owner: '#7C3AED', teamleader: '#2563EB', l1_team_leader: '#3B82F6', teammember: '#10B981',
    technical: '#10B981', manager: '#4F46E5', section_head: '#0D9488', audit: '#D97706',
};

export function SideMenu(): React.ReactElement | null {
    const { user, clearUser } = useAuthStore();
    const { isSyncing, performDeltaSync, lastSyncAt } = useSyncStore();
    const { isSideMenuOpen, closeSideMenu } = useUIStore();

    const [visible, setVisible] = React.useState(false);
    const slideAnim = React.useRef(new Animated.Value(-MENU_WIDTH)).current;

    useEffect(() => {
        if (isSideMenuOpen) {
            setVisible(true);
            Animated.timing(slideAnim, { toValue: 0, duration: 300, useNativeDriver: true }).start();
        } else {
            Animated.timing(slideAnim, { toValue: -MENU_WIDTH, duration: 250, useNativeDriver: true }).start(() => setVisible(false));
        }
    }, [isSideMenuOpen]);

    const handleLogout = async () => {
        closeSideMenu();
        setTimeout(async () => {
            await clearUser();
            router.replace('/(auth)/login');
        }, 300);
    };

    const handleSync = async () => {
        if (!isSyncing) {
            try { await performDeltaSync(); } catch (e) { console.error(e); }
        }
    };

    const navigate = (route: string) => {
        closeSideMenu();
        setTimeout(() => router.push(route as any), 300);
    };

    if (!visible) return null;

    const isTeammember = user?.role === 'teammember';
    const roleColor = ROLE_COLORS[user?.role || ''] || '#2563EB';

    return (
        <Modal visible={visible} transparent animationType="none" onRequestClose={closeSideMenu} statusBarTranslucent>
            <View style={styles.overlay}>
                <TouchableWithoutFeedback onPress={closeSideMenu}><View style={styles.backdrop} /></TouchableWithoutFeedback>
                <Animated.View style={[styles.menuContainer, { transform: [{ translateX: slideAnim }] }]}>
                    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
                        <View style={styles.profileSection}>
                            <View style={styles.avatar}>
                                <Text style={styles.avatarText}>{user?.firstName?.[0]}{user?.lastName?.[0]}</Text>
                            </View>
                            <Text style={styles.userName}>{user?.firstName} {user?.lastName}</Text>
                            <Text style={styles.userEmail}>{user?.email}</Text>
                            <View style={styles.roleBadgeContainer}>
                                <View style={[styles.roleContainer, { backgroundColor: roleColor }]}>
                                    <Text style={styles.roleText}>{ROLE_LABELS[user?.role || ''] || user?.role?.toUpperCase()}</Text>
                                </View>
                                {user?.role === 'teamleader' && user?.city && (
                                    <View style={[styles.codePill, styles.teamLeaderCode]}>
                                        <Text style={styles.codeText}>{user.city}</Text>
                                    </View>
                                )}
                                {user?.role === 'teammember' && user?.teamLeaderCity && (
                                    <View style={[styles.codePill, styles.teamMemberCode]}>
                                        <Text style={styles.codeText}>{user.teamLeaderCity}</Text>
                                    </View>
                                )}
                                {user?.role === 'technical' && user?.assignedSystemName && (
                                    <View style={[styles.codePill, styles.technicalCode]}>
                                        <Text style={styles.codeText}>{user.assignedSystemName}</Text>
                                    </View>
                                )}
                            </View>
                            {user?.idNumber && <Text style={styles.userJob}>ID No: {user.idNumber}</Text>}
                        </View>

                        <View style={styles.divider} />

                        <View style={styles.menuItems}>
                            <TouchableOpacity style={styles.menuItem} onPress={handleSync} disabled={isSyncing}>
                                <Text style={styles.menuIcon}>{isSyncing ? '🔄' : '☁️'}</Text>
                                <View>
                                    <Text style={styles.menuItemText}>{isSyncing ? 'Syncing...' : 'Sync Data'}</Text>
                                    {lastSyncAt && <Text style={styles.menuItemSubtext}>Last: {new Date(lastSyncAt).toLocaleTimeString()}</Text>}
                                </View>
                            </TouchableOpacity>

                            <TouchableOpacity style={styles.menuItem} onPress={() => navigate('/(main)/profile')}>
                                <Text style={styles.menuIcon}>👤</Text>
                                <Text style={styles.menuItemText}>Profile</Text>
                            </TouchableOpacity>

                            {!isTeammember && (
                                <TouchableOpacity style={styles.menuItem} onPress={() => navigate('/(main)/dashboard')}>
                                    <Text style={styles.menuIcon}>📊</Text>
                                    <Text style={styles.menuItemText}>Dashboard</Text>
                                </TouchableOpacity>
                            )}

                            {(user?.role === 'system_owner' || user?.role === 'teamleader' || user?.role === 'l1_team_leader') && (
                                <TouchableOpacity style={styles.menuItem} onPress={() => navigate('/(main)/notifications/send')}>
                                    <Text style={styles.menuIcon}>📢</Text>
                                    <Text style={styles.menuItemText}>Send Notification</Text>
                                </TouchableOpacity>
                            )}
                        </View>

                        <View style={styles.footer}>
                            <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
                                <Text style={styles.logoutText}>Logout</Text>
                            </TouchableOpacity>
                            <Text style={styles.versionText}>v1.0.0</Text>
                        </View>
                    </SafeAreaView>
                </Animated.View>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    overlay: { flex: 1, flexDirection: 'row' },
    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' },
    menuContainer: { position: 'absolute', top: 0, bottom: 0, left: 0, width: MENU_WIDTH, backgroundColor: '#000000', borderRightWidth: 1, borderRightColor: '#1F1F1F', shadowColor: '#000', shadowOffset: { width: 4, height: 0 }, shadowOpacity: 0.5, shadowRadius: 10, elevation: 16 },
    safeArea: { flex: 1 },
    profileSection: { padding: 24, alignItems: 'center', borderBottomWidth: 1, borderBottomColor: '#1F1F1F' },
    avatar: { width: 64, height: 64, borderRadius: 32, backgroundColor: '#1F1F1F', justifyContent: 'center', alignItems: 'center', marginBottom: 16, borderWidth: 1, borderColor: '#333' },
    avatarText: { color: '#FFFFFF', fontSize: 24, fontWeight: '600' },
    userName: { color: '#FFFFFF', fontSize: 18, fontWeight: '600', marginBottom: 4 },
    userEmail: { color: '#9CA3AF', fontSize: 13, marginBottom: 8 },
    roleBadgeContainer: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, marginBottom: 6 },
    roleContainer: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 4 },
    roleText: { color: '#FFFFFF', fontSize: 10, fontWeight: 'bold', letterSpacing: 0.5 },
    codePill: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
    teamLeaderCode: { backgroundColor: '#374151' },
    teamMemberCode: { backgroundColor: '#6B21A8' },
    technicalCode: { backgroundColor: '#065F46' },
    codeText: { color: '#E9D5FF', fontSize: 10, fontWeight: 'bold' },
    userJob: { color: '#6B7280', fontSize: 12, fontWeight: '500' },
    divider: { height: 1, backgroundColor: '#1F1F1F', marginHorizontal: 16, marginBottom: 16 },
    menuItems: { flex: 1, paddingHorizontal: 16, paddingTop: 16 },
    menuItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 12, borderRadius: 8, marginBottom: 8, backgroundColor: '#111111' },
    menuIcon: { fontSize: 20, marginRight: 16 },
    menuItemText: { color: '#FFFFFF', fontSize: 15, fontWeight: '500' },
    menuItemSubtext: { color: '#6B7280', fontSize: 11, marginTop: 2 },
    footer: { padding: 24, borderTopWidth: 1, borderTopColor: '#1F1F1F' },
    logoutButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: '#B91C1C', paddingVertical: 12, borderRadius: 8, marginBottom: 16 },
    logoutIcon: { fontSize: 18, marginRight: 8, color: '#FFFFFF' },
    logoutText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
    versionText: { color: '#4B5563', fontSize: 12, textAlign: 'center' },
});
