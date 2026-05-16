import React from 'react';
import { Stack } from 'expo-router';

export default function DashboardLayout(): React.ReactElement {
    return (
        <Stack
            screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: '#111827' },
            }}
        />
    );
}
