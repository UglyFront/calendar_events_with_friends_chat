import { useEffect } from 'react';
import { store } from '../store';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { setOwnStatus } from '../store/authSlice';
import { fetchChats, fetchMessages, markRead, messageReceived, receiveTyping } from '../store/chatsSlice';
import { fetchEvents } from '../store/eventsSlice';
import { fetchFriends, updatePresence } from '../store/friendsSlice';
import { pushToast } from '../store/uiSlice';
import { RealtimeClient, resolvePendingSendError, setActiveRealtimeClient } from '../realtime/RealtimeClient';
import { clampText, messagePreview } from '../lib/format';

/**
 * Держит WebSocket-соединение, пока пользователь авторизован,
 * и раскладывает входящие события по Redux-слайсам.
 */
export function useRealtime(): void {
  const dispatch = useAppDispatch();
  const token = useAppSelector((state) => state.auth.token);
  const userId = useAppSelector((state) => state.auth.user?.id ?? 0);

  useEffect(() => {
    if (!token || !userId) return undefined;

    const client = new RealtimeClient(
      token,
      (event) => {
        switch (event.type) {
          case 'ready': {
            // Соединение авторизовано (в т.ч. после переподключения) — синхронизируем данные.
            dispatch(fetchChats());
            dispatch(fetchFriends());
            dispatch(fetchEvents());
            const activeChatId = store.getState().chats.activeChatId;
            if (activeChatId) {
              dispatch(fetchMessages(activeChatId));
              if (document.visibilityState === 'visible') dispatch(markRead(activeChatId));
            }
            break;
          }
          case 'message:new': {
            const { message } = event;
            dispatch(messageReceived({ message, currentUserId: userId }));
            if (message.senderId === userId) break;

            const state = store.getState();
            const isActive = state.chats.activeChatId === message.chatId;
            if (isActive) {
              // В фоновой вкладке не отмечаем прочитанным — иначе потеряются уведомления.
              if (document.visibilityState === 'visible') dispatch(markRead(message.chatId));
            } else {
              const summary = state.chats.summaries.find((chat) => chat.id === message.chatId);
              if (!summary) dispatch(fetchChats());
              if (document.visibilityState === 'visible') {
                dispatch(pushToast('info', `${message.user.name}: ${clampText(messagePreview(message), 70)}`));
              }
            }
            break;
          }
          case 'typing': {
            dispatch(receiveTyping({ chatId: event.chatId, userId: event.userId, name: event.name, at: Date.now() }));
            break;
          }
          case 'presence': {
            dispatch(updatePresence({ userId: event.userId, status: event.status }));
            break;
          }
          case 'error': {
            // Если ошибка связана с конкретной отправкой — вернём текст в поле ввода.
            resolvePendingSendError(event.requestId, event.message);
            if (event.message) dispatch(pushToast('error', event.message));
            break;
          }
          default:
            break;
        }
      },
      (connected) => {
        dispatch(setOwnStatus(connected ? 'Online' : 'Offline'));
      },
    );

    setActiveRealtimeClient(client);
    client.connect();

    // Вернулись на вкладку — досинхронизируем чаты и отметим активный чат прочитанным.
    const onVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      dispatch(fetchChats());
      const activeChatId = store.getState().chats.activeChatId;
      if (activeChatId) {
        dispatch(fetchMessages(activeChatId));
        dispatch(markRead(activeChatId));
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      setActiveRealtimeClient(null);
      client.disconnect();
      dispatch(setOwnStatus('Offline'));
    };
  }, [token, userId, dispatch]);
}
