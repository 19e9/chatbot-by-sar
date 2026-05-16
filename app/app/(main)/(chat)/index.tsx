import React, { useEffect, useState } from 'react';
import {
    View,
    Text,
    FlatList,
    StyleSheet,
    RefreshControl,
    KeyboardAvoidingView,
    Platform,
    TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSearch } from '../../../src/hooks/useSearch';
import { useNetworkStatus } from '../../../src/hooks/useNetworkStatus';
import { useSyncStore } from '../../../src/store/syncStore';
import { OfflineBanner, ChatInput, IncidentCard, IncidentDetailView } from '../../../src/components';
import type { SearchResult } from '../../../src/types';

export default function ChatScreen(): React.ReactElement {
    const { query, results, isSearching, search } = useSearch();
    const { isConnected } = useNetworkStatus();
    const { isSyncing, performDeltaSync, lastSyncAt } = useSyncStore();

    const [isRefreshing, setIsRefreshing] = useState(false);
    const [selectedIncidentId, setSelectedIncidentId] = useState<string | null>(null);

    const handleRefresh = async () => {
        if (!isConnected || isSyncing) return;

        setIsRefreshing(true);

        try {
            await performDeltaSync();
        } catch (error) {
            console.error('Sync failed:', error);
        } finally {
            setIsRefreshing(false);
        }
    };

    const handleIncidentPress = (result: SearchResult) => {
        setSelectedIncidentId(result.incident.id);
    };

    const handleNewSearch = (newQuery: string) => {
        setSelectedIncidentId(null);
        search(newQuery);
    };

    useEffect(() => {
        if (results.length > 0 && !selectedIncidentId && !isSearching) {
            setSelectedIncidentId(results[0].incident.id);
        }
    }, [results, selectedIncidentId, isSearching]);

    const renderEmptyState = () => {
        if (query.trim()) {
            return (
                <View style={styles.emptyState}>
                    <Text style={styles.emptyIcon}>🔍</Text>
                    <Text style={styles.emptyTitle}>No results found</Text>
                    <Text style={styles.emptySubtitle}>
                        Try different keywords or check your spelling
                    </Text>
                </View>
            );
        }

        return (
            <View style={styles.welcomeContainer}>
                <View style={styles.logoContainer}>
                    <Text style={styles.logoText}>⚡</Text>
                </View>
                <Text style={styles.welcomeTitle}>Assist</Text>
                {lastSyncAt && (
                    <Text style={styles.syncInfo}>
                        Updated: {new Date(lastSyncAt).toLocaleDateString()}
                    </Text>
                )}
            </View>
        );
    };

    return (
        <SafeAreaView style={styles.safeArea} edges={['left', 'right', 'bottom']}>
            <KeyboardAvoidingView
                style={styles.container}
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            >
                <OfflineBanner />

                <View style={styles.contentContainer}>
                    {isSearching ? (
                        <View style={styles.typingContainer}>
                            <Text style={styles.typingText}>Thinking...</Text>
                        </View>
                    ) : selectedIncidentId ? (
                        <FlatList
                            style={styles.list}
                            data={[selectedIncidentId]}
                            keyExtractor={(item) => item}
                            renderItem={({ item }) => (
                                <View style={styles.conversationItem}>
                                    <View style={styles.userBubble}>
                                        <Text style={styles.userBubbleText}>{query}</Text>
                                    </View>

                                    <View style={styles.aiResponseContainer}>
                                        <IncidentDetailView incidentId={item} />
                                    </View>

                                    <TouchableOpacity
                                        style={styles.backButton}
                                        onPress={() => setSelectedIncidentId(null)}
                                    >
                                        <Text style={styles.backButtonText}>← Search Results</Text>
                                    </TouchableOpacity>
                                </View>
                            )}
                            contentContainerStyle={styles.listContent}
                            keyboardShouldPersistTaps="handled"
                        />
                    ) : !query.trim() || results.length === 0 ? (
                        renderEmptyState()
                    ) : (
                        <FlatList<SearchResult>
                            style={styles.list}
                            data={results}
                            keyExtractor={(item) => item.incident.id}
                            renderItem={({ item }) => (
                                <IncidentCard result={item} onPress={() => handleIncidentPress(item)} />
                            )}
                            contentContainerStyle={styles.listContent}
                            keyboardShouldPersistTaps="handled"
                            refreshControl={
                                <RefreshControl
                                    refreshing={isRefreshing}
                                    onRefresh={handleRefresh}
                                    tintColor="#3B82F6"
                                    colors={['#3B82F6']}
                                    enabled={isConnected}
                                />
                            }
                        />
                    )}
                </View>

                <ChatInput
                    onSubmit={handleNewSearch}
                    isLoading={isSearching}
                    placeholder="Ask anything..."
                />
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
        backgroundColor: '#000000',
    },
    container: {
        flex: 1,
        backgroundColor: '#000000',
    },
    contentContainer: {
        flex: 1,
    },
    list: {
        flex: 1,
    },
    listContent: {
        flexGrow: 1,
        paddingVertical: 8,
        paddingBottom: 16,
    },
    welcomeContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        paddingBottom: 0,
    },
    logoContainer: {
        width: 64,
        height: 64,
        borderRadius: 32,
        backgroundColor: '#1F2937',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 16,
    },
    logoText: {
        fontSize: 32,
    },
    welcomeTitle: {
        fontSize: 24,
        fontWeight: 'bold',
        color: '#FFFFFF',
        marginBottom: 8,
    },
    syncInfo: {
        fontSize: 12,
        color: '#6B7280',
    },
    emptyState: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 32,
        paddingBottom: 0,
    },
    emptyIcon: {
        fontSize: 48,
        marginBottom: 16,
    },
    emptyTitle: {
        fontSize: 20,
        fontWeight: '600',
        color: '#FFFFFF',
        marginBottom: 8,
        textAlign: 'center',
    },
    emptySubtitle: {
        fontSize: 14,
        color: '#9CA3AF',
        textAlign: 'center',
        lineHeight: 20,
    },
    conversationItem: {
        paddingBottom: 20,
    },
    aiResponseContainer: {},
    typingContainer: {
        flex: 1,
        padding: 20,
    },
    typingText: {
        color: '#3B82F6',
        fontSize: 16,
        fontStyle: 'italic',
    },
    userBubble: {
        alignSelf: 'flex-end',
        backgroundColor: '#2563EB',
        borderRadius: 20,
        paddingHorizontal: 16,
        paddingVertical: 10,
        marginHorizontal: 16,
        marginBottom: 8,
        maxWidth: '80%',
    },
    userBubbleText: {
        color: '#FFFFFF',
        fontSize: 16,
    },
    backButton: {
        padding: 16,
        alignItems: 'center',
    },
    backButtonText: {
        color: '#3B82F6',
        fontSize: 14,
        fontWeight: '600',
    },
});
