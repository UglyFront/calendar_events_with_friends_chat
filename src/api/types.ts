export type UserStatus = 'Online' | 'Offline';
export type RsvpStatus = 'going' | 'invited' | 'declined';
export type FileType = 'image' | 'video' | 'audio' | 'file';
export type FriendshipStatus = 'pending' | 'accepted';
export type FriendshipDirection = 'incoming' | 'outgoing' | 'friends';
export type UserRelation = 'none' | 'friend' | 'outgoing' | 'incoming';
export type ChatType = 'friend' | 'event';

export interface UserPublic {
  id: number;
  name: string;
  login: string;
  img: string;
  statusText: string;
  status: UserStatus;
}

export interface Me extends UserPublic {
  email: string;
}

export interface Friendship {
  id: number;
  status: FriendshipStatus;
  direction: FriendshipDirection;
  friend: UserPublic;
  createdAt: string;
}

export interface SearchUser extends UserPublic {
  relation: UserRelation;
}

export interface EventParticipant {
  user: UserPublic;
  status: RsvpStatus;
}

export interface EventItem {
  id: number;
  name: string;
  description: string;
  color: string;
  date: string;
  startTime: string;
  endTime: string;
  ownerId: number;
  myStatus: RsvpStatus;
  participants: EventParticipant[];
  createdAt: string;
  updatedAt: string;
}

export interface EventBrief {
  id: number;
  name: string;
  color: string;
  date: string;
  startTime: string;
  endTime: string;
  ownerId: number;
}

export interface Message {
  id: number;
  chatId: string;
  senderId: number;
  text: string;
  fileUrl: string;
  fileType: FileType | '';
  fileName: string;
  createdAt: string;
  user: UserPublic;
}

export interface ChatSummary {
  id: string;
  type: ChatType;
  title: string;
  friend?: UserPublic;
  event?: EventBrief;
  lastMessage: Message | null;
  unread: number;
  updatedAt: string;
}

export interface Attachment {
  url: string;
  type: FileType;
  name: string;
  size: number;
}

export interface AuthResponse {
  token: string;
  user: Me;
}

export interface EventInput {
  name: string;
  description?: string;
  date: string;
  startTime: string;
  endTime: string;
  color?: string;
  inviteeIds?: number[];
}

export interface RegisterInput {
  name: string;
  login: string;
  email: string;
  password: string;
}

export interface LoginInput {
  login: string;
  password: string;
}

/** События, которые сервер присылает по WebSocket. */
export type RealtimeEvent =
  | { type: 'ready'; user: { id: number; name: string } }
  | { type: 'message:new'; chatId: string; message: Message }
  | { type: 'typing'; chatId: string; userId: number; name: string }
  | { type: 'presence'; userId: number; status: UserStatus }
  | { type: 'error'; requestId?: string; message: string }
  | { type: 'pong' };
