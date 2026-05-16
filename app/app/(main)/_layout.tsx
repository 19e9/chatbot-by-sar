import React, { useEffect, useRef } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View, ActivityIndicator, StyleSheet, AppState } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { initializeDatabase } from '../../src/db/database';
import { useAuthStore } from '../../src/store/authStore';
import { useSyncStore } from '../../src/store/syncStore';
import { MainHeader, SideMenu } from '../../src/components';

export default function MainLayout(): React.ReactElement {
    const { isLoading, loadUser, user } = useAuthStore();
    const { loadLastSyncTime, performDeltaSync, isSyncing } = useSyncStore();

    useEffect(() => {
        async function init() {
            await initializeDatabase();
            await loadUser();
            await loadLastSyncTime();
        }
        init();
    }, [loadUser, loadLastSyncTime]);

    const appStateRef = useRef(AppState.currentState);

    useEffect(() => {
        const unsubscribe = NetInfo.addEventListener(state => {
            if (state.isConnected && user && !isSyncing) {
                performDeltaSync(true).catch(err => console.error('Auto-sync (network) failed:', err));
            }
        });
        return () => unsubscribe();
    }, [user, isSyncing, performDeltaSync]);

    // 60-second polling auto-sync when app is in foreground and user is logged in
    useEffect(() => {
        if (!user) return;

        const appStateSub = AppState.addEventListener('change', nextState => {
            appStateRef.current = nextState;
        });

        const interval = setInterval(() => {
            if (appStateRef.current === 'active' && !isSyncing) {
                performDeltaSync(true).catch(err => console.error('Auto-sync (poll) failed:', err));
            }
        }, 60 * 1000); // every 60 seconds

        return () => {
            appStateSub.remove();
            clearInterval(interval);
        };
    }, [user, isSyncing, performDeltaSync]);

    if (isLoading) {
        return (
            <View style={styles.loading}>
                <ActivityIndicator size="large" color="#3B82F6" />
                <StatusBar style="light" />
            </View>
        );
    }

    return (
        <>
            <StatusBar style="light" />
            <Stack
                screenOptions={{
                    header: () => <MainHeader />,
                    contentStyle: { backgroundColor: '#111827' },
                }}
            />
            <SideMenu />
        </>
    );
}

const styles = StyleSheet.create({
    loading: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#111827',
    },
});
