import { createAsyncThunk, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { chatsApi } from '../api';
import { getErrorMessage } from '../api/http';
import type { ChatSummary, Message } from '../api/types';
import { clearAuth } from './authSlice';
import { deleteEvent } from './eventsSlice';
import { removeFriend, updatePresence } from './friendsSlice';

export interface TypingEntry {
  userId: number;
  name: string;
  at: number;
}

export type MessagesStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface ChatsState {
  summaries: ChatSummary[];
  summariesStatus: 'idle' | 'loading' | 'ready' | 'error';
  /** Версия данных: растёт при WS-событиях и мутациях, чтобы устаревший fetchChats не откатывал состояние. */
  revision: number;
  activeChatId: string | null;
  messages: Record<string, Message[]>;
  messagesStatus: Record<string, MessagesStatus>;
  typing: Record<string, TypingEntry[]>;
}

const initialState: ChatsState = {
  summaries: [],
  summariesStatus: 'idle',
  revision: 0,
  activeChatId: null,
  messages: {},
  messagesStatus: {},
  typing: {},
};

export const fetchChats = createAsyncThunk<
  { chats: ChatSummary[]; revision: number },
  void,
  { rejectValue: string }
>('chats/fetch', async (_, { getState, rejectWithValue }) => {
  const revision = (getState() as { chats: { revision: number } }).chats.revision;
  try {
    const { chats } = await chatsApi.list();
    return { chats, revision };
  } catch (error) {
    return rejectWithValue(getErrorMessage(error, 'Не удалось загрузить чаты'));
  }
});

export const fetchMessages = createAsyncThunk<
  { chatId: string; messages: Message[] },
  string,
  { rejectValue: string }
>('chats/messages', async (chatId, { rejectWithValue }) => {
  try {
    const { messages } = await chatsApi.messages(chatId);
    return { chatId, messages };
  } catch (error) {
    return rejectWithValue(getErrorMessage(error, 'Не удалось загрузить сообщения'));
  }
});

export const markRead = createAsyncThunk<{ chatId: string; lastReadMessageId: number }, string, { rejectValue: string }>(
  'chats/read',
  async (chatId, { rejectWithValue }) => {
    try {
      const res = await chatsApi.markRead(chatId);
      return { chatId, lastReadMessageId: res.lastReadMessageId };
    } catch (error) {
      return rejectWithValue(getErrorMessage(error));
    }
  },
);

function removeChatFromState(state: ChatsState, chatId: string): void {
  state.summaries = state.summaries.filter((summary) => summary.id !== chatId);
  delete state.messages[chatId];
  delete state.messagesStatus[chatId];
  delete state.typing[chatId];
  if (state.activeChatId === chatId) state.activeChatId = null;
  state.revision += 1;
}

function sortSummaries(summaries: ChatSummary[]): void {
  summaries.sort((a, b) => {
    if (a.updatedAt === b.updatedAt) return a.id.localeCompare(b.id);
    return a.updatedAt < b.updatedAt ? 1 : -1;
  });
}

/** Слияние сообщений по id (без дублей), хронологический порядок, не больше 500 последних. */
function mergeMessages(existing: Message[], incoming: Message[]): Message[] {
  const byId = new Map<number, Message>();
  existing.forEach((message) => byId.set(message.id, message));
  incoming.forEach((message) => byId.set(message.id, message));
  return [...byId.values()].sort((a, b) => a.id - b.id).slice(-500);
}

const chatsSlice = createSlice({
  name: 'chats',
  initialState,
  reducers: {
    setActiveChat(state, action: PayloadAction<string | null>) {
      state.activeChatId = action.payload;
    },
    /** «Печатает…» от другого участника чата. */
    receiveTyping(state, action: PayloadAction<{ chatId: string; userId: number; name: string; at?: number }>) {
      const { chatId, userId, name, at } = action.payload;
      const list = state.typing[chatId] ?? [];
      const next = list.filter((entry) => entry.userId !== userId);
      next.push({ userId, name, at: at ?? Date.now() });
      state.typing[chatId] = next;
    },
    /** Убирает «печатает…» старше 3.5 секунд (вызывается по таймеру из чата). */
    pruneTyping(state, action: PayloadAction<number>) {
      const threshold = action.payload - 3500;
      Object.keys(state.typing).forEach((chatId) => {
        const fresh = state.typing[chatId].filter((entry) => entry.at > threshold);
        if (fresh.length) state.typing[chatId] = fresh;
        else delete state.typing[chatId];
      });
    },
    /** Пришло новое сообщение (WebSocket или REST-фолбэк). */
    messageReceived(state, action: PayloadAction<{ message: Message; currentUserId: number }>) {
      const { message, currentUserId } = action.payload;
      const chatId = message.chatId;
      state.revision += 1;

      const list = state.messages[chatId];
      if (list && !list.some((item) => item.id === message.id)) {
        list.push(message);
        list.sort((a, b) => a.id - b.id);
      }

      const typingList = state.typing[chatId];
      if (typingList?.length) {
        const remaining = typingList.filter((entry) => entry.userId !== message.senderId);
        if (remaining.length) state.typing[chatId] = remaining;
        else delete state.typing[chatId];
      }

      const summary = state.summaries.find((item) => item.id === chatId);
      if (!summary) return;

      // Дубль (REST + WS или повторная доставка) не должен повторно увеличивать unread
      const isDuplicate = Boolean(summary.lastMessage && message.id <= summary.lastMessage.id);
      if (isDuplicate) return;

      summary.lastMessage = message;
      summary.updatedAt = message.createdAt;
      if (message.senderId !== currentUserId && state.activeChatId !== chatId) {
        summary.unread += 1;
      }
      sortSummaries(state.summaries);
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchChats.pending, (state) => {
        if (state.summaries.length === 0) state.summariesStatus = 'loading';
      })
      .addCase(fetchChats.fulfilled, (state, action) => {
        state.summariesStatus = 'ready';
        // Если за время запроса пришли WS-события или мы отметили чат прочитанным — не откатываем состояние.
        if (action.payload.revision === state.revision || state.summaries.length === 0) {
          state.summaries = action.payload.chats;
          sortSummaries(state.summaries);
        }
      })
      .addCase(fetchChats.rejected, (state) => {
        state.summariesStatus = state.summaries.length ? 'ready' : 'error';
      })
      .addCase(fetchMessages.pending, (state, action) => {
        state.messagesStatus[action.meta.arg] = 'loading';
      })
      .addCase(fetchMessages.fulfilled, (state, action) => {
        const { chatId, messages } = action.payload;
        // Мёржим, а не заменяем: сообщение могло прийти по WS, пока GET был в пути.
        state.messages[chatId] = mergeMessages(state.messages[chatId] ?? [], messages);
        state.messagesStatus[chatId] = 'ready';
      })
      .addCase(fetchMessages.rejected, (state, action) => {
        state.messagesStatus[action.meta.arg] = 'error';
      })
      .addCase(markRead.fulfilled, (state, action) => {
        const summary = state.summaries.find((item) => item.id === action.payload.chatId);
        if (summary && summary.unread !== 0) {
          summary.unread = 0;
          state.revision += 1;
        }
      })
      .addCase(deleteEvent.fulfilled, (state, action) => {
        removeChatFromState(state, `event-${action.payload}`);
      })
      .addCase(removeFriend.fulfilled, (state, action) => {
        removeChatFromState(state, `friend-${action.payload}`);
      })
      .addCase(updatePresence, (state, action) => {
        const { userId, status } = action.payload;
        state.summaries.forEach((summary) => {
          if (summary.friend && summary.friend.id === userId) summary.friend.status = status;
        });
      })
      .addCase(clearAuth, () => initialState);
  },
});

export const { setActiveChat, messageReceived, receiveTyping, pruneTyping } = chatsSlice.actions;
export default chatsSlice.reducer;
