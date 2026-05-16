import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useNetworkStatus } from '../hooks/useNetworkStatus';

export function OfflineBanner(): React.ReactElement | null {
    const { isConnected, isInternetReachable } = useNetworkStatus();

    const isOffline = !isConnected || isInternetReachable === false;

    if (!isOffline) return null;

    return (
        <View style={styles.container}>
            <Text style={styles.text}>📡 Offline Mode - Search works locally</Text>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        backgroundColor: '#F59E0B',
        paddingVertical: 8,
        paddingHorizontal: 16,
        alignItems: 'center',
    },
    text: {
        color: '#1F2937',
        fontSize: 13,
        fontWeight: '600',
    },
});
