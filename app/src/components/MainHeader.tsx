import React from 'react';
import {
    View,
    Text,
    TouchableOpacity,
    StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useUIStore } from '../store/uiStore';
import { useSyncStore } from '../store/syncStore';
import { NotificationBell } from './NotificationBell';

export function MainHeader(): React.ReactElement {
    const { toggleSideMenu } = useUIStore();
    const { isSyncing } = useSyncStore();

    return (
        <SafeAreaView style={styles.safeArea}>
            <View style={styles.header}>
                <View style={styles.leftContainer}>
                    <TouchableOpacity
                        style={styles.menuButton}
                        onPress={toggleSideMenu}
                        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    >
                        {/* Custom 2-line icon */}
                        <View style={styles.menuLine} />
                        <View style={[styles.menuLine, { width: 16 }]} />
                    </TouchableOpacity>
                    {isSyncing && <Text style={styles.syncing}>Syncing...</Text>}
                </View>

                {/* Centered Title */}
                <View style={styles.titleContainer} pointerEvents="none">
                    <Text style={styles.title}>Chatbot SAR</Text>
                </View>

                {/* Right Profile / Bell layout */}
                <View style={[styles.rightContainer, { zIndex: 10 }]}>
                    <NotificationBell />
                </View>
            </View>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: {
        backgroundColor: '#000000',
    },
    header: {
        height: 50, // Slightly shorter
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        backgroundColor: '#000000',
        position: 'relative', // For absolute positioning of title
    },
    leftContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        zIndex: 10, // Ensure menu is clickable
    },
    titleContainer: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        justifyContent: 'center',
        alignItems: 'center',
        zIndex: 1, // Behind menu if overlap (though unlikely)
    },
    title: {
        color: '#FFFFFF',
        fontSize: 16,
        fontWeight: '600',
    },
    rightContainer: {
        width: 60,
        alignItems: 'flex-end',
        justifyContent: 'center',
    },
    menuButton: {
        marginRight: 16,
        padding: 4,
        justifyContent: 'center',
    },
    menuLine: {
        width: 24,
        height: 2.5, // Slightly thicker for visibility
        backgroundColor: '#FFFFFF',
        marginBottom: 5,
        borderRadius: 2,
    },
    syncing: {
        marginLeft: 12,
        fontSize: 12,
        color: '#3B82F6',
    },
});
