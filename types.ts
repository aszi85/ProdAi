export enum ViewState {
  AUTH = 'AUTH',
  DASHBOARD = 'DASHBOARD',
  ASSISTANT = 'ASSISTANT',
  EMAILS = 'EMAILS',
  FILES = 'FILES',
  ANALYTICS = 'ANALYTICS',
  HISTORY = 'HISTORY',
  HELP = 'HELP'
}

export enum TaskUrgency {
  CRITICAL = 'CRITICAL',
  HIGH = 'HIGH',
  MEDIUM = 'MEDIUM',
  LOW = 'LOW'
}

export interface Task {
  id: string;
  title: string;
  urgency: TaskUrgency;
  completed: boolean;
  suggestion?: string;
  estimatedTime?: string;
  createdAt: number;
  completedAt?: number;
}

export interface Email {
  id: string;
  from: string;
  subject: string;
  body: string;
  isReplied: boolean;
  generatedReply?: string;
  repliedAt?: number;
}

export interface FileDocument {
  id: string;
  name: string;
  category: string;
  summary: string;
  content: string; // Simulated content
  uploadedAt: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: number;
}

export interface User {
  email: string;
  name: string;
}

export interface AnalyticsData {
  focusScore: number;
  mostProductiveTime: string;
  distractionLevel: string;
  weeklyProgress: { day: string; tasks: number }[];
  lastUpdated: number;
}

// Global User Database Structure
export interface UserProfileData {
  tasks: Task[];
  chatHistory: ChatMessage[];
  emails: Email[];
  files: FileDocument[];
  analytics: AnalyticsData | null;
}