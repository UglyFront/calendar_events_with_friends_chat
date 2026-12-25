import type { RootState } from './index';

export const selectUser = (state: RootState) => state.auth.user;
export const selectIsAuthenticated = (state: RootState) => Boolean(state.auth.token);

export const selectUnreadTotal = (state: RootState) =>
  state.chats.summaries.reduce((total, chat) => total + chat.unread, 0);

export const selectPendingRequestsCount = (state: RootState) =>
  state.friends.items.filter((item) => item.direction === 'incoming').length;
