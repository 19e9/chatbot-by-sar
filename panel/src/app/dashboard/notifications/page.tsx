'use client';

import { useState, useEffect } from 'react';
import { Send, Users, User as UserIcon } from 'lucide-react';
import api from '@/lib/api';
import type { ApiResponse, User } from '@/types';
import { useAuthStore } from '@/store/authStore';

export default function NotificationsPage() {
    const { user } = useAuthStore();
    const [isSending, setIsSending] = useState(false);
    const [teamMembers, setTeamMembers] = useState<User[]>([]);
    const [allUsers, setAllUsers] = useState<User[]>([]);

    const [sendData, setSendData] = useState({
        title: '',
        body: '',
        targetType: user?.role === 'system_owner' ? 'role' : 'user', // 'role' or 'user'
        recipientRole: '',
        recipientId: ''
    });

    useEffect(() => {
        if (user?.role === 'teamleader') {
            api.get('/admin/users?limit=100').then((res: any) => {
                if (res.data?.success) {
                    setTeamMembers(res.data.data.items || []);
                }
            }).catch(() => { });
        } else if (user?.role === 'system_owner') {
            api.get('/admin/users?limit=500').then((res: any) => {
                if (res.data?.success) {
                    setAllUsers(res.data.data.items || []);
                }
            }).catch(() => { });
        }
    }, [user?.role]);

    const handleSend = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!sendData.title || !sendData.body) return;
        setIsSending(true);

        try {
            await api.post('/admin/notifications/send', {
                title: sendData.title,
                body: sendData.body,
                type: 'custom',
                ...(sendData.targetType === 'role' && sendData.recipientRole ? { recipientRole: sendData.recipientRole } : {}),
                ...(sendData.targetType === 'user' && sendData.recipientId ? { recipientId: sendData.recipientId } : {}),
            });

            setSendData(prev => ({ ...prev, title: '', body: '', recipientRole: '', recipientId: '' }));
            alert('Notification sent successfully');
        } catch (error: any) {
            alert('Failed to send: ' + (error?.response?.data?.message || error.message));
        } finally {
            setIsSending(false);
        }
    };

    if (user?.role !== 'system_owner' && user?.role !== 'teamleader') {
        return (
            <div className="flex items-center justify-center py-20">
                <p className="text-gray-400">You do not have permission to send notifications.</p>
            </div>
        );
    }

    return (
        <div className="max-w-3xl mx-auto">
            <div className="mb-6">
                <h1 className="text-2xl font-bold text-white flex items-center gap-3">
                    <Send className="h-6 w-6 text-blue-500" />
                    Send Notification
                </h1>
                <p className="text-gray-400 text-sm mt-1">Compose and send messages to users or teams.</p>
            </div>

            <div className="bg-gray-900 border border-gray-800 rounded-xl p-6">
                <form onSubmit={handleSend} className="space-y-6">
                    <div>
                        <label className="block text-sm font-medium text-gray-300 mb-2">Message Title <span className="text-red-500">*</span></label>
                        <input
                            type="text"
                            required
                            value={sendData.title}
                            onChange={(e) => setSendData({ ...sendData, title: e.target.value })}
                            className="w-full px-4 py-3 bg-gray-800 border border-gray-700 rounded-lg text-white focus:ring-2 focus:ring-blue-500 outline-none"
                            placeholder="e.g. System Maintenance Update"
                        />
                    </div>

                    {user?.role === 'system_owner' && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div>
                                <label className="block text-sm font-medium text-gray-300 mb-2">Target Type</label>
                                <div className="flex bg-gray-800 p-1 rounded-lg">
                                    <button
                                        type="button"
                                        onClick={() => setSendData({ ...sendData, targetType: 'role', recipientId: '' })}
                                        className={`flex-1 flex justify-center items-center gap-2 py-2 text-sm font-medium rounded-md transition-colors ${sendData.targetType === 'role' ? 'bg-blue-600 text-white' : 'text-gray-400 hover:text-gray-200'}`}
                                    >
                                        <Users className="h-4 w-4" /> By Role
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setSendData({ ...sendData, targetType: 'user', recipientRole: '' })}
                                        className={`flex-1 flex justify-center items-center gap-2 py-2 text-sm font-medium rounded-md transition-colors ${sendData.targetType === 'user' ? 'bg-blue-600 text-white' : 'text-gray-400 hover:text-gray-200'}`}
                                    >
                                        <UserIcon className="h-4 w-4" /> Specific User
                                    </button>
                                </div>
                            </div>

                            {sendData.targetType === 'role' ? (
                                <div>
                                    <label className="block text-sm font-medium text-gray-300 mb-2">Select Target Role</label>
                                    <select
                                        value={sendData.recipientRole}
                                        onChange={(e) => setSendData({ ...sendData, recipientRole: e.target.value })}
                                        className="w-full px-4 py-3 text-sm bg-gray-800 border border-gray-700 rounded-lg text-white focus:ring-2 focus:ring-blue-500 outline-none"
                                    >
                                        <option value="">All Roles (Global Broadcast)</option>
                                        <option value="system_owner">System Owners</option>
                                        <option value="manager">Managers</option>
                                        <option value="section_head">Section Heads</option>
                                        <option value="audit">Audit</option>
                                        <option value="teamleader">Team Leaders</option>
                                        <option value="l1_team_leader">L1 Team Leaders</option>
                                        <option value="teammember">Team Members</option>
                                        <option value="technical">Technical</option>
                                    </select>
                                </div>
                            ) : (
                                <div>
                                    <label className="block text-sm font-medium text-gray-300 mb-2">Select User</label>
                                    <select
                                        value={sendData.recipientId}
                                        onChange={(e) => setSendData({ ...sendData, recipientId: e.target.value })}
                                        className="w-full px-4 py-3 text-sm bg-gray-800 border border-gray-700 rounded-lg text-white focus:ring-2 focus:ring-blue-500 outline-none"
                                    >
                                        <option value="">Select a user...</option>
                                        {allUsers.map((u) => (
                                            <option key={u.id} value={u.id}>
                                                {u.firstName} {u.lastName} ({u.email}) - {u.role.replace('_', ' ')}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            )}
                        </div>
                    )}

                    {user?.role === 'teamleader' && (
                        <div>
                            <label className="block text-sm font-medium text-gray-300 mb-2">Select Team Member</label>
                            <select
                                value={sendData.recipientId}
                                onChange={(e) => setSendData({ ...sendData, recipientId: e.target.value, recipientRole: e.target.value ? '' : 'teammember' })}
                                className="w-full px-4 py-3 bg-gray-800 border border-gray-700 rounded-lg text-white focus:ring-2 focus:ring-blue-500 outline-none"
                            >
                                <option value="">Broadcast to All My Team</option>
                                {teamMembers.map(member => (
                                    <option key={member.id} value={member.id}>
                                        {member.firstName} {member.lastName} ({member.email})
                                    </option>
                                ))}
                            </select>
                            <p className="text-xs text-gray-500 mt-2">Leave blank to broadcast to all members assigned to you.</p>
                        </div>
                    )}

                    <div>
                        <label className="block text-sm font-medium text-gray-300 mb-2">Message Body <span className="text-red-500">*</span></label>
                        <textarea
                            required
                            value={sendData.body}
                            onChange={(e) => setSendData({ ...sendData, body: e.target.value })}
                            rows={6}
                            className="w-full px-4 py-3 bg-gray-800 border border-gray-700 rounded-lg text-white focus:ring-2 focus:ring-blue-500 outline-none resize-none"
                            placeholder="Enter the full details of your notification here..."
                        />
                    </div>

                    <div className="flex justify-end pt-4 border-t border-gray-800">
                        <button
                            type="submit"
                            disabled={isSending || (sendData.targetType === 'user' && !sendData.recipientId && user?.role === 'system_owner')}
                            className="px-8 py-3 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg font-medium transition-colors flex items-center gap-2"
                        >
                            {isSending ? 'Sending...' : 'Dispatch Notification'}
                            {!isSending && <Send className="h-4 w-4" />}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
