import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ActivityIndicator, Image, useWindowDimensions, TouchableOpacity, Modal, Pressable, SafeAreaView } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import { getIncidentById, getSolutionsByIncidentId } from '../db/queries';
import type { Incident, Solution, SolutionImage } from '../types';
import * as Sharing from 'expo-sharing';
import { WebView } from 'react-native-webview';
import { API_BASE_URL } from '../services/api';

const PRIORITY_COLORS: Record<string, string> = {
    low: '#10B981',
    medium: '#3B82F6',
    high: '#F59E0B',
};

const DIFFICULTY_COLORS: Record<string, string> = {
    easy: '#10B981',
    medium: '#F59E0B',
    hard: '#EF4444',
};

const IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp', '.svg'];
const PDF_EXTENSIONS = ['.pdf'];

function isImageFile(filename: string): boolean {
    const lower = filename.toLowerCase();
    return IMAGE_EXTENSIONS.some(ext => lower.endsWith(ext));
}

function isPdfFile(filename: string): boolean {
    const lower = filename.toLowerCase();
    return PDF_EXTENSIONS.some(ext => lower.endsWith(ext));
}

interface IncidentDetailViewProps {
    incidentId: string;
}

export function IncidentDetailView({ incidentId }: IncidentDetailViewProps): React.ReactElement {
    const { width } = useWindowDimensions();
    const [incident, setIncident] = useState<Incident | null>(null);
    const [solution, setSolution] = useState<Solution | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [displayedContent, setDisplayedContent] = useState('');
    const [isTyping, setIsTyping] = useState(false);

    const imageWidth = width - 48;

    useEffect(() => {
        async function load() {
            if (!incidentId) return;
            try {
                const incidentData = await getIncidentById(incidentId);
                const solutionsData = await getSolutionsByIncidentId(incidentId);
                setIncident(incidentData);
                const sol = solutionsData.length > 0 ? solutionsData[0] : null;
                setSolution(sol);

                if (sol) {
                    setIsTyping(true);
                    typeEffect(sol.content);
                }
            } catch (error) {
                console.error('Failed to load incident details:', error);
            } finally {
                setIsLoading(false);
            }
        }
        load();
    }, [incidentId]);

    const typeEffect = (text: string) => {
        let index = 0;
        setDisplayedContent('');
        const interval = setInterval(() => {
            if (index < text.length) {
                const char = text.charAt(index);
                index++;
                setDisplayedContent((prev) => prev + char);
            } else {
                clearInterval(interval);
                setIsTyping(false);
            }
        }, 15);
        return () => clearInterval(interval);
    };

    if (isLoading) {
        return (
            <View style={styles.loadingContainer}>
                <ActivityIndicator size="small" color="#3B82F6" />
            </View>
        );
    }

    if (!incident) return <Text style={styles.errorText}>Incident not found</Text>;

    return (
        <View style={styles.container}>
            {/* Title */}
            <Text style={styles.title}>{incident.title}</Text>

            {/* Description */}
            {incident.description && (
                <Text style={styles.description}>{incident.description}</Text>
            )}

            <View style={styles.divider} />

            {/* Solution Section */}
            {solution ? (
                <View>
                    <Text style={styles.solutionTitle}>Suggested Solution</Text>

                    {/* Content with Typing Animation */}
                    <View style={styles.instructionSection}>
                        <Text style={styles.instructionTitle}>Instructions</Text>
                        <Text style={styles.contentText}>
                            {displayedContent}
                            {isTyping && <Text style={styles.cursor}>|</Text>}
                        </Text>
                    </View>

                    {/* Tools Required */}
                    {!isTyping && solution.toolsRequired && solution.toolsRequired.length > 0 && (
                        <View style={styles.section}>
                            <Text style={styles.sectionTitle}>🛠️ Tools Required</Text>
                            {solution.toolsRequired.map((tool, index) => (
                                <View key={index} style={styles.bulletItem}>
                                    <Text style={styles.bulletPoint}>•</Text>
                                    <Text style={styles.bulletText}>{tool}</Text>
                                </View>
                            ))}
                        </View>
                    )}

                    {/* Images */}
                    {!isTyping && solution.images.length > 0 && (
                        <View style={styles.imageSection}>
                            {solution.images.map((image, i) => (
                                <SolutionImageView
                                    key={i}
                                    image={image}
                                    width={imageWidth}
                                    solutionId={solution.id}
                                />
                            ))}
                        </View>
                    )}
                </View>
            ) : (
                <Text style={styles.metaText}>No solution available yet.</Text>
            )}

            {/* Attachments Section */}
            {solution && solution.attachments && solution.attachments.length > 0 && (
                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>📎 Attachments</Text>
                    {solution.attachments.map((attachment, index) => (
                        <AttachmentItem key={index} attachment={attachment} solutionId={solution.id} imageWidth={imageWidth} />
                    ))}
                </View>
            )}
        </View>
    );
}

function AttachmentItem({ attachment, solutionId, imageWidth }: { attachment: import('../types').SolutionAttachment, solutionId: string, imageWidth: number }) {
    const [localPath, setLocalPath] = useState<string | null>(null);
    const [previewVisible, setPreviewVisible] = useState(false);
    const isImage = isImageFile(attachment.filename);
    const isPdf = isPdfFile(attachment.filename);

    // Resolve local path on mount 
    useEffect(() => {
        async function resolve() {
            try {
                const docDir = FileSystem.documentDirectory;
                if (!docDir) return;
                const filename = `${solutionId}_${attachment.id}_${attachment.filename}`;
                const path = `${docDir}documents/${filename}`;
                const info = await FileSystem.getInfoAsync(path);
                if (info.exists) {
                    setLocalPath(path);
                }
            } catch (e) {
                console.error('Error resolving attachment path:', e);
            }
        }
        resolve();
    }, [attachment, solutionId]);

    const handlePress = async () => {
        try {
            // If it's an image or PDF, show preview modal
            if (isImage || isPdf) {
                setPreviewVisible(true);
                return;
            }

            // For other files: use system share (opens with appropriate app)
            if (localPath) {
                if (await Sharing.isAvailableAsync()) {
                    await Sharing.shareAsync(localPath);
                    return;
                }
            }
        } catch (error) {
            console.error('Error opening attachment:', error);
        }
    };

    const imageUri = localPath || toDisplayUrl(attachment.url);

    // If it's an image, render inline + fullscreen preview
    if (isImage) {
        return (
            <View>
                <TouchableOpacity onPress={handlePress}>
                    <Image
                        source={{ uri: imageUri }}
                        style={[styles.attachmentImage, { width: imageWidth, height: imageWidth * 0.6 }]}
                        resizeMode="cover"
                    />
                    <Text style={styles.attachmentMeta}>{attachment.filename} — Tap to preview</Text>
                </TouchableOpacity>

                {/* Fullscreen Image Preview Modal */}
                <Modal visible={previewVisible} transparent animationType="fade">
                    <Pressable style={styles.modalOverlay} onPress={() => setPreviewVisible(false)}>
                        <Image
                            source={{ uri: imageUri }}
                            style={styles.modalImage}
                            resizeMode="contain"
                        />
                        <Text style={styles.modalClose}>Tap anywhere to close</Text>
                    </Pressable>
                </Modal>
            </View>
        );
    }

    // PDF card + WebView preview modal
    if (isPdf) {
        return (
            <View>
                <TouchableOpacity style={styles.attachmentCard} onPress={handlePress}>
                    <View style={styles.attachmentIconContainer}>
                        <Text style={styles.attachmentIcon}>📋</Text>
                    </View>
                    <View style={styles.attachmentDetails}>
                        <Text style={styles.attachmentName} numberOfLines={1}>
                            {attachment.filename}
                        </Text>
                        <Text style={styles.attachmentMeta}>
                            Tap to view PDF
                        </Text>
                    </View>
                </TouchableOpacity>

                {/* In-App PDF Viewer Modal */}
                <Modal visible={previewVisible} animationType="slide" presentationStyle="fullScreen">
                    <SafeAreaView style={styles.pdfModalContainer}>
                        <View style={styles.pdfModalHeader}>
                            <Text style={styles.pdfModalTitle} numberOfLines={1}>{attachment.filename}</Text>
                            <View style={{ flexDirection: 'row', gap: 8 }}>
                                {localPath && (
                                    <TouchableOpacity
                                        onPress={async () => {
                                            if (await Sharing.isAvailableAsync()) {
                                                await Sharing.shareAsync(localPath);
                                            }
                                        }}
                                        style={[styles.pdfCloseButton, { backgroundColor: '#2563EB' }]}
                                    >
                                        <Text style={[styles.pdfCloseText, { color: '#FFFFFF' }]}>Share</Text>
                                    </TouchableOpacity>
                                )}
                                <TouchableOpacity onPress={() => setPreviewVisible(false)} style={styles.pdfCloseButton}>
                                    <Text style={styles.pdfCloseText}>✕ Close</Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                        {localPath ? (
                            <WebView
                                source={{ uri: localPath }}
                                style={styles.pdfWebView}
                                originWhitelist={['*']}
                                allowFileAccess={true}
                                allowFileAccessFromFileURLs={true}
                                allowUniversalAccessFromFileURLs={true}
                                onError={(syntheticEvent) => {
                                    console.error('WebView error:', syntheticEvent.nativeEvent);
                                }}
                                renderError={(errorDomain, errorCode, errorDesc) => (
                                    <View style={styles.pdfErrorContainer}>
                                        <Text style={styles.pdfErrorIcon}>📄</Text>
                                        <Text style={styles.pdfErrorTitle}>Cannot preview this file</Text>
                                        <Text style={styles.pdfErrorDesc}>{errorDesc || 'Use the Share button to open with another app.'}</Text>
                                    </View>
                                )}
                            />
                        ) : (
                            <View style={styles.pdfErrorContainer}>
                                <Text style={styles.pdfErrorIcon}>📥</Text>
                                <Text style={styles.pdfErrorTitle}>File not available offline</Text>
                                <Text style={styles.pdfErrorDesc}>Connect to the internet and sync to download this file.</Text>
                            </View>
                        )}
                    </SafeAreaView>
                </Modal>
            </View>
        );
    }

    // Non-image/non-PDF: show as card with share
    return (
        <TouchableOpacity style={styles.attachmentCard} onPress={handlePress}>
            <View style={styles.attachmentIconContainer}>
                <Text style={styles.attachmentIcon}>📄</Text>
            </View>
            <View style={styles.attachmentDetails}>
                <Text style={styles.attachmentName} numberOfLines={1}>
                    {attachment.filename}
                </Text>
                <Text style={styles.attachmentMeta}>
                    Tap to open
                </Text>
            </View>
        </TouchableOpacity>
    );
}

function SolutionImageView({ image, width, solutionId }: { image: SolutionImage, width: number, solutionId: string }) {
    const [localUri, setLocalUri] = useState<string | null>(null);
    const [error, setError] = useState(false);

    useEffect(() => {
        async function checkLocal() {
            const docDir = FileSystem.documentDirectory;
            if (!docDir) return;
            const filename = `${solutionId}_${image.order}_${hashUrl(image.url)}.jpg`;
            const localPath = `${docDir}images/${filename}`;
            const info = await FileSystem.getInfoAsync(localPath);
            if (info.exists) setLocalUri(localPath);
        }
        checkLocal();
    }, [image, solutionId]);

    if (error) return null;

    return (
        <View style={styles.imageWrapper}>
            <Image
                source={{ uri: localUri || toDisplayUrl(image.url) }}
                style={[styles.solutionImage, { width, height: width * 0.6 }]}
                resizeMode="cover"
                onError={() => setError(true)}
            />
            {image.caption && <Text style={styles.caption}>{image.caption}</Text>}
        </View>
    );
}

function toDisplayUrl(url: string): string {
    if (!url) return url;
    if (url.startsWith('/')) return `${API_BASE_URL}${url}`;
    if (url.startsWith('http://localhost') || url.startsWith('https://localhost')) {
        try {
            const parsed = new URL(url);
            return `${API_BASE_URL}${parsed.pathname}`;
        } catch { return url; }
    }
    return url;
}

function hashUrl(url: string): string {
    let hash = 0;
    for (let i = 0; i < url.length; i++) {
        hash = (hash << 5) - hash + url.charCodeAt(i);
        hash = hash & hash;
    }
    return Math.abs(hash).toString(16);
}

const styles = StyleSheet.create({
    container: {
        backgroundColor: 'transparent',
        paddingHorizontal: 20,
        paddingVertical: 10,
        marginVertical: 4,
    },
    loadingContainer: {
        padding: 40,
        alignItems: 'center',
    },
    errorText: {
        color: '#EF4444',
        textAlign: 'center',
        padding: 20,
    },
    title: {
        fontSize: 20,
        fontWeight: '700',
        color: '#FFFFFF',
        marginBottom: 8,
    },
    description: {
        fontSize: 15,
        color: '#A1A1AA',
        lineHeight: 22,
        marginBottom: 16,
    },
    divider: {
        height: 1,
        backgroundColor: '#2C2C2E',
        marginBottom: 16,
    },
    solutionTitle: {
        fontSize: 18,
        fontWeight: '600',
        color: '#3B82F6',
        marginBottom: 12,
    },
    metaRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        marginBottom: 16,
    },
    badge: {
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 6,
    },
    badgeText: {
        color: '#FFFFFF',
        fontSize: 10,
        fontWeight: 'bold',
    },
    metaText: {
        color: '#71717A',
        fontSize: 13,
    },
    instructionSection: {
        marginBottom: 16,
    },
    instructionTitle: {
        fontSize: 14,
        fontWeight: '600',
        color: '#FFFFFF',
        marginBottom: 6,
    },
    contentText: {
        fontSize: 15,
        color: '#D1D5DB',
        lineHeight: 24,
    },
    cursor: {
        color: '#3B82F6',
        fontSize: 18,
        fontWeight: 'bold',
    },
    imageSection: {
        marginTop: 10,
    },
    imageWrapper: {
        marginBottom: 12,
    },
    solutionImage: {
        borderRadius: 12,
        backgroundColor: '#27272A',
    },
    caption: {
        color: '#71717A',
        fontSize: 12,
        marginTop: 6,
        textAlign: 'center',
        fontStyle: 'italic',
    },
    section: {
        marginBottom: 16,
        backgroundColor: '#18181B',
        padding: 12,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#27272A',
    },
    sectionTitle: {
        fontSize: 14,
        fontWeight: 'bold',
        color: '#E4E4E7',
        marginBottom: 8,
    },
    bulletItem: {
        flexDirection: 'row',
        marginBottom: 4,
        paddingRight: 8,
    },
    bulletPoint: {
        color: '#3B82F6',
        fontSize: 14,
        marginRight: 8,
        marginTop: 1,
    },
    bulletText: {
        color: '#D1D5DB',
        fontSize: 14,
        lineHeight: 20,
        flex: 1,
    },
    attachmentCard: {
        backgroundColor: '#1F2937',
        borderRadius: 8,
        padding: 12,
        marginBottom: 8,
        flexDirection: 'row',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#374151',
    },
    attachmentIconContainer: {
        width: 40,
        height: 40,
        borderRadius: 8,
        backgroundColor: '#374151',
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 12,
    },
    attachmentIcon: {
        fontSize: 20,
    },
    attachmentDetails: {
        flex: 1,
    },
    attachmentName: {
        color: '#E5E7EB',
        fontSize: 14,
        fontWeight: '500',
        marginBottom: 2,
    },
    attachmentMeta: {
        color: '#9CA3AF',
        fontSize: 12,
    },
    attachmentImage: {
        borderRadius: 12,
        backgroundColor: '#27272A',
        marginBottom: 4,
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.95)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    modalImage: {
        width: '95%',
        height: '80%',
    },
    modalClose: {
        color: '#9CA3AF',
        fontSize: 14,
        marginTop: 16,
    },
    pdfModalContainer: {
        flex: 1,
        backgroundColor: '#111827',
    },
    pdfModalHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 12,
        backgroundColor: '#1F2937',
        borderBottomWidth: 1,
        borderBottomColor: '#374151',
    },
    pdfModalTitle: {
        color: '#F3F4F6',
        fontSize: 16,
        fontWeight: '600',
        flex: 1,
        marginRight: 12,
    },
    pdfCloseButton: {
        backgroundColor: '#374151',
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 8,
    },
    pdfCloseText: {
        color: '#F87171',
        fontSize: 14,
        fontWeight: '600',
    },
    pdfWebView: {
        flex: 1,
        backgroundColor: '#111827',
    },
    pdfErrorContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#111827',
        padding: 32,
    },
    pdfErrorIcon: {
        fontSize: 48,
        marginBottom: 16,
    },
    pdfErrorTitle: {
        color: '#F3F4F6',
        fontSize: 18,
        fontWeight: '600',
        marginBottom: 8,
        textAlign: 'center',
    },
    pdfErrorDesc: {
        color: '#9CA3AF',
        fontSize: 14,
        textAlign: 'center',
        lineHeight: 20,
    },
});