import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import type { SearchResult } from '../types';

interface IncidentCardProps {
    result: SearchResult;
    onPress: () => void;
}

const PRIORITY_COLORS: Record<string, string> = {
    low: '#10B981',
    medium: '#3B82F6',
    high: '#F59E0B',
    urgent: '#EF4444',
    emergency: '#b40000ff',
};

export function IncidentCard({ result, onPress }: IncidentCardProps): React.ReactElement {
    const { incident, score } = result;
    const [displayedTitle, setDisplayedTitle] = React.useState('');
    const [isDone, setIsDone] = React.useState(false);

    React.useEffect(() => {
        let index = 0;
        const text = incident.title;
        const interval = setInterval(() => {
            if (index < text.length) {
                setDisplayedTitle((prev) => prev + text.charAt(index));
                index++;
            } else {
                clearInterval(interval);
                setIsDone(true);
            }
        }, 10);
        return () => clearInterval(interval);
    }, [incident.title]);

    return (
        <TouchableOpacity style={styles.container} onPress={onPress} activeOpacity={0.7}>
            <View style={styles.header}>
                <Text style={styles.aiLabel}>AI Suggestion</Text>
                <Text style={styles.matchScore}>{Math.round(score * 100)}% Match</Text>
            </View>

            <Text style={styles.title}>
                {displayedTitle}
                {!isDone && <Text style={styles.cursor}>|</Text>}
            </Text>

            {isDone && incident.description ? (
                <Text style={styles.description} numberOfLines={1}>
                    {incident.description}
                </Text>
            ) : null}
        </TouchableOpacity>
    );
}

const styles = StyleSheet.create({
    container: {
        backgroundColor: 'transparent',
        paddingHorizontal: 20,
        paddingVertical: 12,
        marginVertical: 4,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 6,
    },
    aiLabel: {
        color: '#3B82F6',
        fontSize: 10,
        fontWeight: '700',
        textTransform: 'uppercase',
        letterSpacing: 1,
    },
    matchScore: {
        color: '#52525B',
        fontSize: 11,
    },
    title: {
        color: '#FFFFFF',
        fontSize: 17,
        fontWeight: '500',
        lineHeight: 24,
    },
    cursor: {
        color: '#3B82F6',
        fontWeight: 'bold',
    },
    description: {
        color: '#A1A1AA',
        fontSize: 14,
        marginTop: 4,
    },
    footer: {
        marginTop: 8,
    },
    solutionsLink: {
        color: '#10B981',
        fontSize: 13,
        fontWeight: '600',
    },
});
