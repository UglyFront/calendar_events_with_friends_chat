import { createAsyncThunk, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { authApi } from '../api';
import { ApiError, getErrorMessage, tokenStorage } from '../api/http';
import type { AuthResponse, LoginInput, Me, RegisterInput, UserStatus } from '../api/types';

export interface AuthState {
  user: Me | null;
  token: string | null;
  status: 'idle' | 'loading';
  bootstrapped: boolean;
}

const initialState: AuthState = {
  user: null,
  token: tokenStorage.get(),
  status: 'idle',
  bootstrapped: false,
};

/**
 * Восстановление сессии по токену из localStorage при старте приложения.
 * Токен стираем только если сервер точно его отклонил (401/403):
 * при обрыве сети или 5xx оставляем — сессия восстановится позже.
 */
export const bootstrapAuth = createAsyncThunk<Me | null>('auth/bootstrap', async () => {
  if (!tokenStorage.get()) return null;
  try {
    const { user } = await authApi.me();
    return user;
  } catch (error) {
    if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
      tokenStorage.set(null);
    }
    return null;
  }
});

export const login = createAsyncThunk<AuthResponse, LoginInput, { rejectValue: string }>(
  'auth/login',
  async (body, { rejectWithValue }) => {
    try {
      return await authApi.login(body);
    } catch (error) {
      return rejectWithValue(getErrorMessage(error, 'Не удалось войти'));
    }
  },
);

export const register = createAsyncThunk<AuthResponse, RegisterInput, { rejectValue: string }>(
  'auth/register',
  async (body, { rejectWithValue }) => {
    try {
      return await authApi.register(body);
    } catch (error) {
      return rejectWithValue(getErrorMessage(error, 'Не удалось зарегистрироваться'));
    }
  },
);

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setUser(state, action: PayloadAction<Me>) {
      state.user = action.payload;
    },
    /** Собственный статус присутствия (Online, пока открыт WebSocket). */
    setOwnStatus(state, action: PayloadAction<UserStatus>) {
      if (state.user) state.user.status = action.payload;
    },
    clearAuth(state) {
      state.user = null;
      state.token = null;
      state.status = 'idle';
      tokenStorage.set(null);
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(bootstrapAuth.fulfilled, (state, action) => {
        state.bootstrapped = true;
        // При сетевой ошибке токен мог остаться в storage, но user === null — пустим на экран входа.
        state.token = tokenStorage.get();
        state.user = action.payload;
      })
      .addCase(bootstrapAuth.rejected, (state) => {
        state.bootstrapped = true;
      })
      .addCase(login.pending, (state) => {
        state.status = 'loading';
      })
      .addCase(login.fulfilled, (state, action) => {
        state.status = 'idle';
        state.token = action.payload.token;
        state.user = action.payload.user;
        tokenStorage.set(action.payload.token);
      })
      .addCase(login.rejected, (state) => {
        state.status = 'idle';
      })
      .addCase(register.pending, (state) => {
        state.status = 'loading';
      })
      .addCase(register.fulfilled, (state, action) => {
        state.status = 'idle';
        state.token = action.payload.token;
        state.user = action.payload.user;
        tokenStorage.set(action.payload.token);
      })
      .addCase(register.rejected, (state) => {
        state.status = 'idle';
      });
  },
});

export const { setUser, setOwnStatus, clearAuth } = authSlice.actions;
export default authSlice.reducer;
