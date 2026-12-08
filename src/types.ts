export type RoutePath = '/' | '/chat' | '/account' | '/login' | '/signup';

export type AuthProviderKind = 'google' | 'password';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  provider: AuthProviderKind;
  emailVerified: boolean;
  photoUrl?: string;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  content: string;
  timestamp: string;
  sequence?: number;
}

export interface LoginNotice {
  message: string;
  email?: string;
}
