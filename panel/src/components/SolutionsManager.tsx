import { useState, useEffect } from 'react';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import api, { getFileUrl } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';
import type { ApiResponse, Solution } from '@/types';

const DIFFICULTY_COLORS: Record<string, string> = {
    easy: 'bg-green-600', medium: 'bg-yellow-600', hard: 'bg-red-600'
};

interface SolutionsManagerProps {
    incidentId: string;
}

const READ_ONLY_ROLES = ['manager', 'section_head', 'audit', 'l1_team_leader'];

export default function SolutionsManager({ incidentId }: SolutionsManagerProps) {
    const { user } = useAuthStore();
    const isReadOnly = READ_ONLY_ROLES.includes(user?.role || '');
    const [solution, setSolution] = useState<Solution | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [showModal, setShowModal] = useState(false);
    const [formData, setFormData] = useState({
        title: '', content: '', estimatedTime: '',
        difficulty: 'medium' as Solution['difficulty'],
        toolsRequired: '', isActive: true
    });

    const [selectedFiles, setSelectedFiles] = useState<File[]>([]);

    useEffect(() => {
        loadSolution();
    }, [incidentId]);

    const loadSolution = async () => {
        setIsLoading(true);
        try {
            const res = await api.get<ApiResponse<Solution[]>>('/admin/solutions');
            if (res.data.success && res.data.data) {
                // Find the first solution for this incident
                const incidentSolution = res.data.data.find(s => s.incidentId === incidentId);
                setSolution(incidentSolution || null);
            }
        } catch (error) {
            console.error('Failed to load solution:', error);
        } finally {
            setIsLoading(false);
        }
    };

    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files) {
            setSelectedFiles(prev => [...prev, ...Array.from(e.target.files!)]);
        }
    };

    const removeSelectedFile = (index: number) => {
        setSelectedFiles(prev => prev.filter((_, i) => i !== index));
    };

    const handleDeleteAttachment = async (attachmentId: string) => {
        if (!solution || !confirm('Are you sure you want to delete this attachment?')) return;
        try {
            await api.delete(`/admin/solutions/${solution.id}/attachments/${attachmentId}`);
            // Refresh solution to get updated list
            loadSolution();
        } catch (error) {
            console.error('Failed to delete attachment:', error);
            alert('Failed to delete attachment');
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            const payload = {
                ...formData,
                incidentId: incidentId,
                estimatedTime: formData.estimatedTime ? parseInt(formData.estimatedTime) : null,
                toolsRequired: formData.toolsRequired.split('\n').map(t => t.trim()).filter(Boolean),
            };

            let solutionId = solution?.id;

            if (solution) {
                await api.put(`/admin/solutions/${solution.id}`, payload);
            } else {
                const res = await api.post<ApiResponse<Solution>>('/admin/solutions', payload);
                if (res.data.success && res.data.data) {
                    solutionId = res.data.data.id;
                }
            }

            // Upload files if any
            if (solutionId && selectedFiles.length > 0) {
                const formData = new FormData();
                selectedFiles.forEach(file => {
                    formData.append('files', file);
                });

                await api.post(`/admin/solutions/${solutionId}/attachments`, formData, {
                    headers: { 'Content-Type': 'multipart/form-data' }
                });
            }

            setShowModal(false);
            resetForm();
            loadSolution();
        } catch (error) {
            console.error('Failed to save solution:', error);
            alert('Failed to save solution');
        }
    };

    const handleEdit = () => {
        if (!solution) return;
        setFormData({
            title: solution.title,
            content: solution.content,
            estimatedTime: solution.estimatedTime?.toString() || '',
            difficulty: solution.difficulty,
            toolsRequired: solution.toolsRequired.join('\n'),

            isActive: solution.isActive,
        });
        setSelectedFiles([]);
        setShowModal(true);
    };

    const handleAdd = () => {
        resetForm();
        setShowModal(true);
    };

    const handleDelete = async () => {
        if (!solution || !confirm(`Are you sure you want to delete the solution "${solution.title}"?`)) return;
        try {
            await api.delete(`/admin/solutions/${solution.id}`);
            setSolution(null);
        } catch (error) {
            console.error('Failed to delete solution:', error);
        }
    };

    const resetForm = () => {
        setFormData({ title: '', content: '', estimatedTime: '', difficulty: 'medium', toolsRequired: '', isActive: true });
        setSelectedFiles([]);
    };

    if (isLoading) return <div className="text-center py-4 text-gray-400">Loading solution...</div>;

    return (
        <div className="bg-gray-800/50 p-6 rounded-lg mt-4 border border-gray-700">
            {!solution ? (
                <div className="text-center py-8">
                    <p className="text-gray-400 mb-4">No solution defined for this incident yet.</p>
                    {!isReadOnly && (
                        <button onClick={handleAdd} className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg text-white mx-auto">
                            <Plus className="h-5 w-5" /> Add Solution
                        </button>
                    )}
                </div>
            ) : (
                <div>
                    <div className="flex justify-between items-start mb-6">
                        <div>
                            <h3 className="text-xl font-bold text-white">{solution.title}</h3>
                            <div className="flex items-center gap-3 mt-2 text-sm text-gray-400">
                                <span className={solution.isActive ? 'text-green-400' : 'text-red-400'}>{solution.isActive ? 'Active' : 'Inactive'}</span>
                            </div>
                        </div>
                        {!isReadOnly && (
                            <div className="flex gap-2">
                                <button onClick={handleEdit} className="flex items-center gap-2 px-3 py-1.5 bg-gray-700 hover:bg-gray-600 rounded text-sm text-white">
                                    <Pencil className="h-4 w-4" /> Edit
                                </button>
                                <button onClick={handleDelete} className="flex items-center gap-2 px-3 py-1.5 bg-red-900/50 hover:bg-red-900 rounded text-sm text-red-200 border border-red-900">
                                    <Trash2 className="h-4 w-4" /> Delete
                                </button>
                            </div>
                        )}
                    </div>

                    <div className="bg-gray-900 rounded-lg p-5 border border-gray-800 font-mono text-sm text-gray-300 whitespace-pre-wrap leading-relaxed">
                        {solution.content}
                    </div>

                    {/* Images Display (uploaded via /images endpoint) */}
                    {solution.images && solution.images.length > 0 && (
                        <div className="mt-6">
                            <h4 className="text-gray-400 font-medium mb-3 uppercase text-xs tracking-wider">Images</h4>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                                {solution.images.map((img) => (
                                    <div key={img.id} className="bg-gray-900 border border-gray-700 rounded-lg overflow-hidden">
                                        <a href={getFileUrl(img.url)} target="_blank" rel="noopener noreferrer">
                                            <img
                                                src={getFileUrl(img.url)}
                                                alt={img.filename}
                                                className="w-full h-40 object-cover hover:opacity-90 transition-opacity"
                                            />
                                        </a>
                                        {img.caption && <p className="text-xs text-gray-400 p-2">{img.caption}</p>}
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Attachments Display (uploaded via /attachments endpoint) */}
                    {solution.attachments && solution.attachments.length > 0 && (
                        <div className="mt-6">
                            <h4 className="text-gray-400 font-medium mb-3 uppercase text-xs tracking-wider">Attachments</h4>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                                {solution.attachments.map((att) => {
                                    const isImage = att.type === 'image' || att.mimeType?.startsWith('image/');
                                    return (
                                        <div key={att.id} className="bg-gray-900 border border-gray-700 rounded-lg overflow-hidden">
                                            {isImage ? (
                                                <a href={getFileUrl(att.url)} target="_blank" rel="noopener noreferrer">
                                                    <img
                                                        src={getFileUrl(att.url)}
                                                        alt={att.filename}
                                                        className="w-full h-40 object-cover hover:opacity-90 transition-opacity"
                                                    />
                                                    <p className="text-xs text-gray-400 p-2 truncate">{att.filename}</p>
                                                </a>
                                            ) : (
                                                <div className="flex items-center gap-3 p-3">
                                                    <div className={`p-2 rounded flex-shrink-0 ${att.type === 'pdf' ? 'bg-red-900/20 text-red-400' : 'bg-blue-900/20 text-blue-400'}`}>
                                                        {att.type === 'pdf' ? (
                                                            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 2H7a2 2 0 00-2 2v14a2 2 0 002 2z" /></svg>
                                                        ) : (
                                                            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" /></svg>
                                                        )}
                                                    </div>
                                                    <div className="flex flex-col min-w-0">
                                                        <a href={getFileUrl(att.url)} target="_blank" rel="noopener noreferrer" className="text-sm font-medium text-blue-400 hover:underline truncate">{att.filename}</a>
                                                        <span className="text-xs text-gray-500">{att.size ? `${(att.size / 1024 / 1024).toFixed(2)} MB` : ''}</span>
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    {(solution.toolsRequired.length > 0) && (
                        <div className="grid grid-cols-1 gap-6 mt-6">
                            {solution.toolsRequired.length > 0 && (
                                <div className="bg-gray-900/50 rounded-lg p-4 border border-gray-800">
                                    <h4 className="text-gray-400 font-medium mb-2 uppercase text-xs tracking-wider">Tools Required</h4>
                                    <ul className="list-disc list-inside text-gray-300 space-y-1">
                                        {solution.toolsRequired.map((tool, i) => <li key={i}>{tool}</li>)}
                                    </ul>
                                </div>
                            )}

                        </div>
                    )}
                </div>
            )}

            {showModal && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
                    <div className="bg-gray-900 rounded-xl p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto border border-gray-700 shadow-2xl">
                        <h2 className="text-xl font-bold text-white mb-6">{solution ? 'Edit Solution' : 'Add Solution'}</h2>
                        <form onSubmit={handleSubmit} className="space-y-6">
                            <div className="space-y-4">
                                <div>
                                    <label className="block text-sm font-medium text-gray-400 mb-1">Title</label>
                                    <input type="text" placeholder="Solution Title" value={formData.title} onChange={(e) => setFormData({ ...formData, title: e.target.value })} required className="w-full px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all" />
                                </div>

                                <div>
                                    <label className="block text-sm font-medium text-gray-400 mb-1">Content (Markdown)</label>
                                    <textarea placeholder="Step-by-step instructions..." value={formData.content} onChange={(e) => setFormData({ ...formData, content: e.target.value })} rows={12} required className="w-full px-4 py-3 bg-gray-800 border border-gray-700 rounded-lg text-white font-mono text-sm focus:ring-2 focus:ring-blue-500 outline-none" />
                                </div>

                                {/* Attachment Management in Edit Modal */}
                                <div>
                                    <label className="block text-sm font-medium text-gray-400 mb-2">Attachments</label>

                                    {/* Existing Attachments List (Deletable) */}
                                    {solution && solution.attachments && solution.attachments.length > 0 && (
                                        <div className="space-y-2 mb-4">
                                            {solution.attachments.map((att) => (
                                                <div key={att.id} className="flex items-center justify-between p-2 bg-gray-800 border border-gray-700 rounded">
                                                    <div className="flex items-center gap-2">
                                                        <span className={`text-xs px-1.5 py-0.5 rounded ${att.type === 'pdf' ? 'bg-red-900/30 text-red-300' : 'bg-blue-900/30 text-blue-300'}`}>
                                                            {att.type === 'pdf' ? 'PDF' : 'IMG'}
                                                        </span>
                                                        <span className="text-sm text-gray-300 truncate max-w-[200px]">{att.filename}</span>
                                                    </div>
                                                    <button type="button" onClick={() => handleDeleteAttachment(att.id)} className="text-gray-500 hover:text-red-400 p-1">
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    )}

                                    {/* New File Input */}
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
                                    </div>

                                    {/* Selected New Files */}
                                    {selectedFiles.length > 0 && (
                                        <div className="space-y-2 mt-2">
                                            {selectedFiles.map((file, index) => (
                                                <div key={index} className="flex items-center justify-between p-2 bg-gray-800 rounded border border-gray-700">
                                                    <div className="flex items-center gap-2">
                                                        <span className="text-sm text-gray-300 truncate">{file.name}</span>
                                                        <span className="text-xs text-gray-500">({(file.size / 1024 / 1024).toFixed(2)} MB)</span>
                                                    </div>
                                                    <button type="button" onClick={() => removeSelectedFile(index)} className="text-gray-500 hover:text-red-400 p-1">
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>


                                <div>
                                    <label className="block text-sm font-medium text-gray-400 mb-1">Tools Required (one per line)</label>
                                    <textarea placeholder="List tools..." value={formData.toolsRequired} onChange={(e) => setFormData({ ...formData, toolsRequired: e.target.value })} rows={4} className="w-full px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white focus:ring-2 focus:ring-blue-500 outline-none" />
                                </div>

                                <label className="flex items-center gap-3 p-3 bg-gray-800 rounded-lg cursor-pointer hover:bg-gray-750 transition-colors">
                                    <input type="checkbox" checked={formData.isActive} onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })} className="w-5 h-5 rounded border-gray-600 text-blue-600 focus:ring-blue-500 focus:ring-offset-gray-900" />
                                    <span className="text-gray-200">Active / Published</span>
                                </label>
                            </div>

                            <div className="flex gap-4 pt-4 border-t border-gray-800">
                                <button type="button" onClick={() => setShowModal(false)} className="flex-1 px-4 py-2.5 bg-gray-800 hover:bg-gray-700 rounded-lg text-gray-300 font-medium transition-colors">Cancel</button>
                                <button type="submit" className="flex-1 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 rounded-lg text-white font-medium shadow-lg shadow-blue-900/20 transition-colors">{solution ? 'Update Solution' : 'Create Solution'}</button>
                            </div>
                        </form>
                    </div>
                </div >
            )
            }
        </div >
    );
}
