import { api } from './http';
import type {
  Attachment,
  AuthResponse,
  ChatSummary,
  EventInput,
  EventItem,
  Friendship,
  LoginInput,
  Me,
  Message,
  RegisterInput,
  RsvpStatus,
  SearchUser,
} from './types';

export const authApi = {
  register(body: RegisterInput) {
    return api<AuthResponse>('/auth/register', { method: 'POST', body, auth: false });
  },
  login(body: LoginInput) {
    return api<AuthResponse>('/auth/login', { method: 'POST', body, auth: false });
  },
  me() {
    return api<{ user: Me }>('/auth/me');
  },
};

export const usersApi = {
  search(query: string) {
    return api<{ users: SearchUser[] }>(`/users/search?q=${encodeURIComponent(query)}`);
  },
  updateMe(body: { name?: string; statusText?: string }) {
    return api<{ user: Me }>('/users/me', { method: 'PATCH', body });
  },
  uploadAvatar(file: File) {
    const formData = new FormData();
    formData.append('avatar', file);
    return api<{ user: Me }>('/users/me/avatar', { method: 'POST', formData });
  },
};

export const friendsApi = {
  list() {
    return api<{ friends: Friendship[] }>('/friends');
  },
  request(userId: number) {
    return api<{ friendship: Friendship }>('/friends/requests', { method: 'POST', body: { userId } });
  },
  accept(friendshipId: number) {
    return api<{ friendship: Friendship }>(`/friends/requests/${friendshipId}/accept`, { method: 'POST' });
  },
  remove(friendshipId: number) {
    return api<{ ok: true }>(`/friends/${friendshipId}`, { method: 'DELETE' });
  },
};

export const eventsApi = {
  list() {
    return api<{ events: EventItem[] }>('/events');
  },
  get(id: number) {
    return api<{ event: EventItem }>(`/events/${id}`);
  },
  create(body: EventInput) {
    return api<{ event: EventItem }>('/events', { method: 'POST', body });
  },
  update(id: number, body: Partial<EventInput>) {
    return api<{ event: EventItem }>(`/events/${id}`, { method: 'PATCH', body });
  },
  rsvp(id: number, status: Extract<RsvpStatus, 'going' | 'declined'>) {
    return api<{ event: EventItem }>(`/events/${id}/rsvp`, { method: 'PUT', body: { status } });
  },
  remove(id: number) {
    return api<{ ok: true }>(`/events/${id}`, { method: 'DELETE' });
  },
};

export const chatsApi = {
  list() {
    return api<{ chats: ChatSummary[] }>('/chats');
  },
  markRead(chatId: string) {
    return api<{ ok: true; lastReadMessageId: number }>(`/chats/${encodeURIComponent(chatId)}/read`, {
      method: 'POST',
    });
  },
  messages(chatId: string) {
    return api<{ messages: Message[] }>(`/chats/${encodeURIComponent(chatId)}/messages`);
  },
  upload(chatId: string, file: File) {
    const formData = new FormData();
    formData.append('file', file);
    return api<{ attachment: Attachment }>(`/chats/${encodeURIComponent(chatId)}/attachment`, {
      method: 'POST',
      formData,
    });
  },
  send(chatId: string, body: { text?: string; attachment?: { url: string; type: string; name: string } }) {
    return api<{ message: Message }>(`/chats/${encodeURIComponent(chatId)}/messages`, {
      method: 'POST',
      body,
    });
  },
};
