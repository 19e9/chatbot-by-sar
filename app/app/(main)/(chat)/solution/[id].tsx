import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, ActivityIndicator, Image, useWindowDimensions, TouchableOpacity, Linking } from 'react-native';
import { useLocalSearchParams, Stack } from 'expo-router';
import * as FileSystem from 'expo-file-system';
import { getDatabase } from '../../../../src/db/database';
import { API_BASE_URL } from '../../../../src/services/api';
import type { Solution, SolutionImage, SolutionAttachment } from '../../../../src/types';

const DIFFICULTY_COLORS: Record<string, string> = { easy: '#10B981', medium: '#F59E0B', hard: '#EF4444' };

/** Convert relative /uploads/... path to full URL */
function resolveUrl(url: string): string {
    if (!url) return url;
    if (url.startsWith('http://') || url.startsWith('https://')) return url;
    return `${API_BASE_URL}${url}`;
}

export default function SolutionDetailScreen(): React.ReactElement {
    const { id } = useLocalSearchParams<{ id: string }>();
    const { width } = useWindowDimensions();
    const [solution, setSolution] = useState<Solution | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        async function load() {
            if (!id) return;
            try {
                const db = await getDatabase();
                const result = await db.getFirstAsync<any>('SELECT * FROM solutions WHERE id = ?', [id]);
                if (result) {
                    setSolution({
                        id: result.id, orgId: result.org_id, incidentId: result.incident_id,
                        title: result.title, content: result.content,
                        images: JSON.parse(result.images || '[]'),
                        attachments: JSON.parse(result.attachments || '[]'),
                        estimatedTime: result.estimated_time,
                        difficulty: result.difficulty as Solution['difficulty'],
                        toolsRequired: JSON.parse(result.tools_required || '[]'),
                        isActive: result.is_active === 1, version: result.version,
                        updatedAt: result.updated_at, deletedAt: result.deleted_at,
                    });
                }
            } catch (error) { console.error('Failed to load solution:', error); }
            finally { setIsLoading(false); }
        }
        load();
    }, [id]);

    if (isLoading) return (<><Stack.Screen options={{ title: 'Loading...' }} /><View style={styles.loadingContainer}><ActivityIndicator size="large" color="#3B82F6" /></View></>);
    if (!solution) return (<><Stack.Screen options={{ title: 'Not Found' }} /><View style={styles.errorContainer}><Text style={styles.errorText}>Solution not found</Text></View></>);

    const imageWidth = width - 32;
    return (
        <><Stack.Screen options={{ title: 'Solution' }} />
            <ScrollView style={styles.container} contentContainerStyle={styles.content}>
                <View style={styles.header}>
                    <Text style={styles.title}>{solution.title}</Text>
                    <View style={styles.metaRow}>
                        <View style={[styles.difficultyBadge, { backgroundColor: DIFFICULTY_COLORS[solution.difficulty] || '#6B7280' }]}>
                            <Text style={styles.difficultyText}>{solution.difficulty}</Text>
                        </View>
                        {solution.estimatedTime && <Text style={styles.metaText}>⏱️ {solution.estimatedTime} min</Text>}
                    </View>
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
                        {solution.images.map((img, i) => (
                            <SolImg key={i} image={{ ...img, url: resolveUrl(img.url) }} width={imageWidth} solutionId={solution.id} />
                        ))}
                    </View>
                )}
                {solution.attachments && solution.attachments.length > 0 && (
                    <View style={styles.section}>
                        <Text style={styles.sectionTitle}>📎 Attachments ({solution.attachments.length})</Text>
                        {solution.attachments.map((att, i) => (
                            <AttachmentItem key={i} attachment={att} />
                        ))}
                    </View>
                )}
            </ScrollView>
        </>
    );
}

function AttachmentItem({ attachment }: { attachment: SolutionAttachment }) {
    const { width } = useWindowDimensions();
    const fullUrl = resolveUrl(attachment.url);
    const isImage = attachment.type === 'image' || attachment.mimeType?.startsWith('image/');
    const isPdf = attachment.type === 'pdf' || attachment.mimeType === 'application/pdf';
    const imgWidth = width - 32;

    if (isImage) {
        return (
            <View style={attS.imageContainer}>
                <Image
                    source={{ uri: fullUrl }}
                    style={[attS.image, { width: imgWidth, height: imgWidth * 0.6 }]}
                    resizeMode="contain"
                />
                <Text style={attS.filename}>{attachment.filename}</Text>
            </View>
        );
    }

    return (
        <TouchableOpacity style={attS.fileRow} onPress={() => Linking.openURL(fullUrl)}>
            <View style={[attS.fileIcon, isPdf ? attS.pdfIcon : attS.docIcon]}>
                <Text style={attS.fileIconText}>{isPdf ? '📄' : '📎'}</Text>
            </View>
            <View style={attS.fileInfo}>
                <Text style={attS.filename} numberOfLines={1}>{attachment.filename}</Text>
                <Text style={attS.fileMeta}>{attachment.size ? `${(attachment.size / 1024).toFixed(0)} KB` : ''} • Tap to open</Text>
            </View>
        </TouchableOpacity>
    );
}

function SolImg({ image, width, solutionId }: { image: SolutionImage; width: number; solutionId: string }) {
    const [localUri, setLocalUri] = useState<string | null>(null);
    const [error, setError] = useState(false);
    useEffect(() => {
        (async () => {
            const dir = `${FileSystem.documentDirectory}images/`;
            let h = 0; for (let i = 0; i < image.url.length; i++) { h = (h << 5) - h + image.url.charCodeAt(i); h &= h; }
            const path = `${dir}${solutionId}_${image.order}_${Math.abs(h).toString(16)}.jpg`;
            const info = await FileSystem.getInfoAsync(path);
            if (info.exists) setLocalUri(path);
        })();
    }, [image, solutionId]);
    if (error) return <View style={[imgS.placeholder, { width, height: width * 0.6 }]}><Text style={imgS.placeholderText}>📷 Image not available offline</Text></View>;
    return <View style={imgS.container}><Image source={{ uri: localUri || image.url }} style={[imgS.image, { width, height: width * 0.6 }]} resizeMode="contain" onError={() => setError(true)} />{image.caption && <Text style={imgS.caption}>{image.caption}</Text>}</View>;
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#111827' }, content: { padding: 16, paddingBottom: 32 },
    loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#111827' },
    errorContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#111827' },
    errorText: { color: '#EF4444', fontSize: 16 },
    header: { marginBottom: 24 }, title: { fontSize: 24, fontWeight: '700', color: '#FFFFFF', marginBottom: 12 },
    metaRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
    difficultyBadge: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 6 },
    difficultyText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600', textTransform: 'capitalize' },
    metaText: { color: '#9CA3AF', fontSize: 14 },
    section: { marginBottom: 24 }, sectionTitle: { fontSize: 18, fontWeight: '600', color: '#FFFFFF', marginBottom: 12 },
    toolsList: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    toolBadge: { backgroundColor: '#374151', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8 },
    toolText: { color: '#D1D5DB', fontSize: 14 }, contentText: { color: '#D1D5DB', fontSize: 15, lineHeight: 24 },
});
const imgS = StyleSheet.create({
    container: { marginBottom: 16 }, image: { borderRadius: 8, backgroundColor: '#374151' },
    placeholder: { borderRadius: 8, backgroundColor: '#374151', justifyContent: 'center', alignItems: 'center', marginBottom: 16 },
    placeholderText: { color: '#6B7280', fontSize: 14 }, caption: { color: '#9CA3AF', fontSize: 13, marginTop: 8, fontStyle: 'italic' },
});
const attS = StyleSheet.create({
    imageContainer: { marginBottom: 16 },
    image: { borderRadius: 8, backgroundColor: '#374151' },
    fileRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#1F2937', borderRadius: 10, padding: 12, marginBottom: 10, borderWidth: 1, borderColor: '#374151' },
    fileIcon: { width: 44, height: 44, borderRadius: 8, justifyContent: 'center', alignItems: 'center', marginRight: 12 },
    pdfIcon: { backgroundColor: '#7F1D1D' },
    docIcon: { backgroundColor: '#1E3A5F' },
    fileIconText: { fontSize: 22 },
    fileInfo: { flex: 1 },
    filename: { color: '#E5E7EB', fontSize: 14, fontWeight: '600', marginBottom: 2 },
    fileMeta: { color: '#6B7280', fontSize: 12 },
});
