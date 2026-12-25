import { createAsyncThunk, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { friendsApi } from '../api';
import { getErrorMessage } from '../api/http';
import type { Friendship, UserStatus } from '../api/types';
import { clearAuth } from './authSlice';

export interface FriendsState {
  items: Friendship[];
  status: 'idle' | 'loading' | 'ready' | 'error';
  error: string | null;
  /** Версия данных против перезаписи устаревшими ответами поллинга. */
  revision: number;
}

const initialState: FriendsState = {
  items: [],
  status: 'idle',
  error: null,
  revision: 0,
};

export const fetchFriends = createAsyncThunk<
  { friends: Friendship[]; revision: number },
  void,
  { rejectValue: string }
>('friends/fetch', async (_, { getState, rejectWithValue }) => {
  const revision = (getState() as { friends: { revision: number } }).friends.revision;
  try {
    const { friends } = await friendsApi.list();
    return { friends, revision };
  } catch (error) {
    return rejectWithValue(getErrorMessage(error, 'Не удалось загрузить друзей'));
  }
});

export const sendFriendRequest = createAsyncThunk<Friendship, number, { rejectValue: string }>(
  'friends/sendRequest',
  async (userId, { rejectWithValue }) => {
    try {
      const { friendship } = await friendsApi.request(userId);
      return friendship;
    } catch (error) {
      return rejectWithValue(getErrorMessage(error, 'Не удалось отправить заявку'));
    }
  },
);

export const acceptRequest = createAsyncThunk<Friendship, number, { rejectValue: string }>(
  'friends/acceptRequest',
  async (friendshipId, { rejectWithValue }) => {
    try {
      const { friendship } = await friendsApi.accept(friendshipId);
      return friendship;
    } catch (error) {
      return rejectWithValue(getErrorMessage(error, 'Не удалось принять заявку'));
    }
  },
);

export const removeFriend = createAsyncThunk<number, number, { rejectValue: string }>(
  'friends/removeFriend',
  async (friendshipId, { rejectWithValue }) => {
    try {
      await friendsApi.remove(friendshipId);
      return friendshipId;
    } catch (error) {
      return rejectWithValue(getErrorMessage(error, 'Не удалось удалить из друзей'));
    }
  },
);

function upsertFriendship(items: Friendship[], friendship: Friendship): Friendship[] {
  const index = items.findIndex((item) => item.id === friendship.id);
  if (index < 0) return [...items, friendship];
  const next = [...items];
  next[index] = friendship;
  return next;
}

const friendsSlice = createSlice({
  name: 'friends',
  initialState,
  reducers: {
    /** Обновление онлайна из WebSocket-события presence. */
    updatePresence(state, action: PayloadAction<{ userId: number; status: UserStatus }>) {
      const { userId, status } = action.payload;
      state.items.forEach((item) => {
        if (item.friend.id === userId) item.friend.status = status;
      });
      state.revision += 1;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchFriends.pending, (state) => {
        if (state.items.length === 0) state.status = 'loading';
      })
      .addCase(fetchFriends.fulfilled, (state, action) => {
        state.status = 'ready';
        state.error = null;
        if (action.payload.revision === state.revision || state.items.length === 0) {
          state.items = action.payload.friends;
        }
      })
      .addCase(fetchFriends.rejected, (state, action) => {
        state.error = action.payload ?? 'Не удалось загрузить друзей';
        state.status = state.items.length ? 'ready' : 'error';
      })
      .addCase(sendFriendRequest.fulfilled, (state, action) => {
        state.items = upsertFriendship(state.items, action.payload);
        state.revision += 1;
      })
      .addCase(acceptRequest.fulfilled, (state, action) => {
        state.items = upsertFriendship(state.items, action.payload);
        state.revision += 1;
      })
      .addCase(removeFriend.fulfilled, (state, action) => {
        state.items = state.items.filter((item) => item.id !== action.payload);
        state.revision += 1;
      })
      .addCase(clearAuth, () => initialState);
  },
});

export const { updatePresence } = friendsSlice.actions;
export default friendsSlice.reducer;
