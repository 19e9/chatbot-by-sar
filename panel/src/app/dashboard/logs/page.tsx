'use client';

import { useEffect, useState } from 'react';
import { FileDown, Mail, Calendar, Filter } from 'lucide-react';
import api from '@/lib/api';
import { useAuthStore } from '@/store/authStore';
import type { ApiResponse, PaginatedResponse } from '@/types';

interface ActivityLog {
    id: string;
    userEmail: string;
    action: 'create' | 'update' | 'delete' | 'login' | 'logout' | 'failed_login';
    entityType: string;
    entityName: string;
    changes?: Record<string, unknown>;
    ipAddress: string;
    timestamp: string;
}

const ACTION_COLORS: Record<string, string> = {
    create: 'bg-green-600',
    update: 'bg-blue-600',
    delete: 'bg-red-600',
    login: 'bg-emerald-500',
    logout: 'bg-orange-500',
    failed_login: 'bg-red-500',
};

const ACTION_LABELS: Record<string, string> = {
    create: 'Create',
    update: 'Update',
    delete: 'Delete',
    login: 'Login',
    logout: 'Logout',
    failed_login: 'Failed Login',
};

export default function LogsPage() {
    const { user } = useAuthStore();
    const [logs, setLogs] = useState<ActivityLog[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [page, setPage] = useState(1);
    const [total, setTotal] = useState(0);
    const [days, setDays] = useState('7');
    const [entityType, setEntityType] = useState('');
    const [action, setAction] = useState('');
    const [showEmailModal, setShowEmailModal] = useState(false);
    const [email, setEmail] = useState('');

    useEffect(() => {
        loadLogs();
    }, [page, days, entityType, action]);

    const loadLogs = async () => {
        setIsLoading(true);
        try {
            const params = new URLSearchParams({
                page: page.toString(),
                limit: '50',
                ...(days && { days }),
                ...(entityType && { entityType }),
                ...(action && { action }),
            });

            console.log('[Logs Page] Fetching logs with params:', Object.fromEntries(params));
            const res = await api.get<ApiResponse<PaginatedResponse<ActivityLog>>>(`/admin/logs?${params}`);
            console.log('[Logs Page] API Response:', res.data);

            if (res.data.success && res.data.data) {
                console.log('[Logs Page] Setting logs:', res.data.data.items);
                setLogs(res.data.data.items);
                setTotal(res.data.data.total);
            }
        } catch (error) {
            console.error('Failed to load logs:', error);
        } finally {
            setIsLoading(false);
        }
    };

    const handleExport = async () => {
        try {
            const params = new URLSearchParams({
                ...(days && { days }),
                ...(entityType && { entityType }),
                ...(action && { action }),
            });

            // Use api instance to automatically handle auth headers and base URL
            const response = await api.get(`/admin/logs/export?${params}`, {
                responseType: 'blob',
            });

            const blob = new Blob([response.data], { type: 'text/csv' });
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `activity-logs-${new Date().toISOString()}.csv`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            window.URL.revokeObjectURL(url);
        } catch (error) {
            console.error('Failed to export logs:', error);
            alert('Failed to export logs. Please try again.');
        }
    };

    const handleEmailSend = async () => {
        try {
            await api.post('/admin/logs/email', { email, days: parseInt(days) });
            setShowEmailModal(false);
            setEmail('');
            alert(`Logs will be sent to ${email}`);
        } catch (error) {
            console.error('Failed to send email:', error);
        }
    };

    const formatDate = (dateString: string) => {
        const date = new Date(dateString);
        return date.toLocaleString('en-US', {
            year: 'numeric',
            month: 'short',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
        });
    };

    return (
        <div>
            <div className="flex items-center justify-between mb-6">
                <h1 className="text-2xl font-bold text-white">Activity Logs</h1>
                <div className="flex gap-2">
                    <button
                        onClick={handleExport}
                        className="flex items-center gap-2 px-4 py-2 bg-green-600 hover:bg-green-700 rounded-lg text-white"
                    >
                        <FileDown className="h-4 w-4" /> Export CSV
                    </button>
                    {user?.role === 'system_owner' && (
                        <button
                            onClick={() => setShowEmailModal(true)}
                            className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg text-white"
                        >
                            <Mail className="h-4 w-4" /> Email Logs
                        </button>
                    )}
                </div>
            </div>

            {/* Filters */}
            <div className="bg-gray-900 rounded-xl border border-gray-800 p-4 mb-6">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                        <label className="block text-sm font-medium text-gray-400 mb-2">
                            <Calendar className="inline h-4 w-4 mr-1" /> Date Range
                        </label>
                        <select
                            value={days}
                            onChange={(e) => setDays(e.target.value)}
                            className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white"
                        >
                            <option value="7">Last 7 days</option>
                            <option value="14">Last 14 days</option>
                            <option value="30">Last 30 days</option>
                        </select>
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-400 mb-2">
                            <Filter className="inline h-4 w-4 mr-1" /> Entity Type
                        </label>
                        <select
                            value={entityType}
                            onChange={(e) => setEntityType(e.target.value)}
                            className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white"
                        >
                            <option value="">All Types</option>
                            <option value="auth">Login / Logout</option>
                            <option value="incident">Incidents</option>
                            <option value="solution">Solutions</option>
                            <option value="system">System</option>
                            <option value="user">Users</option>
                        </select>
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-400 mb-2">
                            <Filter className="inline h-4 w-4 mr-1" /> Action
                        </label>
                        <select
                            value={action}
                            onChange={(e) => setAction(e.target.value)}
                            className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white"
                        >
                            <option value="">All Actions</option>
                            <option value="create">Create</option>
                            <option value="update">Update</option>
                            <option value="delete">Delete</option>
                            <option value="login">Login</option>
                            <option value="logout">Logout</option>
                            <option value="failed_login">Failed Login</option>
                        </select>
                    </div>
                </div>
            </div>

            {/* Logs Table */}
            <div className="bg-gray-900 rounded-xl border border-gray-800 overflow-hidden">
                <table className="w-full">
                    <thead>
                        <tr className="border-b border-gray-800">
                            <th className="text-left px-6 py-3 text-sm font-medium text-gray-400">Timestamp</th>
                            <th className="text-left px-6 py-3 text-sm font-medium text-gray-400">User</th>
                            <th className="text-left px-6 py-3 text-sm font-medium text-gray-400">Action</th>
                            <th className="text-left px-6 py-3 text-sm font-medium text-gray-400">Entity</th>
                            <th className="text-left px-6 py-3 text-sm font-medium text-gray-400">IP Address</th>
                        </tr>
                    </thead>
                    <tbody>
                        {isLoading ? (
                            <tr>
                                <td colSpan={5} className="px-6 py-8 text-center text-gray-400">
                                    Loading...
                                </td>
                            </tr>
                        ) : logs.length === 0 ? (
                            <tr>
                                <td colSpan={5} className="px-6 py-8 text-center text-gray-400">
                                    No activity logs found
                                </td>
                            </tr>
                        ) : (
                            logs.map((log) => (
                                <tr key={log.id} className="border-b border-gray-800 last:border-0 hover:bg-gray-800/50">
                                    <td className="px-6 py-4 text-gray-300 text-sm">{formatDate(log.timestamp)}</td>
                                    <td className="px-6 py-4 text-gray-300">{log.userEmail}</td>
                                    <td className="px-6 py-4">
                                        <span
                                            className={`inline-flex px-2 py-1 text-xs font-medium rounded ${ACTION_COLORS[log.action] || 'bg-gray-600'
                                                } text-white`}
                                        >
                                            {ACTION_LABELS[log.action] || log.action}
                                        </span>
                                    </td>
                                    <td className="px-6 py-4">
                                        <p className="text-white font-medium capitalize">
                                            {log.entityType === 'auth' ? 'Authentication' : log.entityType}
                                        </p>
                                        <p className="text-sm text-gray-400 truncate max-w-xs">{log.entityName}</p>
                                        {log.action === 'failed_login' && log.changes?.reason && (
                                            <p className="text-xs text-red-400 mt-1">{String(log.changes.reason)}</p>
                                        )}
                                    </td>
                                    <td className="px-6 py-4 text-gray-400 text-sm font-mono">{log.ipAddress}</td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>

            {/* Pagination */}
            {total > 50 && (
                <div className="mt-6 flex items-center justify-between">
                    <p className="text-gray-400">
                        Showing {(page - 1) * 50 + 1} to {Math.min(page * 50, total)} of {total} logs
                    </p>
                    <div className="flex gap-2">
                        <button
                            onClick={() => setPage((p) => Math.max(1, p - 1))}
                            disabled={page === 1}
                            className="px-4 py-2 bg-gray-800 hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg text-white"
                        >
                            Previous
                        </button>
                        <button
                            onClick={() => setPage((p) => p + 1)}
                            disabled={page * 50 >= total}
                            className="px-4 py-2 bg-gray-800 hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg text-white"
                        >
                            Next
                        </button>
                    </div>
                </div>
            )}

            {/* Email Modal */}
            {showEmailModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                    <div className="bg-gray-900 rounded-xl p-6 w-full max-w-md border border-gray-700">
                        <h2 className="text-xl font-bold text-white mb-4">Email Activity Logs</h2>
                        <p className="text-gray-400 mb-4">Enter the email address to send the logs to:</p>
                        <input
                            type="email"
                            placeholder="email@example.com"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white mb-4"
                        />
                        <div className="flex gap-3">
                            <button
                                onClick={() => setShowEmailModal(false)}
                                className="flex-1 px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg text-white"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={handleEmailSend}
                                disabled={!email}
                                className="flex-1 px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg text-white"
                            >
                                Send
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
