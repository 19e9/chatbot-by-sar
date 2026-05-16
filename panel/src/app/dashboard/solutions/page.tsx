'use client';

import { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Search } from 'lucide-react';
import api from '@/lib/api';
import type { ApiResponse, Solution, Incident, PaginatedResponse } from '@/types';

const DIFFICULTY_COLORS: Record<string, string> = {
    easy: 'bg-green-600', medium: 'bg-yellow-600', hard: 'bg-red-600'
};

export default function SolutionsPage() {
    const [solutions, setSolutions] = useState<Solution[]>([]);
    const [incidents, setIncidents] = useState<Incident[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [showModal, setShowModal] = useState(false);
    const [editingSolution, setEditingSolution] = useState<Solution | null>(null);
    const [formData, setFormData] = useState({
        incidentId: '', title: '', content: '', estimatedTime: '',
        difficulty: 'medium' as Solution['difficulty'],
        toolsRequired: '', isActive: true
    });

    useEffect(() => { loadData(); }, []);

    const loadData = async () => {
        setIsLoading(true);
        try {
            const [solRes, incidentsRes] = await Promise.all([
                api.get<ApiResponse<Solution[]>>('/admin/solutions'),
                api.get<ApiResponse<PaginatedResponse<Incident>>>('/admin/incidents?limit=100'),
            ]);
            if (solRes.data.success && solRes.data.data) {
                console.log('Solutions loaded:', solRes.data.data);
                setSolutions(solRes.data.data);
            }
            if (incidentsRes.data.success && incidentsRes.data.data) {
                console.log('Incidents loaded:', incidentsRes.data.data.items);
                setIncidents(incidentsRes.data.data.items);
            }
        } catch (error) {
            console.error('Failed to load data:', error);
        } finally {
            setIsLoading(false);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            const payload = {
                ...formData,
                estimatedTime: formData.estimatedTime ? parseInt(formData.estimatedTime) : null,
                toolsRequired: formData.toolsRequired.split('\n').map(t => t.trim()).filter(Boolean),

            };
            if (editingSolution) {
                await api.put(`/admin/solutions/${editingSolution.id}`, payload);
            } else {
                await api.post('/admin/solutions', payload);
            }
            setShowModal(false);
            setEditingSolution(null);
            resetForm();
            loadData();
        } catch (error) {
            console.error('Failed to save solution:', error);
        }
    };

    const handleEdit = (solution: Solution) => {
        setEditingSolution(solution);
        setFormData({
            incidentId: solution.incidentId,
            title: solution.title,
            content: solution.content,
            estimatedTime: solution.estimatedTime?.toString() || '',
            difficulty: solution.difficulty,
            toolsRequired: solution.toolsRequired.join('\n'),
            isActive: solution.isActive,
        });
        setShowModal(true);
    };

    const handleDelete = async (solution: Solution) => {
        if (!confirm(`Are you sure you want to delete "${solution.title}"?`)) return;
        try {
            await api.delete(`/admin/solutions/${solution.id}`);
            loadData();
        } catch (error) {
            console.error('Failed to delete solution:', error);
        }
    };

    const resetForm = () => {
        setFormData({ incidentId: '', title: '', content: '', estimatedTime: '', difficulty: 'medium', toolsRequired: '', isActive: true });
    };

    const getIncidentName = (id: string) => incidents.find(i => i.id === id)?.title || 'Unknown Incident';

    const filteredSolutions = solutions.filter(s =>
        s.title.toLowerCase().includes(search.toLowerCase()) ||
        s.content.toLowerCase().includes(search.toLowerCase())
    );

    return (
        <div>
            <div className="flex items-center justify-between mb-6">
                <h1 className="text-2xl font-bold text-white">Solutions</h1>
                <button onClick={() => { resetForm(); setEditingSolution(null); setShowModal(true); }} className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg text-white">
                    <Plus className="h-4 w-4" /> Add Solution
                </button>
            </div>

            <div className="relative mb-6">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-5 w-5 text-gray-500" />
                <input type="text" placeholder="Search solutions..." value={search} onChange={(e) => setSearch(e.target.value)}
                    className="w-full pl-10 pr-4 py-2 bg-gray-900 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>

            <div className="bg-gray-900 rounded-xl border border-gray-800 overflow-hidden">
                <table className="w-full">
                    <thead>
                        <tr className="border-b border-gray-800">
                            <th className="text-left px-6 py-3 text-sm font-medium text-gray-400">Solution</th>
                            <th className="text-left px-6 py-3 text-sm font-medium text-gray-400">Incident</th>
                            <th className="text-left px-6 py-3 text-sm font-medium text-gray-400">Difficulty</th>
                            <th className="text-left px-6 py-3 text-sm font-medium text-gray-400">Time</th>
                            <th className="text-right px-6 py-3 text-sm font-medium text-gray-400">Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        {isLoading ? <tr><td colSpan={5} className="px-6 py-8 text-center text-gray-400">Loading...</td></tr>
                            : filteredSolutions.length === 0 ? <tr><td colSpan={5} className="px-6 py-8 text-center text-gray-400">No solutions found</td></tr>
                                : filteredSolutions.map((solution) => (
                                    <tr key={solution.id} className="border-b border-gray-800 last:border-0">
                                        <td className="px-6 py-4">
                                            <p className="text-white font-medium">{solution.title}</p>
                                            <p className="text-sm text-gray-400 truncate max-w-xs">{solution.content.substring(0, 60)}...</p>
                                        </td>
                                        <td className="px-6 py-4 text-gray-300 max-w-[200px] truncate">{getIncidentName(solution.incidentId)}</td>
                                        <td className="px-6 py-4">
                                            <span className={`inline-flex px-2 py-1 text-xs font-medium rounded ${DIFFICULTY_COLORS[solution.difficulty]} text-white capitalize`}>{solution.difficulty}</span>
                                        </td>
                                        <td className="px-6 py-4 text-gray-300">{solution.estimatedTime ? `${solution.estimatedTime} min` : '-'}</td>
                                        <td className="px-6 py-4 text-right">
                                            <button onClick={() => handleEdit(solution)} className="p-2 text-gray-400 hover:text-white"><Pencil className="h-4 w-4" /></button>
                                            <button onClick={() => handleDelete(solution)} className="p-2 text-gray-400 hover:text-red-400"><Trash2 className="h-4 w-4" /></button>
                                        </td>
                                    </tr>
                                ))}
                    </tbody>
                </table>
            </div>

            {showModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                    <div className="bg-gray-900 rounded-xl p-6 w-full max-w-lg max-h-[90vh] overflow-y-auto border border-gray-700">
                        <h2 className="text-xl font-bold text-white mb-4">{editingSolution ? 'Edit Solution' : 'Add Solution'}</h2>
                        <form onSubmit={handleSubmit} className="space-y-4">
                            <select value={formData.incidentId} onChange={(e) => setFormData({ ...formData, incidentId: e.target.value })} required className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white">
                                <option value="">Select Incident</option>
                                {incidents.map(i => <option key={i.id} value={i.id}>{i.title}</option>)}
                            </select>
                            <input type="text" placeholder="Title" value={formData.title} onChange={(e) => setFormData({ ...formData, title: e.target.value })} required className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white" />
                            <textarea placeholder="Solution content (markdown supported)" value={formData.content} onChange={(e) => setFormData({ ...formData, content: e.target.value })} rows={8} required className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white font-mono text-sm" />
                            <div className="grid grid-cols-2 gap-4">
                                <input type="number" placeholder="Estimated Time (min)" value={formData.estimatedTime} onChange={(e) => setFormData({ ...formData, estimatedTime: e.target.value })} className="px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white" />
                                <select value={formData.difficulty} onChange={(e) => setFormData({ ...formData, difficulty: e.target.value as Solution['difficulty'] })} className="px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white">
                                    <option value="easy">Easy</option>
                                    <option value="medium">Medium</option>
                                    <option value="hard">Hard</option>
                                </select>
                            </div>
                            <textarea placeholder="Tools Required (one per line)" value={formData.toolsRequired} onChange={(e) => setFormData({ ...formData, toolsRequired: e.target.value })} rows={3} className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white" />

                            <label className="flex items-center gap-2 text-gray-300">
                                <input type="checkbox" checked={formData.isActive} onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })} /> Active
                            </label>
                            <div className="flex gap-3">
                                <button type="button" onClick={() => setShowModal(false)} className="flex-1 px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg text-white">Cancel</button>
                                <button type="submit" className="flex-1 px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg text-white">{editingSolution ? 'Update' : 'Create'}</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
