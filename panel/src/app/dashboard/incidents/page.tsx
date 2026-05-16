'use client';

import { useEffect, useState, Fragment } from 'react';
import { Plus, Pencil, Trash2, Search, Eye, ChevronDown, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import api, { analytics } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';
import type { ApiResponse, PaginatedResponse, Incident, System } from '@/types';
import SolutionsManager from '@/components/SolutionsManager';

const PRIORITY_COLORS: Record<string, string> = {
    low: 'bg-green-600', medium: 'bg-blue-600', high: 'bg-yellow-600', urgent: 'bg-red-600', emergency: 'bg-red-600'
};

const READ_ONLY_ROLES = ['manager', 'section_head', 'audit', 'l1_team_leader'];

export default function IncidentsPage() {
    const { user } = useAuthStore();
    const isReadOnly = READ_ONLY_ROLES.includes(user?.role || '');
    const [incidents, setIncidents] = useState<Incident[]>([]);
    const [systems, setSystems] = useState<System[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);
    const [total, setTotal] = useState(0);
    const [showModal, setShowModal] = useState(false);
    const [editingIncident, setEditingIncident] = useState<Incident | null>(null);
    const [expandedIncidentId, setExpandedIncidentId] = useState<string | null>(null);
    const [formData, setFormData] = useState({
        title: '', description: '', systemId: '',
        keywords: '', symptoms: '', priority: 'medium' as Incident['priority'], isActive: true
    });

    useEffect(() => {
        loadData();
    }, [page, search]);

    // Track search terms (debounced)
    useEffect(() => {
        const timer = setTimeout(() => {
            if (search.trim().length > 2) {
                analytics.trackSearch(search);
            }
        }, 1500);
        return () => clearTimeout(timer);
    }, [search]);

    // Track incident views
    useEffect(() => {
        if (expandedIncidentId) {
            analytics.trackView(expandedIncidentId);
        }
    }, [expandedIncidentId]);

    const loadData = async () => {
        setIsLoading(true);
        try {
            // Load incidents first
            const incidentsRes = await api.get<ApiResponse<PaginatedResponse<Incident>>>(`/admin/incidents?page=${page}&limit=20&search=${search}`);
            if (incidentsRes.data.success && incidentsRes.data.data) {
                setIncidents(incidentsRes.data.data.items);
                setTotal(incidentsRes.data.data.total);
            }

            // Try to load systems (may fail for Technical users with 403)
            try {
                const sysRes = await api.get<ApiResponse<System[]>>('/admin/systems');
                if (sysRes.data.success && sysRes.data.data) setSystems(sysRes.data.data);
            } catch (error: any) {
                if (error.response?.status !== 403) {
                    console.error('Failed to load systems:', error);
                }
                // Silently ignore 403 errors for Technical users
            }


        } catch (error) {
            console.error('Failed to load data:', error);
        } finally {
            setIsLoading(false);
        }
    };



    const handleEdit = (incident: Incident) => {
        setEditingIncident(incident);
        setFormData({
            title: incident.title,
            description: incident.description,
            systemId: incident.systemId || '',

            keywords: incident.keywords.join(', '),
            symptoms: incident.symptoms.join('\n'),
            priority: incident.priority,
            isActive: incident.isActive,
        });
        setShowModal(true);
    };

    const handleDelete = async (incident: Incident) => {
        if (!confirm(`Are you sure you want to delete "${incident.title}"?`)) return;
        try {
            await api.delete(`/admin/incidents/${incident.id}`);
            loadData();
        } catch (error) {
            console.error('Failed to delete incident:', error);
        }
    };

    const [activeTab, setActiveTab] = useState<'incident' | 'solution'>('incident');
    const [solutionData, setSolutionData] = useState({
        title: '', content: '', estimatedTime: '',
        difficulty: 'medium' as 'easy' | 'medium' | 'hard',
        toolsRequired: '', isActive: true
    });
    const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
    const [existingAttachments, setExistingAttachments] = useState<any[]>([]);

    const resetForm = () => {
        setFormData({ title: '', description: '', systemId: '', keywords: '', symptoms: '', priority: 'medium', isActive: true });
        setSolutionData({ title: '', content: '', estimatedTime: '', difficulty: 'medium', toolsRequired: '', isActive: true });
        setSelectedFiles([]);
        setExistingAttachments([]);
        setActiveTab('incident');
    };

    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files) {
            setSelectedFiles(prev => [...prev, ...Array.from(e.target.files!)]);
        }
    };

    const removeSelectedFile = (index: number) => {
        setSelectedFiles(prev => prev.filter((_, i) => i !== index));
    };

    const handleDeleteAttachment = async (solutionId: string, attachmentId: string) => {
        if (!confirm('Are you sure you want to delete this attachment?')) return;
        try {
            await api.delete(`/admin/solutions/${solutionId}/attachments/${attachmentId}`);
            setExistingAttachments(prev => prev.filter(a => a.id !== attachmentId));
        } catch (error) {
            console.error('Failed to delete attachment:', error);
            alert('Failed to delete attachment');
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            // For Technical users, use their assigned system
            let systemId = formData.systemId || null;
            if (user?.role === 'technical' && user.assignedSystemId) {
                systemId = user.assignedSystemId;
            }

            const incidentPayload = {
                ...formData,
                systemId,
                keywords: formData.keywords.split(',').map(k => k.trim()).filter(Boolean),
                symptoms: formData.symptoms.split('\n').map(s => s.trim()).filter(Boolean),
            };

            let currentIncidentId = editingIncident?.id;
            // Use Incident Title as Solution Title since field is removed
            const effectiveSolutionTitle = solutionData.title || formData.title;

            if (editingIncident) {
                await api.put(`/admin/incidents/${editingIncident.id}`, incidentPayload);

                // Update Solution if it exists (fetching it first would be better but for now assume we might need to create or update)
                // Actually, in this UI we don't explicitly fetch the solution to edit in the same modal usually, 
                // but let's assume if editingIncident is set, we might also want to update its solution if we extended the logic to fetch it.
                // For now, focusing on Creation flow as per request ("Add Incident" -> "Add Solution")
                // But wait, the user might want to add attachments to existing solutions.
                // The current UI loads incidents. Solutions are loaded in `SolutionsManager` or we can fetch it here if we want to support editing.
                // Simple approach: If editing incident, we just update incident. 
                // IF we want to support adding attachments to *existing* incidents, we need to fetch the solution ID.

                // For this implementation, I will focus on the CREATION flow as requested "When clicking Add Incident... add PDF".
                // If the user wants to edit, we need to fetch the solution. 
                // Let's stick to Creation flow first to match the prompt exactly, but handle the file upload if we have a solution ID.

                setShowModal(false);
                setEditingIncident(null);
                resetForm();
                loadData();
            } else {
                // 1. Validate Solution Data (Mandatory for new incidents)
                if (!solutionData.content) {
                    alert('Please provide solution content.');
                    setActiveTab('solution');
                    return;
                }

                // 2. Create Incident
                const res = await api.post<ApiResponse<Incident>>('/admin/incidents', incidentPayload);
                if (res.data.success && res.data.data) {
                    const newIncidentId = res.data.data.id;

                    // 3. Create Solution
                    const solutionPayload = {
                        ...solutionData,
                        title: effectiveSolutionTitle,
                        incidentId: newIncidentId,
                        estimatedTime: null,
                        difficulty: 'medium',
                        toolsRequired: solutionData.toolsRequired.split('\n').map(t => t.trim()).filter(Boolean),
                    };
                    const solRes = await api.post<ApiResponse<any>>('/admin/solutions', solutionPayload);

                    // 4. Upload Files if any
                    if (solRes.data.success && solRes.data.data && selectedFiles.length > 0) {
                        const solutionId = solRes.data.data.id;
                        const formData = new FormData();
                        selectedFiles.forEach(file => {
                            formData.append('files', file);
                        });

                        await api.post(`/admin/solutions/${solutionId}/attachments`, formData, {
                            headers: { 'Content-Type': 'multipart/form-data' }
                        });
                    }

                    setExpandedIncidentId(newIncidentId);
                    setShowModal(false);
                    resetForm();
                    loadData();
                }
            }
        } catch (error) {
            console.error('Failed to save incident/solution:', error);
            alert('Failed to save. Please try again.');
        }
    };



    const getSystemName = (incident: Incident) => {
        // Use systemName from incident if available (for Technical users)
        if (incident.systemName) return incident.systemName;
        // Otherwise lookup in systems array (for Owner/Teamleader)
        if (incident.systemId) {
            return systems.find(c => c.id === incident.systemId)?.name || '-';
        }
        return '-';
    };

    return (
        <div>
            <div className="flex items-center justify-between mb-6">
                <h1 className="text-2xl font-bold text-white">Incidents</h1>
                {!isReadOnly && (
                    <button onClick={() => { resetForm(); setEditingIncident(null); setShowModal(true); }} className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg text-white">
                        <Plus className="h-4 w-4" /> Add Incident
                    </button>
                )}
            </div>

            <div className="relative mb-6">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-5 w-5 text-gray-500" />
                <input type="text" placeholder="Search incidents..." value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                    className="w-full pl-10 pr-4 py-2 bg-gray-900 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>

            <div className="bg-gray-900 rounded-xl border border-gray-800 overflow-hidden">
                <table className="w-full">
                    <thead>
                        <tr className="border-b border-gray-800">
                            <th className="w-10"></th>
                            <th className="text-left px-6 py-3 text-sm font-medium text-gray-400">Title</th>
                            <th className="text-left px-6 py-3 text-sm font-medium text-gray-400">System</th>
                            <th className="text-left px-6 py-3 text-sm font-medium text-gray-400">Priority</th>
                            <th className="text-left px-6 py-3 text-sm font-medium text-gray-400">Status</th>
                            {!isReadOnly && (
                                <th className="text-right px-6 py-3 text-sm font-medium text-gray-400">Actions</th>
                            )}
                        </tr>
                    </thead>
                    <tbody>
                        {isLoading ? <tr><td colSpan={6} className="px-6 py-8 text-center text-gray-400">Loading...</td></tr>
                            : incidents.length === 0 ? <tr><td colSpan={6} className="px-6 py-8 text-center text-gray-400">No incidents found</td></tr>
                                : incidents.map((incident) => (
                                    <Fragment key={incident.id}>
                                        <tr className={`border-b border-gray-800 last:border-0 ${expandedIncidentId === incident.id ? 'bg-gray-800/30' : ''}`}>
                                            <td className="px-6 py-4">
                                                <button
                                                    onClick={() => setExpandedIncidentId(expandedIncidentId === incident.id ? null : incident.id)}
                                                    className="p-1 hover:bg-gray-700 rounded text-gray-400 hover:text-white transition-colors"
                                                >
                                                    {expandedIncidentId === incident.id ? <ChevronDown className="h-5 w-5" /> : <ChevronRight className="h-5 w-5" />}
                                                </button>
                                            </td>
                                            <td className="px-6 py-4">
                                                <div
                                                    className="cursor-pointer"
                                                    onClick={() => setExpandedIncidentId(expandedIncidentId === incident.id ? null : incident.id)}
                                                >
                                                    <p className="text-white font-medium hover:text-blue-400 transition-colors">{incident.title}</p>
                                                    <p className="text-sm text-gray-400 truncate max-w-xs">{incident.description}</p>
                                                </div>
                                            </td>
                                            <td className="px-6 py-4 text-gray-300">{getSystemName(incident)}</td>
                                            <td className="px-6 py-4">
                                                <span className={`inline-flex px-2 py-1 text-xs font-medium rounded ${PRIORITY_COLORS[incident.priority]} text-white`}>{incident.priority}</span>
                                            </td>
                                            <td className="px-6 py-4">
                                                <span className={`inline-flex px-2 py-1 text-xs font-medium rounded ${incident.isActive ? 'bg-green-900 text-green-300' : 'bg-red-900 text-red-300'}`}>{incident.isActive ? 'Active' : 'Inactive'}</span>
                                            </td>
                                            {!isReadOnly && (
                                                <td className="px-6 py-4 text-right">
                                                    <button onClick={() => handleEdit(incident)} className="p-2 text-gray-400 hover:text-white"><Pencil className="h-4 w-4" /></button>
                                                    <button onClick={() => handleDelete(incident)} className="p-2 text-gray-400 hover:text-red-400"><Trash2 className="h-4 w-4" /></button>
                                                </td>
                                            )}
                                        </tr>
                                        {expandedIncidentId === incident.id && (
                                            <tr>
                                                <td colSpan={6} className="px-6 pb-6 pt-0 bg-gray-800/10 border-b border-gray-800">
                                                    <div className="pl-8 border-l-2 border-gray-700 ml-3">
                                                        <SolutionsManager incidentId={incident.id} />
                                                    </div>
                                                </td>
                                            </tr>
                                        )}
                                    </Fragment>
                                ))}
                    </tbody>
                </table>
            </div>

            {total > 20 && (
                <div className="flex justify-center gap-2 mt-4">
                    <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1} className="px-3 py-1 bg-gray-800 rounded text-gray-300 disabled:opacity-50">Previous</button>
                    <span className="px-3 py-1 text-gray-400">Page {page} of {Math.ceil(total / 20)}</span>
                    <button onClick={() => setPage(p => p + 1)} disabled={page >= Math.ceil(total / 20)} className="px-3 py-1 bg-gray-800 rounded text-gray-300 disabled:opacity-50">Next</button>
                </div>
            )}

            {showModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
                    <div className="bg-gray-900 rounded-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto border border-gray-700 shadow-2xl flex flex-col">
                        <div className="p-6 border-b border-gray-800">
                            <h2 className="text-xl font-bold text-white mb-2">{editingIncident ? 'Edit Incident' : 'Create Incident & Solution'}</h2>
                            {/* Tabs for Creation Mode */}
                            {!editingIncident && (
                                <div className="flex gap-4 mt-4">
                                    <button
                                        type="button"
                                        onClick={() => setActiveTab('incident')}
                                        className={`pb-2 text-sm font-medium transition-colors border-b-2 ${activeTab === 'incident' ? 'border-blue-500 text-blue-500' : 'border-transparent text-gray-400 hover:text-gray-300'}`}
                                    >
                                        1. Incident Details
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setActiveTab('solution')}
                                        className={`pb-2 text-sm font-medium transition-colors border-b-2 ${activeTab === 'solution' ? 'border-blue-500 text-blue-500' : 'border-transparent text-gray-400 hover:text-gray-300'}`}
                                    >
                                        2. Solution
                                    </button>
                                </div>
                            )}
                        </div>

                        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto">
                            {/* INCIDENT DETAILS TAB */}
                            <div className={activeTab === 'incident' ? 'block space-y-4' : 'hidden'}>
                                <input type="text" placeholder="Incident Title" value={formData.title} onChange={(e) => setFormData({ ...formData, title: e.target.value })} required className="w-full px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white focus:ring-2 focus:ring-blue-500 outline-none" />
                                <textarea placeholder="Description of the incident..." value={formData.description} onChange={(e) => setFormData({ ...formData, description: e.target.value })} rows={4} className="w-full px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white focus:ring-2 focus:ring-blue-500 outline-none" />

                                {user?.role !== 'technical' && (
                                    <div className="grid grid-cols-2 gap-4">
                                        <select value={formData.systemId} onChange={(e) => setFormData({ ...formData, systemId: e.target.value })} className="w-full px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white focus:ring-2 focus:ring-blue-500 outline-none">
                                            <option value="">Select System...</option>
                                            {systems.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                                        </select>
                                        <select value={formData.priority} onChange={(e) => setFormData({ ...formData, priority: e.target.value as Incident['priority'] })} className="w-full px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white focus:ring-2 focus:ring-blue-500 outline-none">
                                            <option value="">Select Priority...</option>
                                            <option value="low">Low</option>
                                            <option value="medium">Medium</option>
                                            <option value="high">High</option>
                                            <option value="urgent">Urgent </option>
                                            <option value="emergency">Emergency</option>
                                        </select>
                                    </div>
                                )}

                                <input type="text" placeholder="Keywords (comma separated)" value={formData.keywords} onChange={(e) => setFormData({ ...formData, keywords: e.target.value })} className="w-full px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white focus:ring-2 focus:ring-blue-500 outline-none" />

                                <label className="flex items-center gap-3 p-3 bg-gray-800 rounded-lg cursor-pointer">
                                    <input type="checkbox" checked={formData.isActive} onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })} className="w-5 h-5 rounded border-gray-600 text-blue-600 focus:ring-blue-500" />
                                    <span className="text-gray-200">Active Incident</span>
                                </label>
                            </div>

                            {/* SOLUTION DETAILS TAB (Only for creation or if we extend edit later) */}
                            <div className={activeTab === 'solution' ? 'block space-y-4' : 'hidden'}>
                                <div className="bg-blue-900/10 border border-blue-900/30 p-4 rounded-lg mb-4">
                                    <p className="text-sm text-blue-300">Solution details are required.</p>
                                </div>

                                {/* Solution Title Auto-generated from Incident Title, Input removed */}

                                <textarea placeholder="Solution Content *" value={solutionData.content} onChange={(e) => setSolutionData({ ...solutionData, content: e.target.value })} required rows={10} className="w-full px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white font-mono text-sm focus:ring-2 focus:ring-blue-500 outline-none" />

                                <div className="grid grid-cols-1 gap-4">
                                    <textarea placeholder="Tools Required (one per line)" value={solutionData.toolsRequired} onChange={(e) => setSolutionData({ ...solutionData, toolsRequired: e.target.value })} rows={3} className="w-full px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white focus:ring-2 focus:ring-blue-500 outline-none" />
                                </div>

                                {/* Attachments Section */}
                                <div className="space-y-3 pt-4 border-t border-gray-800">
                                    <h3 className="text-sm font-medium text-gray-300">Attachments (PDFs & Images)</h3>

                                    <div className="flex items-center gap-4">
                                        <label className="flex items-center gap-2 px-4 py-2 bg-gray-800 hover:bg-gray-700 border border-gray-700 rounded-lg cursor-pointer transition-colors text-sm text-gray-300">
                                            <div className="bg-blue-600 p-1 rounded-full"><Plus className="w-3 h-3 text-white" /></div>
                                            <span>Add Files</span>
                                            <input
                                                type="file"
                                                multiple
                                                accept="image/*,application/pdf"
                                                onChange={handleFileSelect}
                                                className="hidden"
                                            />
                                        </label>
                                        <span className="text-xs text-gray-500">Supported: PDF, JPG, PNG</span>
                                    </div>

                                    {/* Selected Files List */}
                                    {selectedFiles.length > 0 && (
                                        <div className="space-y-2 mt-2">
                                            {selectedFiles.map((file, index) => (
                                                <div key={index} className="flex items-center justify-between p-2 bg-gray-800 rounded border border-gray-700">
                                                    <div className="flex items-center gap-2 overflow-hidden">
                                                        <span className="text-xs font-medium px-1.5 py-0.5 rounded bg-gray-700 text-gray-300 uppercase">
                                                            {file.type.includes('pdf') ? 'PDF' : 'IMG'}
                                                        </span>
                                                        <span className="text-sm text-gray-300 truncate">{file.name}</span>
                                                        <span className="text-xs text-gray-500">({(file.size / 1024 / 1024).toFixed(2)} MB)</span>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={() => removeSelectedFile(index)}
                                                        className="text-gray-500 hover:text-red-400 p-1"
                                                    >
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>

                            <div className="flex gap-4 mt-6 pt-4 border-t border-gray-800">
                                <button type="button" onClick={() => setShowModal(false)} className="flex-1 px-4 py-3 bg-gray-800 hover:bg-gray-700 rounded-lg text-gray-300 font-medium transition-colors">Cancel</button>

                                {!editingIncident && activeTab === 'incident' ? (
                                    <button type="button" onClick={() => setActiveTab('solution')} className="flex-1 px-4 py-3 bg-blue-600 hover:bg-blue-700 rounded-lg text-white font-bold shadow-lg shadow-blue-900/20 transition-colors">
                                        Next: Add Solution &rarr;
                                    </button>
                                ) : (
                                    <button type="submit" className="flex-1 px-4 py-3 bg-green-600 hover:bg-green-700 rounded-lg text-white font-bold shadow-lg shadow-green-900/20 transition-colors">
                                        {editingIncident ? 'Update Incident' : 'Save Incident & Solution'}
                                    </button>
                                )}
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
