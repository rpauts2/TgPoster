
export interface ChannelPersona {
  name: string;
  description: string;
  niche: string;
  tone: string;
  avatarEmoji: string;
  accentColor: string;
}

export interface ChannelConfig {
  botToken: string;
  chatId: string;
  enableNews: boolean; 
  channelUsername?: string; 
}

export interface Post {
  id: string;
  timestamp: Date;
  content: string;
  imageUrl?: string;
  views: number;
  sourceUrl?: string;
}

export interface Channel {
  id: string;
  persona: ChannelPersona;
  config: ChannelConfig;
  posts: Post[];
  isAutoPosting: boolean;
  nextPostTimer: number; 
  statusMessage: string;
  totalPostsGenerated: number;
  lastHeartbeat?: number; // Timestamp of the last active second
}

export interface AppState {
  channels: Channel[];
  activeChannelId: string | null;
  isCreatingChannel: boolean;
  creationStep: 'idle' | 'generating' | 'review' | 'config';
  pendingPersona: ChannelPersona | null;
  globalLogs: LogEntry[];
}

export type LogLevel = 'info' | 'action' | 'error';

export interface LogEntry {
  id: string;
  channelName?: string;
  timestamp: Date;
  message: string;
  level: LogLevel;
}
