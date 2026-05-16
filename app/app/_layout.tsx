import React, { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import * as Notifications from 'expo-notifications';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { initializeDatabase } from '../src/db/database';
import { useAuthStore } from '../src/store/authStore';
import { useSyncStore } from '../src/store/syncStore';

export default function RootLayout(): React.ReactElement {
    const { isLoading, loadUser } = useAuthStore();
    const { loadLastSyncTime } = useSyncStore();

    useEffect(() => {
        async function init() {
            // Initialize database
            await initializeDatabase();

            // Load user and sync time
            await loadUser();
            await loadLastSyncTime();
        }

        init();
    }, [loadUser, loadLastSyncTime]);

    useEffect(() => {
        // Handle when a user taps a push notification from outside the app
        const subscription = Notifications.addNotificationResponseReceivedListener(response => {
            // Because our bell is built into a modal on top of screens, routing is complex
            // A dedicated screen like /notifications would be ideal.
            // For now, logging will serve as confirmation the click is handled
            console.log('User tapped push notification:', response.notification.request.content);
        });

        return () => subscription.remove();
    }, []);

    return (
        <SafeAreaProvider>
            {isLoading ? (
                <View style={styles.loading}>
                    <ActivityIndicator size="large" color="#3B82F6" />
                    <StatusBar style="light" />
                </View>
            ) : (
                <>
                    <StatusBar style="light" />
                    <Stack
                        screenOptions={{
                            headerStyle: { backgroundColor: '#1F2937' },
                            headerTintColor: '#FFFFFF',
                            headerTitleStyle: { fontWeight: '600' },
                            contentStyle: { backgroundColor: '#111827' },
                            headerShown: false,
                        }}
                    />
                </>
            )}
        </SafeAreaProvider>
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
