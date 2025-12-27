export interface MediaItem {
  type: 'photo' | 'video';
  url: string;
  downloadPath?: string;
  timestamp: string;
}

export interface Message {
  person: string;
  content: string;
  time: string;           // ISO timestamp
  timeLabel: string;      // Human-readable time
  conversationId: string;
  conversationName?: string;
  messageId: string;
  media?: MediaItem[];
}

export interface Conversation {
  id: string;
  name: string;
  messages: Message[];
  lastMessageTime: string;
  mediaCount: number;  // Count of all media items across messages
}
