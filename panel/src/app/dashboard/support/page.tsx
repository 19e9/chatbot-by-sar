'use client';

import { useState, useEffect, useCallback } from 'react';
import { api } from '@/lib/api';
import {
    MessageSquare,
    CheckCircle,
    XCircle,
    Clock,
    Trash2,
    AlertCircle,
    Search,
    Filter
} from 'lucide-react';

interface Ticket {
    id: string;
    fullName: string;
    email: string;
    problemType: string;
    message: string;
    status: 'open' | 'in_progress' | 'resolved' | 'closed';
    createdAt: string;
}

interface TicketResponse {
    tickets: Ticket[];
    pagination: {
        total: number;
        page: number;
        pages: number;
    };
}

export default function SupportPage() {
    const [tickets, setTickets] = useState<Ticket[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [page, setPage] = useState(1);
    const [statusFilter, setStatusFilter] = useState<string>('');
    const [stats, setStats] = useState({
        total: 0,
        open: 0,
        resolved: 0
    });

    const fetchTickets = useCallback(async () => {
        try {
            setLoading(true);
            const params = new URLSearchParams({
                page: page.toString(),
                limit: '10'
            });
            if (statusFilter) params.append('status', statusFilter);

            const response = await api.get<any>(`/admin/support?${params.toString()}`);
            if (response.data.success) {
                setTickets(response.data.data.tickets);
                setStats(prev => ({
                    ...prev,
                    total: response.data.data.pagination.total
                }));
            }
        } catch (err) {
            setError('Failed to load tickets');
            console.error(err);
        } finally {
            setLoading(false);
        }
    }, [page, statusFilter]);

    useEffect(() => {
        fetchTickets();
    }, [fetchTickets]);

    const handleStatusUpdate = async (id: string, newStatus: string) => {
        try {
            await api.patch(`/admin/support/${id}`, { status: newStatus });
            fetchTickets();
        } catch (err) {
            console.error('Failed to update status', err);
            alert('Failed to update ticket status');
        }
    };

    const handleDelete = async (id: string) => {
        if (!confirm('Are you sure you want to delete this ticket?')) return;

        try {
            await api.delete(`/admin/support/${id}`);
            fetchTickets();
        } catch (err) {
            console.error('Failed to delete ticket', err);
            alert('Failed to delete ticket');
        }
    };

    const getStatusColor = (status: string) => {
        switch (status) {
            case 'open': return 'bg-yellow-500/10 text-yellow-500 border-yellow-500/20';
            case 'in_progress': return 'bg-blue-500/10 text-blue-500 border-blue-500/20';
            case 'resolved': return 'bg-green-500/10 text-green-500 border-green-500/20';
            case 'closed': return 'bg-gray-500/10 text-gray-500 border-gray-500/20';
            default: return 'bg-gray-500/10 text-gray-500 border-gray-500/20';
        }
    };

    const getProblemTypeLabel = (type: string) => {
        return type.split('_').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
    };

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-white">Support Tickets</h1>
                    <p className="text-gray-400">Manage user support requests and inquiries</p>
                </div>

                {/* Filters */}
                <div className="flex items-center gap-2 bg-gray-900 p-1 rounded-lg border border-gray-800">
                    <button
                        onClick={() => setStatusFilter('')}
                        className={`px-3 py-1.5 text-sm rounded-md transition-colors ${!statusFilter ? 'bg-gray-800 text-white' : 'text-gray-400 hover:text-white'
                            }`}
                    >
                        All
                    </button>
                    <button
                        onClick={() => setStatusFilter('open')}
                        className={`px-3 py-1.5 text-sm rounded-md transition-colors ${statusFilter === 'open' ? 'bg-yellow-500/20 text-yellow-500' : 'text-gray-400 hover:text-white'
                            }`}
                    >
                        Open
                    </button>
                    <button
                        onClick={() => setStatusFilter('resolved')}
                        className={`px-3 py-1.5 text-sm rounded-md transition-colors ${statusFilter === 'resolved' ? 'bg-green-500/20 text-green-500' : 'text-gray-400 hover:text-white'
                            }`}
                    >
                        Resolved
                    </button>
                </div>
            </div>

            {/* Content */}
            {loading ? (
                <div className="flex items-center justify-center p-12">
                    <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-blue-500"></div>
                </div>
            ) : error ? (
                <div className="flex flex-col items-center justify-center p-12 text-center">
                    <AlertCircle className="w-12 h-12 text-red-500 mb-4" />
                    <p className="text-red-400">{error}</p>
                    <button
                        onClick={() => fetchTickets()}
                        className="mt-4 px-4 py-2 bg-gray-800 rounded-lg text-white hover:bg-gray-700"
                    >
                        Try Again
                    </button>
                </div>
            ) : tickets.length === 0 ? (
                <div className="flex flex-col items-center justify-center p-12 text-center bg-gray-900 rounded-xl border border-gray-800">
                    <MessageSquare className="w-12 h-12 text-gray-600 mb-4" />
                    <h3 className="text-lg font-medium text-white">No tickets found</h3>
                    <p className="text-gray-400">There are no support tickets matching your criteria.</p>
                </div>
            ) : (
                <div className="grid gap-4">
                    {tickets.map((ticket) => (
                        <div
                            key={ticket.id}
                            className="bg-gray-900 rounded-xl border border-gray-800 p-6 transition-all hover:border-gray-700"
                        >
                            <div className="flex flex-col md:flex-row gap-6">
                                {/* Ticket Info */}
                                <div className="flex-1 space-y-4">
                                    <div className="flex items-start justify-between">
                                        <div className="space-y-1">
                                            <div className="flex items-center gap-2">
                                                <span className={`px-2 py-0.5 text-xs font-medium rounded-full border ${getStatusColor(ticket.status)}`}>
                                                    {ticket.status.toUpperCase()}
                                                </span>
                                                <span className="text-gray-500 text-sm">
                                                    {new Date(ticket.createdAt).toLocaleDateString()} at {new Date(ticket.createdAt).toLocaleTimeString()}
                                                </span>
                                            </div>
                                            <h3 className="text-lg font-medium text-white">{getProblemTypeLabel(ticket.problemType)}</h3>
                                        </div>
                                    </div>

                                    <div className="bg-gray-950/50 rounded-lg p-4 border border-gray-800/50">
                                        <p className="text-gray-300 whitespace-pre-wrap">{ticket.message}</p>
                                    </div>

                                    <div className="flex items-center gap-4 text-sm text-gray-400">
                                        <div className="flex items-center gap-2">
                                            <div className="w-8 h-8 rounded-full bg-blue-500/10 flex items-center justify-center text-blue-500 font-medium">
                                                {ticket.fullName.charAt(0).toUpperCase()}
                                            </div>
                                            <div>
                                                <p className="text-white font-medium">{ticket.fullName}</p>
                                                <p>{ticket.email}</p>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* Actions */}
                                <div className="flex md:flex-col gap-2 border-t md:border-t-0 md:border-l border-gray-800 pt-4 md:pt-0 md:pl-6">
                                    {ticket.status !== 'resolved' && (
                                        <button
                                            onClick={() => handleStatusUpdate(ticket.id, 'resolved')}
                                            className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-green-500/10 text-green-500 hover:bg-green-500/20 rounded-lg transition-colors text-sm font-medium whitespace-nowrap"
                                        >
                                            <CheckCircle className="w-4 h-4" />
                                            Mark Resolved
                                        </button>
                                    )}
                                    {ticket.status !== 'closed' && (
                                        <button
                                            onClick={() => handleStatusUpdate(ticket.id, 'closed')}
                                            className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-gray-800 text-gray-300 hover:bg-gray-700 rounded-lg transition-colors text-sm font-medium whitespace-nowrap"
                                        >
                                            <XCircle className="w-4 h-4" />
                                            Close Ticket
                                        </button>
                                    )}
                                    <button
                                        onClick={() => handleDelete(ticket.id)}
                                        className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-red-500/10 text-red-500 hover:bg-red-500/20 rounded-lg transition-colors text-sm font-medium whitespace-nowrap"
                                    >
                                        <Trash2 className="w-4 h-4" />
                                        Delete
                                    </button>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
