import { useState, useCallback, useRef } from 'react';
import { searchIncidents } from '../db/search';
import { analytics } from '../services/api';
import type { SearchResult } from '../types';

interface UseSearchResult {
    query: string;
    results: SearchResult[];
    isSearching: boolean;
    error: string | null;
    search: (query: string) => Promise<void>;
    clearResults: () => void;
}

export function useSearch(): UseSearchResult {
    const [query, setQuery] = useState('');
    const [results, setResults] = useState<SearchResult[]>([]);
    const [isSearching, setIsSearching] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Debounce timer ref
    const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    // Analytics debounce ref
    const analyticsDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const search = useCallback(async (searchQuery: string) => {
        setQuery(searchQuery);
        setError(null);

        // Clear previous debounces
        if (debounceRef.current) clearTimeout(debounceRef.current);
        if (analyticsDebounceRef.current) clearTimeout(analyticsDebounceRef.current);

        // Empty query clears results
        if (!searchQuery.trim()) {
            setResults([]);
            setIsSearching(false);
            return;
        }

        // Debounce search (300ms)
        debounceRef.current = setTimeout(async () => {
            setIsSearching(true);

            try {
                const searchResults = await searchIncidents(searchQuery);
                setResults(searchResults);
            } catch (err) {
                console.error('Search error:', err);
                setError('Search failed');
                setResults([]);
            } finally {
                setIsSearching(false);
            }
        }, 300);

        // Debounce analytics tracking (2000ms) - Only track if user stops typing for 2s
        analyticsDebounceRef.current = setTimeout(() => {
            // Check connection before tracking
            // Note: We can't easily access hook state inside setTimeout callback if it's stale,
            // but we can check NetInfo directly or assume best effort.
            // Better approach: Use a ref for isConnected or check inside the callback if we move logic.
            // For now, let's wrap in try-catch and ignore network errors specifically?
            // Or better: import NetInfo
            import('@react-native-community/netinfo').then(NetInfo => {
                NetInfo.default.fetch().then(state => {
                    if (state.isConnected) {
                        analytics.trackSearch(searchQuery).catch(err => console.error('Failed to track search:', err));
                    }
                });
            });
        }, 2000);
    }, []);

    const clearResults = useCallback(() => {
        setQuery('');
        setResults([]);
        setError(null);
    }, []);

    return {
        query,
        results,
        isSearching,
        error,
        search,
        clearResults,
    };
}
