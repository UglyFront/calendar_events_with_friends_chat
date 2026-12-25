import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { eventsApi } from '../api';
import { getErrorMessage } from '../api/http';
import type { EventInput, EventItem, RsvpStatus } from '../api/types';
import { sortEvents } from '../lib/events';
import { clearAuth } from './authSlice';

export interface EventsState {
  items: EventItem[];
  status: 'idle' | 'loading' | 'ready' | 'error';
  error: string | null;
  /** Версия данных: растёт при каждом локальном изменении, чтобы устаревшие ответы fetch не затирали свежее. */
  revision: number;
}

const initialState: EventsState = {
  items: [],
  status: 'idle',
  error: null,
  revision: 0,
};

export const fetchEvents = createAsyncThunk<
  { events: EventItem[]; revision: number },
  void,
  { rejectValue: string }
>('events/fetch', async (_, { getState, rejectWithValue }) => {
  const revision = (getState() as { events: { revision: number } }).events.revision;
  try {
    const { events } = await eventsApi.list();
    return { events: sortEvents(events), revision };
  } catch (error) {
    return rejectWithValue(getErrorMessage(error, 'Не удалось загрузить события'));
  }
});

export const createEvent = createAsyncThunk<EventItem, EventInput, { rejectValue: string }>(
  'events/create',
  async (input, { rejectWithValue }) => {
    try {
      const { event } = await eventsApi.create(input);
      return event;
    } catch (error) {
      return rejectWithValue(getErrorMessage(error, 'Не удалось создать событие'));
    }
  },
);

export const updateEvent = createAsyncThunk<
  EventItem,
  { id: number; input: Partial<EventInput> },
  { rejectValue: string }
>('events/update', async ({ id, input }, { rejectWithValue }) => {
  try {
    const { event } = await eventsApi.update(id, input);
    return event;
  } catch (error) {
    return rejectWithValue(getErrorMessage(error, 'Не удалось сохранить изменения'));
  }
});

export const setRsvp = createAsyncThunk<
  EventItem,
  { id: number; status: Extract<RsvpStatus, 'going' | 'declined'> },
  { rejectValue: string }
>('events/rsvp', async ({ id, status }, { rejectWithValue }) => {
  try {
    const { event } = await eventsApi.rsvp(id, status);
    return event;
  } catch (error) {
    return rejectWithValue(getErrorMessage(error, 'Не удалось обновить ответ'));
  }
});

export const deleteEvent = createAsyncThunk<number, number, { rejectValue: string }>(
  'events/deleteEvent',
  async (id, { rejectWithValue }) => {
    try {
      await eventsApi.remove(id);
      return id;
    } catch (error) {
      return rejectWithValue(getErrorMessage(error, 'Не удалось удалить событие'));
    }
  },
);

function upsertEvent(items: EventItem[], event: EventItem): EventItem[] {
  const index = items.findIndex((item) => item.id === event.id);
  const next = [...items];
  if (index >= 0) next[index] = event;
  else next.push(event);
  return sortEvents(next);
}

const eventsSlice = createSlice({
  name: 'events',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchEvents.pending, (state) => {
        if (state.items.length === 0) state.status = 'loading';
      })
      .addCase(fetchEvents.fulfilled, (state, action) => {
        state.status = 'ready';
        state.error = null;
        // Применяем ответ, только если за время запроса не было локальных изменений
        // (или список ещё пуст — иначе потеряем первичную загрузку).
        if (action.payload.revision === state.revision || state.items.length === 0) {
          state.items = action.payload.events;
        }
      })
      .addCase(fetchEvents.rejected, (state, action) => {
        state.error = action.payload ?? 'Не удалось загрузить события';
        state.status = state.items.length ? 'ready' : 'error';
      })
      .addCase(createEvent.fulfilled, (state, action) => {
        state.items = upsertEvent(state.items, action.payload);
        state.status = 'ready';
        state.revision += 1;
      })
      .addCase(updateEvent.fulfilled, (state, action) => {
        state.items = upsertEvent(state.items, action.payload);
        state.revision += 1;
      })
      .addCase(setRsvp.fulfilled, (state, action) => {
        state.items = upsertEvent(state.items, action.payload);
        state.revision += 1;
      })
      .addCase(deleteEvent.fulfilled, (state, action) => {
        state.items = state.items.filter((item) => item.id !== action.payload);
        state.revision += 1;
      })
      .addCase(clearAuth, () => initialState);
  },
});

export default eventsSlice.reducer;
