import { configureStore } from '@reduxjs/toolkit';
import { setUnauthorizedHandler } from '../api/http';
import authReducer, { clearAuth } from './authSlice';
import calendarReducer from './calendarSlice';
import chatsReducer from './chatsSlice';
import eventsReducer from './eventsSlice';
import friendsReducer from './friendsSlice';
import uiReducer from './uiSlice';

export const store = configureStore({
  reducer: {
    auth: authReducer,
    calendar: calendarReducer,
    events: eventsReducer,
    friends: friendsReducer,
    chats: chatsReducer,
    ui: uiReducer,
  },
});

// Любой 401 на авторизованном запросе (протухший токен) — выходим из аккаунта.
setUnauthorizedHandler(() => {
  store.dispatch(clearAuth());
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
