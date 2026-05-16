import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, ActivityIndicator, Image, useWindowDimensions } from 'react-native';
import { useLocalSearchParams, Stack } from 'expo-router';
import * as FileSystem from 'expo-file-system';
import { getIncidentById, getSolutionsByIncidentId } from '../../../../src/db/queries';
import { analytics } from '../../../../src/services/api';
import type { Incident, Solution, SolutionImage } from '../../../../src/types';

const PRIORITY_COLORS: Record<string, string> = {
    low: '#10B981', medium: '#3B82F6', high: '#F59E0B', urgent: '#EF4444', emergency: '#b40000ff',
};
const DIFFICULTY_COLORS: Record<string, string> = {
    easy: '#10B981', medium: '#F59E0B', hard: '#EF4444',
};

export default function IncidentDetailScreen(): React.ReactElement {
    const { id } = useLocalSearchParams<{ id: string }>();
    const { width } = useWindowDimensions();
    const [incident, setIncident] = useState<Incident | null>(null);
    const [solution, setSolution] = useState<Solution | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const imageWidth = width - 32;

    useEffect(() => {
        async function load() {
            if (!id) return;
            try {
                const incidentData = await getIncidentById(id);
                const solutionsData = await getSolutionsByIncidentId(id);
                setIncident(incidentData);
                setSolution(solutionsData.length > 0 ? solutionsData[0] : null);
            } catch (error) {
                console.error('Failed to load incident:', error);
            } finally {
                setIsLoading(false);
            }
        }
        load();
    }, [id]);

    if (isLoading) {
        return (<><Stack.Screen options={{ title: 'Loading...' }} /><View style={styles.loadingContainer}><ActivityIndicator size="large" color="#3B82F6" /></View></>);
    }
    if (!incident) {
        return (<><Stack.Screen options={{ title: 'Not Found' }} /><View style={styles.errorContainer}><Text style={styles.errorText}>Incident not found</Text></View></>);
    }

    return (
        <><Stack.Screen options={{ title: 'Incident Details' }} />
            <ScrollView style={styles.container} contentContainerStyle={styles.content}>
                <View style={[styles.priorityBadge, { backgroundColor: PRIORITY_COLORS[incident.priority] || '#6B7280' }]}>
                    <Text style={styles.priorityText}>{incident.priority.toUpperCase()}</Text>
                </View>
                <Text style={styles.title}>{incident.title}</Text>
                {incident.description && <Text style={styles.description}>{incident.description}</Text>}
                {incident.symptoms.length > 0 && (
                    <View style={styles.section}>
                        <Text style={styles.sectionTitle}>Common Symptoms</Text>
                        {incident.symptoms.map((s, i) => (
                            <View key={i} style={styles.symptomItem}><Text style={styles.bulletPoint}>•</Text><Text style={styles.symptomText}>{s}</Text></View>
                        ))}
                    </View>
                )}
                {incident.keywords.length > 0 && (
                    <View style={styles.section}>
                        <Text style={styles.sectionTitle}>Related Keywords</Text>
                        <View style={styles.keywordsContainer}>
                            {incident.keywords.map((k, i) => (<View key={i} style={styles.keywordBadge}><Text style={styles.keywordText}>{k}</Text></View>))}
                        </View>
                    </View>
                )}
                <View style={styles.divider} />
                <Text style={styles.mainSectionTitle}>Suggested Solution</Text>
                {solution ? (
                    <View>
                        <View style={styles.metaRow}>
                            <View style={[styles.difficultyBadge, { backgroundColor: DIFFICULTY_COLORS[solution.difficulty] || '#6B7280' }]}>
                                <Text style={styles.difficultyText}>{solution.difficulty}</Text>
                            </View>
                            {solution.estimatedTime && <Text style={styles.metaText}>⏱️ {solution.estimatedTime} min</Text>}
                        </View>
                        {solution.toolsRequired.length > 0 && (
                            <View style={styles.section}>
                                <Text style={styles.sectionTitle}>🔧 Tools Required</Text>
                                <View style={styles.toolsList}>{solution.toolsRequired.map((t, i) => (<View key={i} style={styles.toolBadge}><Text style={styles.toolText}>{t}</Text></View>))}</View>
                            </View>
                        )}
                        <View style={styles.section}>
                            <Text style={styles.sectionTitle}>📋 Instructions</Text>
                            <Text style={styles.contentText}>{solution.content}</Text>
                        </View>
                        {solution.images.length > 0 && (
                            <View style={styles.section}>
                                <Text style={styles.sectionTitle}>🖼️ Images ({solution.images.length})</Text>
                                {solution.images.map((img, i) => (<SolutionImageView key={i} image={img} width={imageWidth} solutionId={solution.id} />))}
                            </View>
                        )}
                    </View>
                ) : (<Text style={styles.noSolutions}>No solution available yet.</Text>)}
            </ScrollView>
        </>
    );
}

function SolutionImageView({ image, width, solutionId }: { image: SolutionImage; width: number; solutionId: string }): React.ReactElement {
    const [localUri, setLocalUri] = useState<string | null>(null);
    const [error, setError] = useState(false);
    useEffect(() => {
        async function check() {
            const dir = `${FileSystem.documentDirectory || ''}images/`;
            const filename = `${solutionId}_${image.order}_${hashUrl(image.url)}.jpg`;
            if (FileSystem.documentDirectory) {
                const info = await FileSystem.getInfoAsync(`${dir}${filename}`);
                if (info.exists) setLocalUri(`${dir}${filename}`);
            }
        }
        check();
    }, [image, solutionId]);
    if (error) return (<View style={[imgStyles.placeholder, { width, height: width * 0.6 }]}><Text style={imgStyles.placeholderText}>📷 Image not available offline</Text></View>);
    return (<View style={imgStyles.container}><Image source={{ uri: localUri || image.url }} style={[imgStyles.image, { width, height: width * 0.6 }]} resizeMode="contain" onError={() => setError(true)} />{image.caption && <Text style={imgStyles.caption}>{image.caption}</Text>}</View>);
}

function hashUrl(url: string): string {
    let hash = 0;
    for (let i = 0; i < url.length; i++) { const c = url.charCodeAt(i); hash = (hash << 5) - hash + c; hash = hash & hash; }
    return Math.abs(hash).toString(16);
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#111827' },
    content: { padding: 16, paddingBottom: 32 },
    loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#111827' },
    errorContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#111827' },
    errorText: { color: '#EF4444', fontSize: 16 },
    priorityBadge: { alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 6, marginBottom: 12 },
    priorityText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
    title: { fontSize: 24, fontWeight: '700', color: '#FFFFFF', marginBottom: 12 },
    description: { fontSize: 16, color: '#D1D5DB', lineHeight: 24, marginBottom: 24 },
    section: { marginBottom: 24 },
    sectionTitle: { fontSize: 18, fontWeight: '600', color: '#FFFFFF', marginBottom: 12 },
    symptomItem: { flexDirection: 'row', marginBottom: 8 },
    bulletPoint: { color: '#3B82F6', fontSize: 16, marginRight: 8, marginTop: 2 },
    symptomText: { flex: 1, color: '#D1D5DB', fontSize: 15, lineHeight: 22 },
    keywordsContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    keywordBadge: { backgroundColor: '#374151', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16 },
    keywordText: { color: '#D1D5DB', fontSize: 13 },
    divider: { height: 1, backgroundColor: '#374151', marginVertical: 24 },
    mainSectionTitle: { fontSize: 22, fontWeight: '700', color: '#3B82F6', marginBottom: 20 },
    noSolutions: { color: '#6B7280', fontSize: 14, fontStyle: 'italic' },
    metaRow: { flexDirection: 'row', alignItems: 'center', gap: 16, marginBottom: 24 },
    difficultyBadge: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 6 },
    difficultyText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600', textTransform: 'capitalize' },
    metaText: { color: '#9CA3AF', fontSize: 14 },
    toolsList: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    toolBadge: { backgroundColor: '#374151', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8 },
    toolText: { color: '#D1D5DB', fontSize: 14 },
    contentText: { color: '#D1D5DB', fontSize: 15, lineHeight: 24 },
});

const imgStyles = StyleSheet.create({
    container: { marginBottom: 16 },
    image: { borderRadius: 8, backgroundColor: '#374151' },
    placeholder: { borderRadius: 8, backgroundColor: '#374151', justifyContent: 'center', alignItems: 'center', marginBottom: 16 },
    placeholderText: { color: '#6B7280', fontSize: 14 },
    caption: { color: '#9CA3AF', fontSize: 13, marginTop: 8, fontStyle: 'italic' },
});
