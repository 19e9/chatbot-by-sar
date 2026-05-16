import React from 'react';
import { Stack } from 'expo-router';

export default function ChatLayout(): React.ReactElement {
    return (
        <Stack
            screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: '#111827' },
            }}
        />
    );
}
