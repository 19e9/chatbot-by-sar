'use client';

import { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Search } from 'lucide-react';
import api from '@/lib/api';
import type { ApiResponse, PaginatedResponse, User } from '@/types';
import { useAuthStore } from '@/store/authStore';

interface SystemItem {
    id: string;
    name: string;
    description?: string;
}

export default function UsersPage() {
    const { user: currentUser } = useAuthStore();
    const [users, setUsers] = useState<User[]>([]);
    const [systems, setSystems] = useState<SystemItem[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [showModal, setShowModal] = useState(false);
    const [editingUser, setEditingUser] = useState<User | null>(null);
    const [formData, setFormData] = useState({
        email: '',
        password: '',
        firstName: '',
        lastName: '',
        idNumber: '',
        role: 'teammember' as User['role'],
        city: undefined as User['city'],
        assignedSystemId: undefined as string | undefined,
        isActive: true,
    });

    useEffect(() => {
        loadUsers();
        loadSystems();
    }, []);

    const loadSystems = async () => {
        try {
            const response = await api.get<ApiResponse<SystemItem[]>>('/admin/systems');
            if (response.data.success && response.data.data) {
                setSystems(response.data.data);
            }
        } catch (error) {
            console.error('Failed to load systems:', error);
        }
    };

    const loadUsers = async () => {
        setIsLoading(true);
        try {
            const response = await api.get<ApiResponse<PaginatedResponse<User>>>('/admin/users?limit=100');
            if (response.data.success && response.data.data) {
                setUsers(response.data.data.items);
            }
        } catch (error) {
            console.error('Failed to load users:', error);
        } finally {
            setIsLoading(false);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            if (editingUser) {
                // Build a clean payload with only changed/valid fields
                const payload: Record<string, unknown> = {};

                if (formData.email && formData.email !== editingUser.email) payload.email = formData.email;
                if (formData.password) payload.password = formData.password;
                if (formData.firstName && formData.firstName !== editingUser.firstName) payload.firstName = formData.firstName;
                if (formData.lastName && formData.lastName !== editingUser.lastName) payload.lastName = formData.lastName;
                if (formData.idNumber) payload.idNumber = formData.idNumber;
                if (formData.role !== editingUser.role && formData.role !== 'system_owner') payload.role = formData.role;
                if (formData.city) payload.city = formData.city;
                if (formData.assignedSystemId) payload.assignedSystemId = formData.assignedSystemId;
                if (formData.isActive !== editingUser.isActive) payload.isActive = formData.isActive;

                await api.put(`/admin/users/${editingUser.id}`, payload);
            } else {
                // For new users, build clean payload
                const payload: Record<string, unknown> = {
                    email: formData.email,
                    password: formData.password,
                    firstName: formData.firstName,
                    lastName: formData.lastName,
                    role: formData.role,
                    idNumber: formData.idNumber,
                    isActive: formData.isActive,
                };
                if (formData.role === 'teamleader' && formData.city) {
                    payload.city = formData.city;
                }
                if (formData.role === 'technical' && formData.assignedSystemId) {
                    payload.assignedSystemId = formData.assignedSystemId;
                }

                await api.post('/admin/users', payload);
            }
            setShowModal(false);
            setEditingUser(null);
            resetForm();
            loadUsers();
        } catch (error: any) {
            const msg = error?.response?.data?.message || error?.message || 'Failed to save user';
            console.error('Failed to save user:', msg, error);
            alert(`Error: ${msg}`);
        }
    };

    const handleEdit = (user: User) => {
        setEditingUser(user);
        setFormData({
            email: user.email,
            password: '',
            firstName: user.firstName,
            lastName: user.lastName,
            idNumber: user.idNumber || '',
            role: user.role,
            city: user.city,
            assignedSystemId: typeof user.assignedSystemId === 'object' && user.assignedSystemId !== null ? (user.assignedSystemId as any)._id : user.assignedSystemId,
            isActive: user.isActive,
        });
        setShowModal(true);
    };

    const handleDelete = async (user: User) => {
        if (!confirm(`Are you sure you want to delete ${user.email}?`)) return;
        try {
            await api.delete(`/admin/users/${user.id}`);
            loadUsers();
        } catch (error) {
            console.error('Failed to delete user:', error);
        }
    };

    const resetForm = () => {
        setFormData({
            email: '',
            password: '',
            firstName: '',
            lastName: '',
            idNumber: '',
            role: 'teammember',
            city: undefined,
            assignedSystemId: undefined,
            isActive: true,
        });
    };

    const filteredUsers = users.filter(
        (user) =>
            user.email.toLowerCase().includes(search.toLowerCase()) ||
            user.firstName.toLowerCase().includes(search.toLowerCase()) ||
            user.lastName.toLowerCase().includes(search.toLowerCase())
    );

    const isReadOnly = currentUser?.role === 'manager' || currentUser?.role === 'section_head' || currentUser?.role === 'audit' || currentUser?.role === 'l1_team_leader';

    const roleColors: Record<string, string> = {
        system_owner: 'bg-purple-600',
        teamleader: 'bg-blue-600',
        l1_team_leader: 'bg-blue-500',
        teammember: 'bg-green-600',
        technical: 'bg-green-600',
        manager: 'bg-indigo-600',
        section_head: 'bg-teal-600',
        audit: 'bg-amber-600',
    };

    return (
        <div>
            <div className="flex items-center justify-between mb-6">
                <h1 className="text-2xl font-bold text-white">Users</h1>
                {!isReadOnly && (
                    <button
                        onClick={() => { resetForm(); setEditingUser(null); setShowModal(true); }}
                        className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg text-white transition-colors"
                    >
                        <Plus className="h-4 w-4" /> Add User
                    </button>
                )}
            </div>

            {/* Search */}
            <div className="relative mb-6">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-5 w-5 text-gray-500" />
                <input
                    type="text"
                    placeholder="Search users..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="w-full pl-10 pr-4 py-2 bg-gray-900 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
            </div>

            {/* Table */}
            <div className="bg-gray-900 rounded-xl border border-gray-800 overflow-hidden">
                <table className="w-full">
                    <thead>
                        <tr className="border-b border-gray-800">
                            <th className="text-left px-6 py-3 text-sm font-medium text-gray-400">User</th>
                            <th className="text-left px-6 py-3 text-sm font-medium text-gray-400">ID No</th>
                            <th className="text-left px-6 py-3 text-sm font-medium text-gray-400">Role</th>
                            <th className="text-left px-6 py-3 text-sm font-medium text-gray-400">Status</th>
                            {!isReadOnly && <th className="text-right px-6 py-3 text-sm font-medium text-gray-400">Actions</th>}
                        </tr>
                    </thead>
                    <tbody>
                        {isLoading ? (
                            <tr>
                                <td colSpan={5} className="px-6 py-8 text-center text-gray-400">Loading...</td>
                            </tr>
                        ) : filteredUsers.length === 0 ? (
                            <tr>
                                <td colSpan={5} className="px-6 py-8 text-center text-gray-400">No users found</td>
                            </tr>
                        ) : (
                            filteredUsers.map((user) => (
                                <tr key={user.id} className="border-b border-gray-800 last:border-0">
                                    <td className="px-6 py-4">
                                        <div>
                                            <p className="text-white font-medium">{user.firstName} {user.lastName}</p>
                                            <p className="text-sm text-gray-400">{user.email}</p>
                                        </div>
                                    </td>
                                    <td className="px-8 py-4">
                                        <div>
                                            <span className="text-gray-300 font-mono text-sm">{user.idNumber || '-'}</span>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4">
                                        <div>
                                            <span className={`inline-flex px-2 py-1 text-xs font-medium rounded ${roleColors[user.role] || 'bg-gray-600'} text-white`}>
                                                {user.role === 'teamleader' ? 'Team Leader'
                                                    : user.role === 'l1_team_leader' ? 'L1 Team Leader'
                                                        : user.role === 'teammember' ? 'Team Member'
                                                            : user.role === 'section_head' ? 'Section Head'
                                                                : user.role === 'system_owner' ? 'System Owner'
                                                                    : user.role.charAt(0).toUpperCase() + user.role.slice(1)}
                                            </span>
                                            {user.role === 'teamleader' && user.city && (
                                                <span className="ml-2 inline-flex px-2 py-1 text-xs font-medium rounded bg-gray-700 text-gray-300">
                                                    {user.city}
                                                </span>
                                            )}
                                            {user.role === 'teammember' && user.createdBy && typeof user.createdBy === 'object' && 'city' in user.createdBy && user.createdBy.city && (
                                                <span className="ml-2 inline-flex px-2 py-1 text-xs font-medium rounded bg-purple-900 text-purple-300" title={`Team Leader: ${user.createdBy.firstName} ${user.createdBy.lastName}`}>
                                                    {user.createdBy.city}
                                                </span>
                                            )}
                                            {user.role === 'technical' && user.assignedSystemId && (
                                                <span className="ml-2 inline-flex px-2 py-1 text-xs font-medium rounded bg-gray-700 text-gray-300">
                                                    {typeof user.assignedSystemId === 'object' && user.assignedSystemId !== null
                                                        ? (user.assignedSystemId as any).name
                                                        : systems.find(c => c.id === user.assignedSystemId)?.name || 'Unknown'}
                                                </span>
                                            )}
                                        </div>
                                    </td>
                                    <td className="px-6 py-4">
                                        <span className={`inline-flex px-2 py-1 text-xs font-medium rounded ${user.isActive ? 'bg-green-900 text-green-300' : 'bg-red-900 text-red-300'}`}>
                                            {user.isActive ? 'Active' : 'Inactive'}
                                        </span>
                                    </td>
                                    {!isReadOnly && (
                                        <td className="px-6 py-4 text-right">
                                            <button onClick={() => handleEdit(user)} className="p-2 text-gray-400 hover:text-white">
                                                <Pencil className="h-4 w-4" />
                                            </button>
                                            <button onClick={() => handleDelete(user)} className="p-2 text-gray-400 hover:text-red-400">
                                                <Trash2 className="h-4 w-4" />
                                            </button>
                                        </td>
                                    )}
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>

            {/* Modal */}
            {showModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
                    <div className="bg-gray-900 rounded-xl p-6 w-full max-w-md border border-gray-700">
                        <h2 className="text-xl font-bold text-white mb-4">
                            {editingUser ? 'Edit User' : 'Add User'}
                        </h2>
                        <form onSubmit={handleSubmit} className="space-y-4">
                            <div className="grid grid-cols-2 gap-4">
                                <input
                                    type="text"
                                    placeholder="First Name"
                                    value={formData.firstName}
                                    onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
                                    required
                                    className="px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white"
                                />
                                <input
                                    type="text"
                                    placeholder="Last Name"
                                    value={formData.lastName}
                                    onChange={(e) => setFormData({ ...formData, lastName: e.target.value })}
                                    required
                                    className="px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white"
                                />
                            </div>
                            <input
                                type="text"
                                placeholder="ID Number (1-4 digits)"
                                value={formData.idNumber}
                                onChange={(e) => {
                                    const val = e.target.value.replace(/\D/g, '').slice(0, 4);
                                    setFormData({ ...formData, idNumber: val });
                                }}
                                required
                                className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white"
                            />
                            <input
                                type="email"
                                placeholder="Email"
                                value={formData.email}
                                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                                required
                                className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white"
                            />
                            <input
                                type="password"
                                placeholder={editingUser ? 'New Password (leave empty to keep)' : 'Password'}
                                value={formData.password}
                                onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                                required={!editingUser}
                                className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white"
                            />
                            <select
                                value={formData.role}
                                onChange={(e) => setFormData({ ...formData, role: e.target.value as User['role'] })}
                                className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white"
                                disabled={currentUser?.role === 'teamleader'}
                            >
                                <option value="teammember">Team Member</option>
                                {currentUser?.role === 'system_owner' && (
                                    <>
                                        <option value="technical">Technical</option>
                                        <option value="teamleader">Team Leader</option>
                                        <option value="l1_team_leader">L1 Team Leader</option>
                                        <option value="manager">Manager</option>
                                        <option value="section_head">Section Head</option>
                                        <option value="audit">Audit</option>
                                        <option value="system_owner">System Owner</option>
                                    </>
                                )}
                            </select>
                            {/* City Code - Only for Team Leader role */}
                            {formData.role === 'teamleader' && (
                                <select
                                    value={formData.city || ''}
                                    onChange={(e) => setFormData({ ...formData, city: e.target.value as User['city'] })}
                                    required
                                    className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white"
                                >
                                    <option value="">Select City Code *</option>
                                    <option value="MB1">MB1</option>
                                    <option value="MB2">MB2</option>
                                    <option value="MB3">MB3</option>
                                    <option value="MB4">MB4</option>
                                    <option value="MB5">MB5</option>
                                    <option value="MB6">MB6</option>
                                    <option value="MB7">MB7</option>
                                    <option value="MB8">MB8</option>
                                    <option value="MB9">MB9</option>
                                    <option value="MB10">MB10</option>
                                    <option value="SD">SD</option>
                                </select>
                            )}
                            {/* System Assignment - Only for Technical role */}
                            {formData.role === 'technical' && (
                                <select
                                    value={formData.assignedSystemId || ''}
                                    onChange={(e) => setFormData({ ...formData, assignedSystemId: e.target.value })}
                                    required
                                    className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white"
                                >
                                    <option value="">Select System *</option>
                                    {systems.map((system) => (
                                        <option key={system.id} value={system.id}>
                                            {system.name}
                                        </option>
                                    ))}
                                </select>
                            )}
                            <label className="flex items-center gap-2 text-gray-300">
                                <input
                                    type="checkbox"
                                    checked={formData.isActive}
                                    onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
                                    className="rounded"
                                />
                                Active
                            </label>
                            <div className="flex gap-3">
                                <button
                                    type="button"
                                    onClick={() => setShowModal(false)}
                                    className="flex-1 px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg text-white"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    className="flex-1 px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg text-white"
                                >
                                    {editingUser ? 'Update' : 'Create'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
