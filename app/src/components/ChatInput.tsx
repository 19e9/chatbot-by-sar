import React, { useState } from 'react';
import {
    View,
    TextInput,
    TouchableOpacity,
    StyleSheet,
    ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

interface ChatInputProps {
    onSubmit: (query: string) => void;
    isLoading?: boolean;
    placeholder?: string;
}

export function ChatInput({
    onSubmit,
    isLoading = false,
    placeholder = 'Ask anything...',
}: ChatInputProps): React.ReactElement {
    const [text, setText] = useState('');

    const handleSubmit = () => {
        const trimmed = text.trim();
        if (trimmed && !isLoading) {
            onSubmit(trimmed);
            setText('');
        }
    };

    const hasText = text.trim().length > 0;

    return (
        <View style={styles.container}>
            <View style={styles.inputWrapper}>
                <TextInput
                    style={styles.input}
                    value={text}
                    onChangeText={setText}
                    placeholder={placeholder}
                    placeholderTextColor="#6B7280"
                    multiline
                    maxLength={500}
                    returnKeyType="search"
                    onSubmitEditing={handleSubmit}
                    blurOnSubmit={true}
                    editable={!isLoading}
                />

                <TouchableOpacity
                    style={[styles.sendButton, !hasText && styles.sendButtonDisabled]}
                    onPress={handleSubmit}
                    disabled={!hasText || isLoading}
                >
                    {isLoading ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                        <Ionicons
                            name="arrow-up"
                            size={22}
                            color={hasText ? "#000000" : "#52525B"}
                        />
                    )}
                </TouchableOpacity>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        paddingHorizontal: 16,
        paddingBottom: 8,
        backgroundColor: '#000000',
        borderTopWidth: StyleSheet.hairlineWidth,
    },
    inputWrapper: {
        flexDirection: 'row',
        backgroundColor: '#1C1C1E',
        borderRadius: 22,
        paddingHorizontal: 10,
        paddingVertical: 4,
        alignItems: 'center',
        minHeight: 44,
        borderWidth: 1,
        borderColor: '#2C2C2E',
    },
    input: {
        flex: 1,
        color: '#FFFFFF',
        fontSize: 16,
        maxHeight: 120,
        paddingTop: 8,
        paddingBottom: 8,
        paddingHorizontal: 8,
        marginRight: 4,
        textAlignVertical: 'center',
    },
    sendButton: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: '#FFFFFF',
        justifyContent: 'center',
        alignItems: 'center',
    },
    sendButtonDisabled: {
        backgroundColor: '#2C2C2E',
    },
});
