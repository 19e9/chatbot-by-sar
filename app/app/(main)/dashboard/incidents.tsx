import React, { useEffect, useState } from 'react';
import {
    View, Text, FlatList, StyleSheet, ActivityIndicator, RefreshControl,
    TouchableOpacity, Modal, TextInput, Alert, ScrollView, KeyboardAvoidingView,
    Platform, Image, Dimensions, SafeAreaView,
} from 'react-native';
import { Stack } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { WebView } from 'react-native-webview';
import api, { API_URL } from '../../../src/services/api';
import { getAccessToken } from '../../../src/services/secureStorage';
import { useAuthStore } from '../../../src/store/authStore';

// ─── Types ───────────────────────────────────────────────────────────────────

interface IncidentItem {
    _id?: string;
    id: string;
    title: string;
    description: string;
    priority: string;
    isActive: boolean;
    systemId?: string;
    systemName?: string; // Added for display
    keywords?: string[];
    symptoms?: string[];
}

interface SystemOption { id: string; name: string; }

interface IncidentForm {
    title: string;
    description: string;
    priority: string;
    systemId: string;
    keywords: string;
    symptoms: string;
    isActive: boolean;
}

interface SolutionForm {
    content: string;
    toolsRequired: string;
}

interface AttachedFile {
    uri: string;
    name: string;
    type: 'image' | 'pdf';
    mimeType: string;
}

interface ExistingAttachment {
    id: string;
    url: string;
    filename: string;
    type: string;
    mimeType?: string;
    size?: number;
}

interface ExistingSolution {
    id: string;
    content: string;
    toolsRequired: string[];
    attachments: ExistingAttachment[];
    images: { id: string; url: string; filename: string; caption?: string }[];
}

const EMPTY_INC: IncidentForm = { title: '', description: '', priority: 'medium', systemId: '', keywords: '', symptoms: '', isActive: true };
const EMPTY_SOL: SolutionForm = { content: '', toolsRequired: '' };

const PRIORITY_COLORS: Record<string, string> = {
    low: '#10B981', medium: '#3B82F6', high: '#F59E0B', urgent: '#EF4444', emergency: '#b40000',
};
const PRIORITIES = ['low', 'medium', 'high', 'urgent', 'emergency'];
const WRITE_ROLES = ['system_owner', 'technical'];

// ─── Component ───────────────────────────────────────────────────────────────

export default function IncidentsScreen(): React.ReactElement {
    const { user } = useAuthStore();
    const [incidents, setIncidents] = useState<IncidentItem[]>([]);
    const [systems, setSystems] = useState<SystemOption[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    // Modal step: 0=closed, 1=incident form, 2=solution form
    const [step, setStep] = useState<0 | 1 | 2>(0);
    const [editingItem, setEditingItem] = useState<IncidentItem | null>(null);
    const [incForm, setIncForm] = useState<IncidentForm>(EMPTY_INC);
    const [solForm, setSolForm] = useState<SolutionForm>(EMPTY_SOL);
    const [attachments, setAttachments] = useState<AttachedFile[]>([]);
    const [existingSolution, setExistingSolution] = useState<ExistingSolution | null>(null);
    const [existingAttachments, setExistingAttachments] = useState<ExistingAttachment[]>([]);
    const [loadingSolution, setLoadingSolution] = useState(false);
    const [saving, setSaving] = useState(false);

    // View-only detail modal
    const [viewingItem, setViewingItem] = useState<IncidentItem | null>(null);
    const [viewSolution, setViewSolution] = useState<ExistingSolution | null>(null);
    const [viewAttachments, setViewAttachments] = useState<ExistingAttachment[]>([]);
    const [loadingView, setLoadingView] = useState(false);

    // Attachment preview modals
    const [previewImage, setPreviewImage] = useState<string | null>(null);
    const [previewPdf, setPreviewPdf] = useState<{ url: string; name: string } | null>(null);

    // Filter state
    const [selectedSystemId, setSelectedSystemId] = useState<string | null>(null);
    const [selectedPriority, setSelectedPriority] = useState<string | null>(null);
    const [selectedStatus, setSelectedStatus] = useState<boolean | null>(null); // null = all, true = active, false = inactive
    const [isFiltersExpanded, setIsFiltersExpanded] = useState(false);

    const canWrite = WRITE_ROLES.includes(user?.role || '');

    // Helper: build device-reachable URL for images/attachments
    const toDisplayUrl = (url: string) => {
        if (!url) return '';
        if (url.startsWith('/')) return `${API_URL.replace(/\/v1\/?$/, '')}${url}`;
        return url;
    };

    const load = async (overrides: { systemId?: string | null, priority?: string | null, status?: boolean | null } = {}) => {
        setIsLoading(true);
        try {
            const systemId = overrides.hasOwnProperty('systemId') ? overrides.systemId : selectedSystemId;
            const priority = overrides.hasOwnProperty('priority') ? overrides.priority : selectedPriority;
            const status = overrides.hasOwnProperty('status') ? overrides.status : selectedStatus;

            let incUrl = `/admin/incidents?limit=100`;
            if (systemId) incUrl += `&systemId=${systemId}`;
            if (priority) incUrl += `&priority=${priority}`;
            if (status !== null && status !== undefined) incUrl += `&isActive=${status}`;

            const [incRes, sysRes] = await Promise.all([
                api.get(incUrl),
                api.get('/admin/systems'),
            ]);
            if (incRes.data?.success) setIncidents(incRes.data.data?.items || []);
            if (sysRes.data?.success) setSystems(sysRes.data.data || []);
        } catch (e) { console.error('Failed to load:', e); }
        finally { setIsLoading(false); }
    };

    useEffect(() => { load(); }, []);
    const onRefresh = async () => { setRefreshing(true); await load(); setRefreshing(false); };

    const handleFilterSystem = (sysId: string | null) => {
        setSelectedSystemId(sysId);
        load({ systemId: sysId });
    };

    const handleFilterPriority = (p: string | null) => {
        setSelectedPriority(p);
        load({ priority: p });
    };

    const handleFilterStatus = (s: boolean | null) => {
        setSelectedStatus(s);
        load({ status: s });
    };

    // ── Open for add ──
    const openAdd = () => {
        setEditingItem(null);
        setExistingSolution(null);
        setExistingAttachments([]);
        setIncForm(EMPTY_INC);
        setSolForm(EMPTY_SOL);
        setAttachments([]);
        setStep(1);
    };

    // ── Open for edit (with solution loading) ──
    const openEdit = async (item: IncidentItem) => {
        setEditingItem(item);
        setIncForm({
            title: item.title, description: item.description || '',
            priority: item.priority, systemId: item.systemId || '',
            keywords: (item.keywords || []).join(', '),
            symptoms: (item.symptoms || []).join(', '),
            isActive: item.isActive,
        });
        setAttachments([]);
        setExistingSolution(null);
        setExistingAttachments([]);
        setStep(1);

        // Fetch existing solution for this incident
        setLoadingSolution(true);
        try {
            const incId = item.id || item._id;
            const res = await api.get(`/admin/solutions?incidentId=${incId}`);
            const solutions = res.data?.data || [];
            if (solutions.length > 0) {
                const sol = solutions[0];
                const solId = sol.id || sol._id;
                setExistingSolution({
                    id: solId,
                    content: sol.content || '',
                    toolsRequired: sol.toolsRequired || [],
                    attachments: sol.attachments || [],
                    images: sol.images || [],
                });
                setSolForm({
                    content: sol.content || '',
                    toolsRequired: (sol.toolsRequired || []).join(', '),
                });
                // Combine images and attachments as existing attachments for display
                const allExisting: ExistingAttachment[] = [
                    ...(sol.images || []).map((img: any) => ({
                        id: img.id,
                        url: img.url,
                        filename: img.filename || img.caption || 'Image',
                        type: 'image',
                        mimeType: 'image/jpeg',
                    })),
                    ...(sol.attachments || []).map((att: any) => ({
                        id: att.id,
                        url: att.url,
                        filename: att.filename,
                        type: att.type || 'document',
                        mimeType: att.mimeType,
                        size: att.size,
                    })),
                ];
                setExistingAttachments(allExisting);
            } else {
                setSolForm(EMPTY_SOL);
            }
        } catch (e) {
            console.error('Failed to load solution:', e);
            setSolForm(EMPTY_SOL);
        } finally {
            setLoadingSolution(false);
        }
    };

    // ── Step 1 → Step 2 (validate incident form then proceed) ──
    const goToSolution = () => {
        if (!incForm.title.trim()) { Alert.alert('Error', 'Title is required.'); return; }
        setStep(2);
    };

    // ── Save edit (incident + solution) ──
    const saveEditAll = async () => {
        setSaving(true);
        try {
            // 1. Update incident
            const incBody = buildIncidentBody();
            await api.put(`/admin/incidents/${editingItem!.id || editingItem!._id}`, incBody);

            // 2. Update or create solution
            if (existingSolution) {
                const solBody = {
                    incidentId: editingItem!.id || editingItem!._id,
                    title: incForm.title.trim(),
                    content: solForm.content.trim(),
                    difficulty: 'medium',
                    toolsRequired: solForm.toolsRequired.split(',').map(t => t.trim()).filter(Boolean),
                };
                await api.put(`/admin/solutions/${existingSolution.id}`, solBody);

                // 3. Upload new attachments
                if (attachments.length > 0) {
                    await uploadFiles(existingSolution.id, attachments);
                }
            } else if (solForm.content.trim()) {
                // Create new solution if content provided
                const solBody = {
                    incidentId: editingItem!.id || editingItem!._id,
                    title: incForm.title.trim(),
                    content: solForm.content.trim(),
                    difficulty: 'medium',
                    toolsRequired: solForm.toolsRequired.split(',').map(t => t.trim()).filter(Boolean),
                };
                const solRes = await api.post('/admin/solutions', solBody);
                const solutionId = solRes.data.data?.id || solRes.data.data?._id;
                if (attachments.length > 0 && solutionId) {
                    await uploadFiles(solutionId, attachments);
                }
            }

            Alert.alert('Success', 'Incident & Solution updated.');
            setStep(0);
            setIsLoading(true);
            await load();
        } catch (e: any) {
            Alert.alert('Error', e.response?.data?.message || e?.message || 'Failed to update.');
        } finally { setSaving(false); }
    };

    // ── Delete existing attachment ──
    const deleteExistingAttachment = async (att: ExistingAttachment) => {
        if (!existingSolution) return;
        Alert.alert('Delete Attachment', `Delete "${att.filename}"?`, [
            { text: 'Cancel', style: 'cancel' },
            {
                text: 'Delete', style: 'destructive', onPress: async () => {
                    try {
                        const endpoint = att.type === 'image'
                            ? `/admin/solutions/${existingSolution.id}/images/${att.id}`
                            : `/admin/solutions/${existingSolution.id}/attachments/${att.id}`;
                        await api.delete(endpoint);
                        setExistingAttachments(prev => prev.filter(a => a.id !== att.id));
                    } catch (e: any) {
                        Alert.alert('Error', e.response?.data?.message || 'Failed to delete attachment.');
                    }
                },
            },
        ]);
    };

    // ── Open view-only detail ──
    const openView = async (item: IncidentItem) => {
        setViewingItem(item);
        setViewSolution(null);
        setViewAttachments([]);
        setLoadingView(true);
        try {
            const incId = item.id || item._id;
            const res = await api.get(`/admin/solutions?incidentId=${incId}`);
            const solutions = res.data?.data || [];
            if (solutions.length > 0) {
                const sol = solutions[0];
                const solId = sol.id || sol._id;
                setViewSolution({
                    id: solId,
                    content: sol.content || '',
                    toolsRequired: sol.toolsRequired || [],
                    attachments: sol.attachments || [],
                    images: sol.images || [],
                });
                const allAtt: ExistingAttachment[] = [
                    ...(sol.images || []).map((img: any) => ({
                        id: img.id, url: img.url,
                        filename: img.filename || img.caption || 'Image',
                        type: 'image', mimeType: 'image/jpeg',
                    })),
                    ...(sol.attachments || []).map((att: any) => ({
                        id: att.id, url: att.url, filename: att.filename,
                        type: att.type || 'document', mimeType: att.mimeType, size: att.size,
                    })),
                ];
                setViewAttachments(allAtt);
            }
        } catch (e) {
            console.error('Failed to load solution for view:', e);
        } finally {
            setLoadingView(false);
        }
    };

    // ── Upload helper using native fetch (reliable multipart for React Native) ──
    // All files (images + PDFs) go to /attachments so they appear on both app and website
    const uploadFiles = async (solutionId: string, files: AttachedFile[]) => {
        if (files.length === 0) return;

        const token = await getAccessToken();
        const headers: Record<string, string> = {};
        if (token) headers['Authorization'] = `Bearer ${token}`;

        const fd = new FormData();
        files.forEach(file => {
            fd.append('files', {
                uri: file.uri,
                name: file.name,
                type: file.type === 'pdf' ? 'application/pdf' : (file.mimeType || 'image/jpeg'),
            } as any);
        });

        const res = await fetch(`${API_URL}/admin/solutions/${solutionId}/attachments`, {
            method: 'POST',
            headers,
            body: fd,
        });
        if (!res.ok) {
            const body = await res.json().catch(() => ({}));
            throw new Error(body?.message || `Upload failed (${res.status})`);
        }
    };

    // ── Step 2: Save incident + solution ──
    const saveAll = async () => {
        if (!solForm.content.trim()) { Alert.alert('Error', 'Instructions are required.'); return; }
        setSaving(true);
        try {
            // 1. Create incident
            const incBody = buildIncidentBody();
            const incRes = await api.post('/admin/incidents', incBody);
            const incidentId = incRes.data.data?.id || incRes.data.data?._id;

            // 2. Create solution
            const solBody = {
                incidentId,
                title: incForm.title.trim(),
                content: solForm.content.trim(),
                difficulty: 'medium',
                toolsRequired: solForm.toolsRequired.split(',').map(t => t.trim()).filter(Boolean),
            };
            const solRes = await api.post('/admin/solutions', solBody);
            const solutionId = solRes.data.data?.id || solRes.data.data?._id;

            // 3. Upload attachments via native fetch
            if (attachments.length > 0 && solutionId) {
                await uploadFiles(solutionId, attachments);
            }

            Alert.alert('Success', 'Incident & Solution saved successfully!');
            setStep(0);
            setIsLoading(true);
            await load();
        } catch (e: any) {
            Alert.alert('Error', e?.message || e.response?.data?.message || 'Failed to save.');
        } finally { setSaving(false); }
    };

    const buildIncidentBody = () => ({
        title: incForm.title.trim(),
        description: incForm.description.trim(),
        priority: incForm.priority,
        isActive: incForm.isActive,
        systemId: incForm.systemId || undefined,
        keywords: incForm.keywords.split(',').map(k => k.trim()).filter(Boolean),
        symptoms: incForm.symptoms.split(',').map(s => s.trim()).filter(Boolean),
    });

    const handleDelete = (item: IncidentItem) => {
        Alert.alert('Delete Incident', `Delete "${item.title}"?`, [
            { text: 'Cancel', style: 'cancel' },
            {
                text: 'Delete', style: 'destructive', onPress: async () => {
                    try {
                        await api.delete(`/admin/incidents/${item.id || item._id}`);
                        Alert.alert('Success', 'Incident deleted.');
                        setIsLoading(true);
                        await load();
                    } catch (e: any) { Alert.alert('Error', e.response?.data?.message || 'Failed to delete.'); }
                },
            },
        ]);
    };

    // ── Attachment pickers ──
    const pickImage = async () => {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) { Alert.alert('Permission required', 'Allow access to your photo library.'); return; }
        const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            allowsMultipleSelection: true,
            quality: 0.8,
        });
        if (!result.canceled) {
            const newFiles = result.assets.map(a => ({
                uri: a.uri,
                name: a.fileName || `image_${Date.now()}.jpg`,
                type: 'image' as const,
                mimeType: a.mimeType || 'image/jpeg',
            }));
            setAttachments(prev => [...prev, ...newFiles]);
        }
    };

    const pickDocument = async () => {
        const result = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', multiple: true, copyToCacheDirectory: true });
        if (!result.canceled) {
            const newFiles = result.assets.map(a => ({
                uri: a.uri,
                name: a.name,
                type: 'pdf' as const,
                mimeType: 'application/pdf',
            }));
            setAttachments(prev => [...prev, ...newFiles]);
        }
    };

    const removeAttachment = (idx: number) => setAttachments(prev => prev.filter((_, i) => i !== idx));

    // ─── Render ────────────────────────────────────────────────────────────────

    const renderItem = ({ item }: { item: IncidentItem }) => (
        <View style={s.card}>
            <View style={s.headerRow}>
                <View style={[s.priorityBadge, { backgroundColor: PRIORITY_COLORS[item.priority] || '#6B7280' }]}>
                    <Text style={s.priorityText}>{item.priority.toUpperCase()}</Text>
                </View>
                <View style={[s.statusBadge, { backgroundColor: item.isActive ? '#064E3B' : '#7F1D1D' }]}>
                    <Text style={[s.statusText, { color: item.isActive ? '#6EE7B7' : '#FCA5A5' }]}>{item.isActive ? 'Active' : 'Inactive'}</Text>
                </View>
            </View>
            <Text style={s.title}>{item.title}</Text>

            {/* System Name Badge */}
            {item.systemName && (
                <View style={s.systemBadge}>
                    <Text style={s.systemBadgeText}>{item.systemName}</Text>
                </View>
            )}

            {item.description ? <Text style={s.desc} numberOfLines={2}>{item.description}</Text> : null}
            <View style={s.actions}>
                <TouchableOpacity style={s.viewBtn} onPress={() => openView(item)}>
                    <Text style={s.viewBtnText}>View</Text>
                </TouchableOpacity>
                {canWrite && (
                    <>
                        <TouchableOpacity style={s.editBtn} onPress={() => openEdit(item)}>
                            <Text style={s.editBtnText}>Edit</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={s.deleteBtn} onPress={() => handleDelete(item)}>
                            <Text style={s.deleteBtnText}>Delete</Text>
                        </TouchableOpacity>
                    </>
                )}
            </View>
        </View>
    );

    return (
        <>
            <Stack.Screen options={{ title: 'Incidents' }} />
            <View style={s.container}>
                {canWrite && (
                    <TouchableOpacity style={s.addBtn} onPress={openAdd}>
                        <Text style={s.addBtnText}>+ Add Incident</Text>
                    </TouchableOpacity>
                )}

                {/* New Premium Design Collapsible Filter */}
                <View style={s.filterCard}>
                    <TouchableOpacity
                        style={s.filterHeader}
                        onPress={() => setIsFiltersExpanded(!isFiltersExpanded)}
                        activeOpacity={0.8}
                    >
                        <View style={s.filterHeaderLeft}>
                            <Text style={s.filterGear}>⚙️</Text>
                            <Text style={s.filterHeaderText}>Filters</Text>
                        </View>
                        <Text style={s.filterChevron}>{isFiltersExpanded ? '▲' : '▼'}</Text>
                    </TouchableOpacity>

                    {isFiltersExpanded && (
                        <View style={s.filterBody}>
                            {/* Section: Period (Placeholder for UI match, but we use it for Priority) */}
                            <View style={s.filterSection}>
                                <View style={s.filterSectionTitleRow}>
                                    <Text style={s.filterSectionIcon}>⚡</Text>
                                    <Text style={s.filterSectionTitle}>Priority</Text>
                                </View>
                                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.pillRow}>
                                    <TouchableOpacity
                                        style={[s.pill, !selectedPriority && s.pillActive]}
                                        onPress={() => handleFilterPriority(null)}
                                    >
                                        <Text style={[s.pillText, !selectedPriority && s.pillActiveText]}>All</Text>
                                    </TouchableOpacity>
                                    {PRIORITIES.map(p => (
                                        <TouchableOpacity
                                            key={p}
                                            style={[s.pill, selectedPriority === p && s.pillActive]}
                                            onPress={() => handleFilterPriority(p)}
                                        >
                                            <Text style={[s.pillText, selectedPriority === p && s.pillActiveText]}>{p.charAt(0).toUpperCase() + p.slice(1)}</Text>
                                        </TouchableOpacity>
                                    ))}
                                </ScrollView>
                            </View>

                            {/* Section: System */}
                            {user?.role !== 'technical' && (
                                <View style={s.filterSection}>
                                    <View style={s.filterSectionTitleRow}>
                                        <Text style={s.filterSectionIcon}>📂</Text>
                                        <Text style={s.filterSectionTitle}>System</Text>
                                    </View>
                                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.pillRow}>
                                        <TouchableOpacity
                                            style={[s.pill, !selectedSystemId && s.pillActive]}
                                            onPress={() => handleFilterSystem(null)}
                                        >
                                            <Text style={[s.pillText, !selectedSystemId && s.pillActiveText]}>All</Text>
                                        </TouchableOpacity>
                                        {systems.map(sys => (
                                            <TouchableOpacity
                                                key={sys.id}
                                                style={[s.pill, selectedSystemId === sys.id && s.pillActive]}
                                                onPress={() => handleFilterSystem(sys.id)}
                                            >
                                                <Text style={[s.pillText, selectedSystemId === sys.id && s.pillActiveText]}>{sys.name}</Text>
                                            </TouchableOpacity>
                                        ))}
                                    </ScrollView>
                                </View>
                            )}

                            {/* Section: Status */}
                            {user?.role !== 'technical' && (
                                <View style={s.filterSection}>
                                    <View style={s.filterSectionTitleRow}>
                                        <Text style={s.filterSectionIcon}>🔘</Text>
                                        <Text style={s.filterSectionTitle}>Status</Text>
                                    </View>
                                    <View style={s.pillRow}>
                                        <TouchableOpacity
                                            style={[s.pill, selectedStatus === null && s.pillActive]}
                                            onPress={() => handleFilterStatus(null)}
                                        >
                                            <Text style={[s.pillText, selectedStatus === null && s.pillActiveText]}>All</Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                            style={[s.pill, selectedStatus === true && s.pillActive]}
                                            onPress={() => handleFilterStatus(true)}
                                        >
                                            <Text style={[s.pillText, selectedStatus === true && s.pillActiveText]}>Active</Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                            style={[s.pill, selectedStatus === false && s.pillActive]}
                                            onPress={() => handleFilterStatus(false)}
                                        >
                                            <Text style={[s.pillText, selectedStatus === false && s.pillActiveText]}>Inactive</Text>
                                        </TouchableOpacity>
                                    </View>
                                </View>
                            )}
                        </View>
                    )}
                </View>

                {isLoading && !refreshing ? <ActivityIndicator size="large" color="#3B82F6" style={{ marginTop: 40 }} /> : (
                    <FlatList data={incidents} keyExtractor={(i) => i.id || i._id || ''} renderItem={renderItem}
                        contentContainerStyle={s.list}
                        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#3B82F6" />}
                        ListEmptyComponent={<Text style={s.emptyText}>No incidents found</Text>} />
                )}
            </View>

            {/* ── MODAL ── */}
            <Modal visible={step > 0} animationType="slide" transparent onRequestClose={() => setStep(0)}>
                <KeyboardAvoidingView style={s.overlay} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
                    <View style={s.modalBox}>

                        {/* Step indicator */}
                        <View style={s.stepRow}>
                            <View style={[s.stepDot, step >= 1 && s.stepDotActive]}>
                                <Text style={[s.stepNum, step >= 1 && s.stepNumActive]}>1</Text>
                            </View>
                            <View style={[s.stepLine, step >= 2 && s.stepLineActive]} />
                            <View style={[s.stepDot, step >= 2 && s.stepDotActive]}>
                                <Text style={[s.stepNum, step >= 2 && s.stepNumActive]}>2</Text>
                            </View>
                            <View style={{ marginLeft: 8 }}>
                                <Text style={s.stepLabel}>{step === 1 ? 'Incident Details' : 'Solution Details'}</Text>
                            </View>
                        </View>

                        <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">

                            {/* ── STEP 1: Incident Form ── */}
                            {step === 1 && (
                                <>
                                    <Text style={s.modalTitle}>{editingItem ? 'Edit Incident' : 'New Incident'}</Text>

                                    <Text style={s.label}>Title *</Text>
                                    <TextInput style={s.input} value={incForm.title} onChangeText={v => setIncForm(f => ({ ...f, title: v }))} placeholder="Incident title" placeholderTextColor="#6B7280" />

                                    <Text style={s.label}>Description</Text>
                                    <TextInput style={[s.input, { height: 80 }]} value={incForm.description} onChangeText={v => setIncForm(f => ({ ...f, description: v }))} placeholder="Description" placeholderTextColor="#6B7280" multiline />

                                    <Text style={s.label}>Priority</Text>
                                    <View style={s.optRow}>
                                        {PRIORITIES.map(p => (
                                            <TouchableOpacity key={p} style={[s.opt, incForm.priority === p && { backgroundColor: PRIORITY_COLORS[p], borderColor: PRIORITY_COLORS[p] }]} onPress={() => setIncForm(f => ({ ...f, priority: p }))}>
                                                <Text style={[s.optText, incForm.priority === p && { color: '#FFFFFF' }]}>{p}</Text>
                                            </TouchableOpacity>
                                        ))}
                                    </View>

                                    <Text style={s.label}>System</Text>
                                    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                                        <View style={s.optRow}>
                                            <TouchableOpacity style={[s.opt, !incForm.systemId && s.optActive]} onPress={() => setIncForm(f => ({ ...f, systemId: '' }))}>
                                                <Text style={[s.optText, !incForm.systemId && s.optActiveText]}>None</Text>
                                            </TouchableOpacity>
                                            {systems.map(sys => (
                                                <TouchableOpacity key={sys.id} style={[s.opt, incForm.systemId === sys.id && s.optActive]} onPress={() => setIncForm(f => ({ ...f, systemId: sys.id }))}>
                                                    <Text style={[s.optText, incForm.systemId === sys.id && s.optActiveText]}>{sys.name}</Text>
                                                </TouchableOpacity>
                                            ))}
                                        </View>
                                    </ScrollView>

                                    <Text style={s.label}>Keywords (comma separated)</Text>
                                    <TextInput style={s.input} value={incForm.keywords} onChangeText={v => setIncForm(f => ({ ...f, keywords: v }))} placeholder="e.g. power, circuit" placeholderTextColor="#6B7280" />

                                    <Text style={s.label}>Symptoms (comma separated)</Text>
                                    <TextInput style={s.input} value={incForm.symptoms} onChangeText={v => setIncForm(f => ({ ...f, symptoms: v }))} placeholder="e.g. no power, blinking light" placeholderTextColor="#6B7280" />

                                    <View style={s.switchRow}>
                                        <Text style={s.label}>Active</Text>
                                        <TouchableOpacity style={[s.toggle, incForm.isActive && s.toggleOn]} onPress={() => setIncForm(f => ({ ...f, isActive: !f.isActive }))}>
                                            <Text style={s.toggleText}>{incForm.isActive ? 'Yes' : 'No'}</Text>
                                        </TouchableOpacity>
                                    </View>

                                    <View style={s.modalActions}>
                                        <TouchableOpacity style={s.cancelBtn} onPress={() => setStep(0)}>
                                            <Text style={s.cancelBtnText}>Cancel</Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity style={s.nextBtn} onPress={goToSolution}>
                                            <Text style={s.nextBtnText}>
                                                {editingItem
                                                    ? (loadingSolution ? 'Loading...' : 'Edit Solution →')
                                                    : 'Add Solution →'}
                                            </Text>
                                        </TouchableOpacity>
                                    </View>
                                </>
                            )}

                            {/* ── STEP 2: Solution Form ── */}
                            {step === 2 && (
                                <>
                                    <Text style={s.modalTitle}>Solution Details</Text>

                                    <Text style={s.label}>Instructions *</Text>
                                    <TextInput style={[s.input, { height: 140 }]} value={solForm.content} onChangeText={v => setSolForm(f => ({ ...f, content: v }))} placeholder="Step-by-step instructions..." placeholderTextColor="#6B7280" multiline />

                                    <Text style={s.label}>Tools Required (comma separated)</Text>
                                    <TextInput style={s.input} value={solForm.toolsRequired} onChangeText={v => setSolForm(f => ({ ...f, toolsRequired: v }))} placeholder="e.g. screwdriver, multimeter" placeholderTextColor="#6B7280" />

                                    {/* Existing Attachments (when editing) */}
                                    {existingAttachments.length > 0 && (
                                        <>
                                            <Text style={s.label}>Current Attachments</Text>
                                            <View style={s.fileList}>
                                                {existingAttachments.map((att) => (
                                                    <View key={att.id} style={s.fileItem}>
                                                        {att.type === 'image' || att.mimeType?.startsWith('image/') ? (
                                                            <Image source={{ uri: att.url.startsWith('/') ? `${API_URL.replace(/\/v1\/?$/, '')}${att.url}` : att.url }} style={s.thumbImg} />
                                                        ) : (
                                                            <View style={s.pdfThumb}><Text style={s.pdfIcon}>📄</Text></View>
                                                        )}
                                                        <Text style={s.fileName} numberOfLines={1}>{att.filename}</Text>
                                                        <TouchableOpacity onPress={() => deleteExistingAttachment(att)} style={s.removeBtn}>
                                                            <Text style={s.removeBtnText}>✕</Text>
                                                        </TouchableOpacity>
                                                    </View>
                                                ))}
                                            </View>
                                        </>
                                    )}

                                    {/* New Attachments */}
                                    <Text style={s.label}>Add Attachments</Text>
                                    <View style={s.attachRow}>
                                        <TouchableOpacity style={s.attachBtn} onPress={pickImage}>
                                            <Text style={s.attachIcon}>🖼️</Text>
                                            <Text style={s.attachBtnText}>Add Images</Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity style={s.attachBtn} onPress={pickDocument}>
                                            <Text style={s.attachIcon}>📄</Text>
                                            <Text style={s.attachBtnText}>Add PDF</Text>
                                        </TouchableOpacity>
                                    </View>

                                    {attachments.length > 0 && (
                                        <View style={s.fileList}>
                                            {attachments.map((f, idx) => (
                                                <View key={idx} style={s.fileItem}>
                                                    {f.type === 'image' ? (
                                                        <Image source={{ uri: f.uri }} style={s.thumbImg} />
                                                    ) : (
                                                        <View style={s.pdfThumb}><Text style={s.pdfIcon}>📄</Text></View>
                                                    )}
                                                    <Text style={s.fileName} numberOfLines={1}>{f.name}</Text>
                                                    <TouchableOpacity onPress={() => removeAttachment(idx)} style={s.removeBtn}>
                                                        <Text style={s.removeBtnText}>✕</Text>
                                                    </TouchableOpacity>
                                                </View>
                                            ))}
                                        </View>
                                    )}

                                    <View style={s.modalActions}>
                                        <TouchableOpacity style={s.backBtn} onPress={() => setStep(1)}>
                                            <Text style={s.cancelBtnText}>← Back</Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity style={[s.finalBtn, saving && { opacity: 0.6 }]} onPress={editingItem ? saveEditAll : saveAll} disabled={saving}>
                                            <Text style={s.saveBtnText}>{saving ? 'Saving...' : (editingItem ? '💾 Save Changes' : '💾 Save Incident & Solution')}</Text>
                                        </TouchableOpacity>
                                    </View>
                                </>
                            )}
                        </ScrollView>
                    </View>
                </KeyboardAvoidingView>
            </Modal>

            {/* ── VIEW DETAIL MODAL (read-only) ── */}
            {/* Uses a single modal with content swapping to avoid nested modal issues on iOS */}
            <Modal visible={!!viewingItem} animationType="slide" transparent onRequestClose={() => { setPreviewImage(null); setPreviewPdf(null); setViewingItem(null); }}>
                <View style={s.overlay}>
                    <View style={[s.modalBox, (previewImage || previewPdf) && { padding: 0, maxHeight: '100%', borderTopLeftRadius: 16, borderTopRightRadius: 16, flex: 1 }]}>

                        {/* ── IMAGE PREVIEW MODE ── */}
                        {previewImage ? (
                            <SafeAreaView style={s.pvSafe}>
                                {/* Glassmorphic Header */}
                                <View style={s.pvHeader}>
                                    <TouchableOpacity onPress={() => setPreviewImage(null)} style={s.pvBackBtn} activeOpacity={0.7}>
                                        <Text style={s.pvBackArrow}>‹</Text>
                                        <Text style={s.pvBackLabel}>Back</Text>
                                    </TouchableOpacity>
                                    <View style={s.pvHeaderTitleBox}>
                                        <Text style={s.pvHeaderTitle}>Image Preview</Text>
                                    </View>
                                    <View style={s.pvHeaderSpacer} />
                                </View>

                                {/* Image Body */}
                                <View style={s.pvBody}>
                                    <ScrollView
                                        contentContainerStyle={s.pvScrollContent}
                                        maximumZoomScale={5}
                                        minimumZoomScale={1}
                                        bouncesZoom
                                        centerContent
                                        showsVerticalScrollIndicator={false}
                                        showsHorizontalScrollIndicator={false}
                                    >
                                        <Image
                                            source={{ uri: previewImage }}
                                            style={{
                                                width: Dimensions.get('window').width,
                                                height: Dimensions.get('window').height * 0.7,
                                            }}
                                            resizeMode="contain"
                                        />
                                    </ScrollView>
                                </View>

                                {/* Bottom Bar */}
                                <View style={s.pvBottomBar}>
                                    <View style={s.pvBottomPill}>
                                        <Text style={s.pvBottomText}>Pinch to zoom  •  Double-tap to reset</Text>
                                    </View>
                                </View>
                            </SafeAreaView>

                            /* ── PDF VIEWER MODE ── */
                        ) : previewPdf ? (
                            <SafeAreaView style={s.pvSafe}>
                                {/* Glassmorphic Header */}
                                <View style={s.pvHeader}>
                                    <TouchableOpacity onPress={() => setPreviewPdf(null)} style={s.pvBackBtn} activeOpacity={0.7}>
                                        <Text style={s.pvBackArrow}>‹</Text>
                                        <Text style={s.pvBackLabel}>Back</Text>
                                    </TouchableOpacity>
                                    <View style={s.pvHeaderTitleBox}>
                                        <Text style={s.pvHeaderTitle} numberOfLines={1}>{previewPdf.name}</Text>
                                    </View>
                                    <View style={s.pvHeaderSpacer} />
                                </View>

                                {/* PDF Body */}
                                <View style={s.pvPdfBody}>
                                    <WebView
                                        source={{ uri: previewPdf.url }}
                                        style={s.pvWebview}
                                        startInLoadingState
                                        scalesPageToFit
                                        allowsInlineMediaPlayback
                                        renderLoading={() => (
                                            <View style={s.pvLoadingOverlay}>
                                                <View style={s.pvLoadingCard}>
                                                    <View style={s.pvLoadingIconRing}>
                                                        <ActivityIndicator size="large" color="#3B82F6" />
                                                    </View>
                                                    <Text style={s.pvLoadingTitle}>Opening Document</Text>
                                                    <Text style={s.pvLoadingSub} numberOfLines={1}>{previewPdf.name}</Text>
                                                </View>
                                            </View>
                                        )}
                                        renderError={() => (
                                            <View style={s.pvLoadingOverlay}>
                                                <View style={s.pvLoadingCard}>
                                                    <Text style={s.pvErrorIcon}>⚠️</Text>
                                                    <Text style={s.pvLoadingTitle}>Unable to Load</Text>
                                                    <Text style={s.pvLoadingSub}>Check your network connection and try again</Text>
                                                    <TouchableOpacity onPress={() => setPreviewPdf(null)} style={s.pvRetryBtn} activeOpacity={0.7}>
                                                        <Text style={s.pvRetryBtnText}>Go Back</Text>
                                                    </TouchableOpacity>
                                                </View>
                                            </View>
                                        )}
                                    />
                                </View>
                            </SafeAreaView>

                            /* ── NORMAL DETAIL MODE ── */
                        ) : (
                            <ScrollView showsVerticalScrollIndicator={false}>
                                {viewingItem && (
                                    <>
                                        <Text style={s.modalTitle}>📋 Incident Details</Text>

                                        {/* Priority & Status */}
                                        <View style={[s.headerRow, { marginBottom: 12 }]}>
                                            <View style={[s.priorityBadge, { backgroundColor: PRIORITY_COLORS[viewingItem.priority] || '#6B7280' }]}>
                                                <Text style={s.priorityText}>{viewingItem.priority.toUpperCase()}</Text>
                                            </View>
                                            <View style={[s.statusBadge, { backgroundColor: viewingItem.isActive ? '#064E3B' : '#7F1D1D' }]}>
                                                <Text style={[s.statusText, { color: viewingItem.isActive ? '#6EE7B7' : '#FCA5A5' }]}>{viewingItem.isActive ? 'Active' : 'Inactive'}</Text>
                                            </View>
                                        </View>

                                        {/* System Name */}
                                        {viewingItem.systemName && (
                                            <View style={[s.systemBadge, { marginBottom: 12, backgroundColor: '#1F2937' }]}>
                                                <Text style={s.systemBadgeIcon}>⚙️</Text>
                                                <Text style={[s.systemBadgeText, { color: '#E5E7EB' }]}>{viewingItem.systemName}</Text>
                                            </View>
                                        )}

                                        {/* Title & Description */}
                                        <Text style={s.vwTitle}>{viewingItem.title}</Text>
                                        {viewingItem.description ? <Text style={s.vwDesc}>{viewingItem.description}</Text> : null}

                                        {/* Keywords */}
                                        {viewingItem.keywords && viewingItem.keywords.length > 0 && (
                                            <>
                                                <Text style={s.vwSectionTitle}>🔑 Keywords</Text>
                                                <View style={s.vwBadgeRow}>
                                                    {viewingItem.keywords.map((kw, i) => (
                                                        <View key={i} style={s.vwBadge}><Text style={s.vwBadgeText}>{kw}</Text></View>
                                                    ))}
                                                </View>
                                            </>
                                        )}

                                        {/* Symptoms */}
                                        {viewingItem.symptoms && viewingItem.symptoms.length > 0 && (
                                            <>
                                                <Text style={s.vwSectionTitle}>⚠️ Symptoms</Text>
                                                <View style={s.vwBadgeRow}>
                                                    {viewingItem.symptoms.map((sym, i) => (
                                                        <View key={i} style={[s.vwBadge, { backgroundColor: '#3B1111' }]}><Text style={[s.vwBadgeText, { color: '#FCA5A5' }]}>{sym}</Text></View>
                                                    ))}
                                                </View>
                                            </>
                                        )}

                                        {/* Divider */}
                                        <View style={s.vwDivider} />

                                        {/* Solution */}
                                        <Text style={s.vwSectionTitle}>🛠 Solution</Text>
                                        {loadingView ? (
                                            <ActivityIndicator size="small" color="#3B82F6" style={{ marginTop: 12 }} />
                                        ) : viewSolution ? (
                                            <>
                                                <Text style={s.vwContent}>{viewSolution.content}</Text>
                                                {viewSolution.toolsRequired.length > 0 && (
                                                    <>
                                                        <Text style={s.vwSubTitle}>Tools Required</Text>
                                                        <View style={s.vwBadgeRow}>
                                                            {viewSolution.toolsRequired.map((tool, i) => (
                                                                <View key={i} style={[s.vwBadge, { backgroundColor: '#1E3A5F' }]}><Text style={[s.vwBadgeText, { color: '#93C5FD' }]}>{tool}</Text></View>
                                                            ))}
                                                        </View>
                                                    </>
                                                )}

                                                {/* Attachments */}
                                                {viewAttachments.length > 0 && (
                                                    <>
                                                        <Text style={s.vwSubTitle}>📎 Attachments ({viewAttachments.length})</Text>
                                                        <View style={s.fileList}>
                                                            {viewAttachments.map((att) => {
                                                                const isImage = att.type === 'image' || att.mimeType?.startsWith('image/');
                                                                const fileUrl = toDisplayUrl(att.url);
                                                                return (
                                                                    <TouchableOpacity
                                                                        key={att.id}
                                                                        style={s.attCard}
                                                                        activeOpacity={0.6}
                                                                        onPress={() => {
                                                                            if (isImage) {
                                                                                setPreviewImage(fileUrl);
                                                                            } else {
                                                                                setPreviewPdf({ url: fileUrl, name: att.filename });
                                                                            }
                                                                        }}
                                                                    >
                                                                        {isImage ? (
                                                                            <Image source={{ uri: fileUrl }} style={s.attThumb} />
                                                                        ) : (
                                                                            <View style={s.attPdfThumb}>
                                                                                <Text style={{ fontSize: 24 }}>📄</Text>
                                                                            </View>
                                                                        )}
                                                                        <View style={s.attInfo}>
                                                                            <Text style={s.attName} numberOfLines={1}>{att.filename}</Text>
                                                                            <Text style={s.attType}>{isImage ? '🖼️ Image file' : '📄 PDF document'}</Text>
                                                                        </View>
                                                                        <View style={s.attViewBtn}>
                                                                            <Text style={s.attViewBtnText}>View</Text>
                                                                        </View>
                                                                    </TouchableOpacity>
                                                                );
                                                            })}
                                                        </View>
                                                    </>
                                                )}
                                            </>
                                        ) : (
                                            <Text style={s.vwNoSolution}>No solution found for this incident.</Text>
                                        )}

                                        {/* Close button */}
                                        <TouchableOpacity style={s.closeViewBtn} onPress={() => setViewingItem(null)}>
                                            <Text style={s.closeViewBtnText}>Close</Text>
                                        </TouchableOpacity>
                                    </>
                                )}
                            </ScrollView>
                        )}
                    </View>
                </View>
            </Modal>
        </>
    );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#000000' },
    list: { padding: 16, paddingBottom: 32 },
    addBtn: { marginHorizontal: 16, marginTop: 12, backgroundColor: '#2563EB', paddingVertical: 12, borderRadius: 10, alignItems: 'center' },
    addBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
    card: { backgroundColor: '#111111', borderRadius: 12, padding: 16, marginBottom: 10, borderWidth: 1, borderColor: '#1F1F1F' },
    headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
    priorityBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6 },
    priorityText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
    statusBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
    statusText: { fontSize: 11, fontWeight: '600' },
    title: { color: '#FFFFFF', fontSize: 16, fontWeight: '600', marginBottom: 4 },
    desc: { color: '#9CA3AF', fontSize: 14, lineHeight: 20, marginBottom: 6 },
    actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#1F1F1F' },
    viewBtn: { backgroundColor: '#1E3A8A', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, flexDirection: 'row', alignItems: 'center' },
    viewBtnText: { color: '#93C5FD', fontSize: 13, fontWeight: '700' },
    editBtn: { backgroundColor: '#1F2937', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8 },
    editBtnText: { color: '#D1D5DB', fontSize: 13, fontWeight: '600' },
    deleteBtn: { backgroundColor: '#450A0A', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8 },
    deleteBtnText: { color: '#FCA5A5', fontSize: 13, fontWeight: '600' },

    // Filter Styles (Premium)
    filterCard: { backgroundColor: '#0F172A', marginHorizontal: 16, marginTop: 12, borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: '#1E293B', elevation: 4, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 8 },
    filterHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 14, backgroundColor: '#0F172A' },
    filterHeaderLeft: { flexDirection: 'row', alignItems: 'center' },
    filterGear: { fontSize: 18, marginRight: 10 },
    filterHeaderText: { color: '#F8FAFC', fontSize: 16, fontWeight: '700', letterSpacing: 0.5 },
    filterChevron: { color: '#64748B', fontSize: 12 },
    filterBody: { paddingHorizontal: 16, paddingBottom: 16, borderTopWidth: 1, borderTopColor: '#1E293B' },
    filterSection: { marginTop: 12 },
    filterSectionTitleRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
    filterSectionIcon: { fontSize: 14, marginRight: 6, opacity: 0.8 },
    filterSectionTitle: { color: '#94A3B8', fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1 },
    pillRow: { flexDirection: 'row', gap: 8 },
    pill: { backgroundColor: '#1E293B', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 12, borderWidth: 1, borderColor: '#334155' },
    pillActive: { backgroundColor: '#1E3A8A', borderColor: '#3B82F6' },
    pillText: { color: '#94A3B8', fontSize: 13, fontWeight: '600' },
    pillActiveText: { color: '#FFFFFF' },

    // System Badge in Card
    systemBadge: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', backgroundColor: '#111827', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, marginBottom: 8, borderWidth: 1, borderColor: '#1F2937' },
    systemBadgeIcon: { fontSize: 12, marginRight: 4, opacity: 0.8 },
    systemBadgeText: { color: '#9CA3AF', fontSize: 12, fontWeight: '500' },
    emptyText: { color: '#6B7280', textAlign: 'center', marginTop: 40, fontSize: 16 },

    overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', justifyContent: 'flex-end' },
    modalBox: { backgroundColor: '#111111', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, maxHeight: '93%' },

    // Step indicator
    stepRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 16, paddingHorizontal: 4 },
    stepDot: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: '#333', justifyContent: 'center', alignItems: 'center' },
    stepDotActive: { borderColor: '#2563EB', backgroundColor: '#2563EB' },
    stepNum: { color: '#6B7280', fontSize: 13, fontWeight: '700' },
    stepNumActive: { color: '#FFFFFF' },
    stepLine: { flex: 1, height: 2, backgroundColor: '#333', marginHorizontal: 6 },
    stepLineActive: { backgroundColor: '#2563EB' },
    stepLabel: { color: '#9CA3AF', fontSize: 13, fontWeight: '600' },

    modalTitle: { color: '#FFFFFF', fontSize: 20, fontWeight: '700', marginBottom: 16, textAlign: 'center' },
    label: { color: '#9CA3AF', fontSize: 13, fontWeight: '500', marginBottom: 6, marginTop: 12 },
    input: { backgroundColor: '#1C1C1E', borderRadius: 10, padding: 14, fontSize: 15, color: '#FFFFFF', borderWidth: 1, borderColor: '#2C2C2E' },

    optRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    opt: { backgroundColor: '#1F1F1F', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: '#333' },
    optActive: { backgroundColor: '#2563EB', borderColor: '#2563EB' },
    optText: { color: '#9CA3AF', fontSize: 13 },
    optActiveText: { color: '#FFFFFF' },

    switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 },
    toggle: { backgroundColor: '#7F1D1D', paddingHorizontal: 20, paddingVertical: 8, borderRadius: 8 },
    toggleOn: { backgroundColor: '#064E3B' },
    toggleText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },

    // Attachments
    attachRow: { flexDirection: 'row', gap: 12, marginTop: 4 },
    attachBtn: { flex: 1, backgroundColor: '#1F1F1F', borderWidth: 1, borderColor: '#333', borderRadius: 10, paddingVertical: 14, alignItems: 'center', borderStyle: 'dashed' },
    attachIcon: { fontSize: 22, marginBottom: 4 },
    attachBtnText: { color: '#9CA3AF', fontSize: 13, fontWeight: '500' },
    fileList: { marginTop: 10, gap: 8 },
    fileItem: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#1A1A1A', borderRadius: 8, padding: 8, borderWidth: 1, borderColor: '#2C2C2E' },
    thumbImg: { width: 40, height: 40, borderRadius: 6, marginRight: 10 },
    pdfThumb: { width: 40, height: 40, borderRadius: 6, backgroundColor: '#1E3A5F', justifyContent: 'center', alignItems: 'center', marginRight: 10 },
    pdfIcon: { fontSize: 20 },
    fileName: { flex: 1, color: '#D1D5DB', fontSize: 13 },
    removeBtn: { padding: 6, marginLeft: 6 },
    removeBtnText: { color: '#EF4444', fontSize: 14, fontWeight: '700' },

    // Action buttons
    modalActions: { flexDirection: 'row', gap: 10, marginTop: 24, marginBottom: 16 },
    cancelBtn: { flex: 1, backgroundColor: '#1F1F1F', paddingVertical: 14, borderRadius: 10, alignItems: 'center' },
    backBtn: { flex: 1, backgroundColor: '#1F1F1F', paddingVertical: 14, borderRadius: 10, alignItems: 'center' },
    cancelBtnText: { color: '#9CA3AF', fontSize: 14, fontWeight: '600' },
    nextBtn: { flex: 2, backgroundColor: '#059669', paddingVertical: 14, borderRadius: 10, alignItems: 'center' },
    nextBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
    saveBtn: { flex: 1, backgroundColor: '#2563EB', paddingVertical: 14, borderRadius: 10, alignItems: 'center' },
    saveBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
    finalBtn: { flex: 2, backgroundColor: '#2563EB', paddingVertical: 14, borderRadius: 10, alignItems: 'center' },

    // View detail modal styles
    vwTitle: { color: '#FFFFFF', fontSize: 20, fontWeight: '700', marginBottom: 6 },
    vwDesc: { color: '#9CA3AF', fontSize: 15, lineHeight: 22, marginBottom: 12 },
    vwSectionTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '700', marginTop: 16, marginBottom: 8 },
    vwSubTitle: { color: '#9CA3AF', fontSize: 13, fontWeight: '600', marginTop: 12, marginBottom: 6 },
    vwContent: { color: '#D1D5DB', fontSize: 14, lineHeight: 22, backgroundColor: '#1A1A1A', borderRadius: 10, padding: 14, borderWidth: 1, borderColor: '#2C2C2E' },
    vwBadgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    vwBadge: { backgroundColor: '#1F2937', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6 },
    vwBadgeText: { color: '#D1D5DB', fontSize: 12, fontWeight: '500' },
    vwDivider: { height: 1, backgroundColor: '#2C2C2E', marginVertical: 16 },
    vwNoSolution: { color: '#6B7280', fontSize: 14, fontStyle: 'italic', marginTop: 8 },
    closeViewBtn: { backgroundColor: '#1F1F1F', paddingVertical: 14, borderRadius: 10, alignItems: 'center', marginTop: 24, marginBottom: 16 },
    closeViewBtnText: { color: '#9CA3AF', fontSize: 15, fontWeight: '600' },

    // Tappable attachment items (premium cards)
    attCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#141414', borderRadius: 12, padding: 12, borderWidth: 1, borderColor: '#2C2C2E', marginBottom: 6 },
    attThumb: { width: 44, height: 44, borderRadius: 8, marginRight: 12, backgroundColor: '#1A1A1A' },
    attPdfThumb: { width: 44, height: 44, borderRadius: 8, backgroundColor: '#1E293B', justifyContent: 'center', alignItems: 'center', marginRight: 12 },
    attInfo: { flex: 1 },
    attName: { color: '#E5E7EB', fontSize: 14, fontWeight: '600', marginBottom: 2 },
    attType: { color: '#6B7280', fontSize: 12, marginTop: 1 },
    attViewBtn: { backgroundColor: '#1E3A5F', paddingHorizontal: 14, paddingVertical: 7, borderRadius: 8 },
    attViewBtnText: { color: '#60A5FA', fontSize: 12, fontWeight: '700' },

    // Premium preview viewer
    pvSafe: { flex: 1, backgroundColor: '#0A0A0A' },
    pvHeader: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        paddingHorizontal: 16, paddingVertical: 14,
        backgroundColor: '#111111', borderBottomWidth: 1, borderBottomColor: '#1F1F1F',
    },
    pvBackBtn: {
        flexDirection: 'row', alignItems: 'center',
        backgroundColor: '#1A1A1A', paddingHorizontal: 14, paddingVertical: 9,
        borderRadius: 10, gap: 4, borderWidth: 1, borderColor: '#2C2C2E',
        minWidth: 80,
    },
    pvBackArrow: { color: '#60A5FA', fontSize: 22, fontWeight: '600', marginTop: -2 },
    pvBackLabel: { color: '#60A5FA', fontSize: 14, fontWeight: '600' },
    pvHeaderTitleBox: { flex: 1, alignItems: 'center', paddingHorizontal: 8 },
    pvHeaderTitle: { color: '#E5E7EB', fontSize: 16, fontWeight: '700' },
    pvHeaderSpacer: { minWidth: 80 },
    pvBody: { flex: 1, backgroundColor: '#0A0A0A', justifyContent: 'center' },
    pvScrollContent: { flexGrow: 1, justifyContent: 'center', alignItems: 'center' },
    pvBottomBar: { paddingVertical: 14, alignItems: 'center', backgroundColor: '#111111', borderTopWidth: 1, borderTopColor: '#1F1F1F' },
    pvBottomPill: { backgroundColor: '#1A1A1A', paddingHorizontal: 20, paddingVertical: 8, borderRadius: 20, borderWidth: 1, borderColor: '#2C2C2E' },
    pvBottomText: { color: '#6B7280', fontSize: 12, fontWeight: '500', letterSpacing: 0.5 },
    pvPdfBody: { flex: 1, backgroundColor: '#F5F5F5', overflow: 'hidden' },
    pvWebview: { flex: 1, backgroundColor: '#FFFFFF' },
    pvLoadingOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0A0A0A' },
    pvLoadingCard: { alignItems: 'center', backgroundColor: '#141414', borderRadius: 20, padding: 36, borderWidth: 1, borderColor: '#1F1F1F', gap: 10, width: 260 },
    pvLoadingIconRing: { width: 64, height: 64, borderRadius: 32, borderWidth: 2, borderColor: '#1E3A5F', justifyContent: 'center', alignItems: 'center', marginBottom: 4 },
    pvLoadingTitle: { color: '#E5E7EB', fontSize: 17, fontWeight: '700', marginTop: 4 },
    pvLoadingSub: { color: '#6B7280', fontSize: 13, textAlign: 'center', maxWidth: 200 },
    pvErrorIcon: { fontSize: 44, marginBottom: 4 },
    pvRetryBtn: { backgroundColor: '#1E3A5F', paddingHorizontal: 28, paddingVertical: 12, borderRadius: 12, marginTop: 8 },
    pvRetryBtnText: { color: '#60A5FA', fontSize: 15, fontWeight: '700' },
});

