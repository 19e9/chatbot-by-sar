'use client';

import { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Eye, X } from 'lucide-react';
import api from '@/lib/api';
import { useAuthStore } from '@/store/authStore';
import type { ApiResponse, System, Incident } from '@/types';

const READ_ONLY_ROLES = ['manager', 'section_head', 'audit', 'l1_team_leader'];

export default function SystemsPage() {
    const { user } = useAuthStore();
    const isReadOnly = READ_ONLY_ROLES.includes(user?.role || '');
    const [systems, setSystems] = useState<System[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [showModal, setShowModal] = useState(false);
    const [editingSystem, setEditingSystem] = useState<System | null>(null);
    const [formData, setFormData] = useState({
        name: '',
        description: '',
        parentId: '',
        sortOrder: 0,
        isActive: true,
    });

    // State for viewing incidents
    const [viewingSystem, setViewingSystem] = useState<System | null>(null);
    const [systemIncidents, setSystemIncidents] = useState<Incident[]>([]);
    const [loadingIncidents, setLoadingIncidents] = useState(false);

    useEffect(() => {
        loadSystems();
    }, []);

    const loadSystems = async () => {
        setIsLoading(true);
        try {
            const response = await api.get<ApiResponse<System[]>>('/admin/systems');
            if (response.data.success && response.data.data) {
                setSystems(response.data.data);
            }
        } catch (error) {
            console.error('Failed to load systems:', error);
        } finally {
            setIsLoading(false);
        }
    };

    const loadSystemIncidents = async (systemId: string) => {
        setLoadingIncidents(true);
        try {
            const response = await api.get<ApiResponse<{ items: Incident[] }>>(`/admin/incidents?limit=100&systemId=${systemId}`);
            if (response.data.success && response.data.data) {
                setSystemIncidents(response.data.data.items);
            }
        } catch (error) {
            console.error('Failed to load system incidents:', error);
            setSystemIncidents([]);
        } finally {
            setLoadingIncidents(false);
        }
    };

    const handleViewIncidents = (system: System) => {
        setViewingSystem(system);
        loadSystemIncidents(system.id);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            const payload = {
                ...formData,
                parentId: formData.parentId || null,
            };
            if (editingSystem) {
                await api.put(`/admin/systems/${editingSystem.id}`, payload);
            } else {
                await api.post('/admin/systems', payload);
            }
            setShowModal(false);
            setEditingSystem(null);
            resetForm();
            loadSystems();
        } catch (error) {
            console.error('Failed to save system:', error);
        }
    };

    const handleEdit = (system: System) => {
        setEditingSystem(system);
        setFormData({
            name: system.name,
            description: system.description,
            parentId: system.parentId || '',
            sortOrder: system.sortOrder,
            isActive: system.isActive,
        });
        setShowModal(true);
    };

    const handleDelete = async (system: System) => {
        if (!confirm(`Are you sure you want to delete "${system.name}"?`)) return;
        try {
            await api.delete(`/admin/systems/${system.id}`);
            loadSystems();
        } catch (error) {
            console.error('Failed to delete system:', error);
        }
    };

    const resetForm = () => {
        setFormData({ name: '', description: '', parentId: '', sortOrder: 0, isActive: true });
    };

    return (
        <div>
            <div className="flex items-center justify-between mb-6">
                <h1 className="text-2xl font-bold text-white">Systems</h1>
                {!isReadOnly && (
                    <button
                        onClick={() => { resetForm(); setEditingSystem(null); setShowModal(true); }}
                        className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg text-white"
                    >
                        <Plus className="h-4 w-4" /> Add System
                    </button>
                )}
            </div>

            <div className="bg-gray-900 rounded-xl border border-gray-800 overflow-hidden">
                <table className="w-full">
                    <thead>
                        <tr className="border-b border-gray-800">
                            <th className="text-left px-6 py-3 text-sm font-medium text-gray-400">System Name</th>
                            <th className="text-left px-6 py-3 text-sm font-medium text-gray-400">Description</th>
                            <th className="text-left px-6 py-3 text-sm font-medium text-gray-400">Status</th>
                            <th className="text-right px-6 py-3 text-sm font-medium text-gray-400">Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        {isLoading ? (
                            <tr><td colSpan={4} className="px-6 py-8 text-center text-gray-400">Loading...</td></tr>
                        ) : systems.length === 0 ? (
                            <tr><td colSpan={4} className="px-6 py-8 text-center text-gray-400">No systems found</td></tr>
                        ) : (
                            systems.map((sys) => (
                                <tr key={sys.id} className="border-b border-gray-800 last:border-0">
                                    <td className="px-6 py-4 text-white font-medium">{sys.name}</td>
                                    <td className="px-6 py-4 text-gray-400">{sys.description || '-'}</td>
                                    <td className="px-6 py-4">
                                        <span className={`inline-flex px-2 py-1 text-xs font-medium rounded ${sys.isActive ? 'bg-green-900 text-green-300' : 'bg-red-900 text-red-300'}`}>
                                            {sys.isActive ? 'Active' : 'Inactive'}
                                        </span>
                                    </td>
                                    <td className="px-6 py-4 text-right">
                                        <button onClick={() => handleViewIncidents(sys)} className="p-2 text-gray-400 hover:text-white" title="View Incidents">
                                            <Eye className="h-4 w-4" />
                                        </button>
                                        {!isReadOnly && (
                                            <>
                                                <button onClick={() => handleEdit(sys)} className="p-2 text-gray-400 hover:text-white">
                                                    <Pencil className="h-4 w-4" />
                                                </button>
                                                <button onClick={() => handleDelete(sys)} className="p-2 text-gray-400 hover:text-red-400">
                                                    <Trash2 className="h-4 w-4" />
                                                </button>
                                            </>
                                        )}
                                    </td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>

            {/* Edit/Create Modal */}
            {showModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
                    <div className="bg-gray-900 rounded-xl p-6 w-full max-w-md border border-gray-700">
                        <h2 className="text-xl font-bold text-white mb-4">
                            {editingSystem ? 'Edit System' : 'Add System'}
                        </h2>
                        <form onSubmit={handleSubmit} className="space-y-4">
                            <input
                                type="text"
                                placeholder="System Name"
                                value={formData.name}
                                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                required
                                className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white"
                            />
                            <textarea
                                placeholder="Description"
                                value={formData.description}
                                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                                rows={3}
                                className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white"
                            />
                            <select
                                value={formData.parentId}
                                onChange={(e) => setFormData({ ...formData, parentId: e.target.value })}
                                className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white"
                            >
                                <option value="">No Parent System</option>
                                {systems.filter(c => c.id !== editingSystem?.id).map(c => (
                                    <option key={c.id} value={c.id}>{c.name}</option>
                                ))}
                            </select>
                            <input
                                type="number"
                                placeholder="Sort Order"
                                value={formData.sortOrder}
                                onChange={(e) => setFormData({ ...formData, sortOrder: parseInt(e.target.value) || 0 })}
                                className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white"
                            />
                            <label className="flex items-center gap-2 text-gray-300">
                                <input
                                    type="checkbox"
                                    checked={formData.isActive}
                                    onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
                                />
                                Active
                            </label>
                            <div className="flex gap-3">
                                <button type="button" onClick={() => setShowModal(false)} className="flex-1 px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg text-white">Cancel</button>
                                <button type="submit" className="flex-1 px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg text-white">{editingSystem ? 'Update' : 'Create'}</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* View Incidents Modal */}
            {viewingSystem && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                    <div className="bg-gray-900 rounded-xl p-6 w-full max-w-4xl max-h-[80vh] overflow-y-auto border border-gray-700">
                        <div className="flex items-center justify-between mb-4">
                            <h2 className="text-xl font-bold text-white">
                                Incidents in &quot;{viewingSystem.name}&quot;
                            </h2>
                            <button onClick={() => setViewingSystem(null)} className="p-2 text-gray-400 hover:text-white">
                                <X className="h-5 w-5" />
                            </button>
                        </div>

                        {loadingIncidents ? (
                            <div className="text-center py-8 text-gray-400">Loading incidents...</div>
                        ) : systemIncidents.length === 0 ? (
                            <div className="text-center py-8 text-gray-400">No incidents found in this system</div>
                        ) : (
                            <div className="space-y-3">
                                {systemIncidents.map((incident) => (
                                    <div key={incident.id} className="bg-gray-800 rounded-lg p-4 border border-gray-700">
                                        <div className="flex items-start justify-between">
                                            <div className="flex-1">
                                                <h3 className="text-white font-medium mb-1">{incident.title}</h3>
                                                <p className="text-sm text-gray-400 mb-2">{incident.description}</p>
                                                <div className="flex items-center gap-2">
                                                    <span className={`inline-flex px-2 py-1 text-xs font-medium rounded ${incident.priority === 'emergency' ? 'bg-red-600' :
                                                        incident.priority === 'urgent' ? 'bg-red-500' :
                                                            incident.priority === 'high' ? 'bg-orange-500' :
                                                                incident.priority === 'medium' ? 'bg-blue-600' : 'bg-green-600'
                                                        } text-white`}>
                                                        {incident.priority}
                                                    </span>
                                                    <span className={`inline-flex px-2 py-1 text-xs font-medium rounded ${incident.isActive ? 'bg-green-900 text-green-300' : 'bg-red-900 text-red-300'
                                                        }`}>
                                                        {incident.isActive ? 'Active' : 'Inactive'}
                                                    </span>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
