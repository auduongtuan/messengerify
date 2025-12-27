import { writable, derived } from 'svelte/store';
import type { Message, Conversation } from './types';

// Core data stores
export const messages = writable<Message[]>([]);
export const searchQuery = writable<string>('');
export const selectedConversation = writable<string | null>(null);

// Derived: Group messages by conversationId and create conversation objects
export const conversations = derived(messages, ($messages) => {
  const grouped = new Map<string, Conversation>();

  $messages.forEach(msg => {
    if (!grouped.has(msg.conversationId)) {
      grouped.set(msg.conversationId, {
        id: msg.conversationId,
        name: msg.conversationName || msg.person,
        messages: [],
        lastMessageTime: msg.time,
        mediaCount: 0
      });
    }

    const conv = grouped.get(msg.conversationId)!;
    conv.messages.push(msg);

    // Update last message time if this message is newer
    if (new Date(msg.time) > new Date(conv.lastMessageTime)) {
      conv.lastMessageTime = msg.time;
    }

    // Count media items
    if (msg.media) {
      conv.mediaCount += msg.media.length;
    }
  });

  // Convert to array and sort by last message time (newest first)
  return Array.from(grouped.values()).sort((a, b) =>
    new Date(b.lastMessageTime).getTime() - new Date(a.lastMessageTime).getTime()
  );
});

// Derived: Filter conversations based on search query
export const filteredConversations = derived(
  [conversations, searchQuery],
  ([$conversations, $query]) => {
    if (!$query || $query.trim() === '') {
      return $conversations;
    }

    const q = $query.toLowerCase().trim();
    return $conversations.filter(conv =>
      conv.name.toLowerCase().includes(q) ||
      conv.messages.some(m => m.content.toLowerCase().includes(q))
    );
  }
);

// Derived: Messages for selected conversation
export const selectedMessages = derived(
  [conversations, selectedConversation],
  ([$conversations, $selected]) => {
    if (!$selected) {
      return [];
    }

    const conv = $conversations.find(c => c.id === $selected);
    return conv?.messages || [];
  }
);

// Helper: Load messages from localStorage
export function loadMessagesFromStorage(): Message[] {
  try {
    const stored = localStorage.getItem('messengerify_notifications');
    if (!stored) return [];

    const data = JSON.parse(stored);
    return Array.isArray(data) ? data : [];
  } catch (error) {
    console.error('[Messengerify] Error loading messages from localStorage:', error);
    return [];
  }
}

// Helper: Save messages to localStorage
export function saveMessagesToStorage(msgs: Message[]): void {
  try {
    localStorage.setItem('messengerify_notifications', JSON.stringify(msgs));
  } catch (error) {
    console.error('[Messengerify] Error saving messages to localStorage:', error);
  }
}

// Helper: Delete a message
export function deleteMessage(messageId: string): void {
  messages.update(msgs => {
    const updated = msgs.filter(m => m.messageId !== messageId);
    saveMessagesToStorage(updated);
    return updated;
  });
}

// Helper: Clear all messages
export function clearAllMessages(): void {
  messages.set([]);
  saveMessagesToStorage([]);
}

// Helper: Initialize messages from localStorage
export function initializeMessages(): void {
  const loaded = loadMessagesFromStorage();
  messages.set(loaded);
}
