import { describe, expect, it } from 'vitest';
import type { ChatSummary, Message } from '../api/types';
import chatsReducer, {
  fetchChats,
  fetchMessages,
  markRead,
  messageReceived,
  pruneTyping,
  receiveTyping,
  setActiveChat,
} from './chatsSlice';
import { deleteEvent } from './eventsSlice';

function makeMessage(overrides: Partial<Message> = {}): Message {
  return {
    id: 1,
    chatId: 'friend-1',
    senderId: 2,
    text: 'Привет',
    fileUrl: '',
    fileType: '',
    fileName: '',
    createdAt: '2026-12-26T10:00:00.000Z',
    user: { id: 2, name: 'Борис', login: 'boris', img: '', statusText: '', status: 'Online' },
    ...overrides,
  };
}

function makeSummary(overrides: Partial<ChatSummary> = {}): ChatSummary {
  return {
    id: 'friend-1',
    type: 'friend',
    title: 'Борис',
    lastMessage: null,
    unread: 0,
    updatedAt: '2026-12-26T09:00:00.000Z',
    ...overrides,
  };
}

describe('chatsSlice', () => {
  it('добавляет сообщение, дедуплицирует по id и увеличивает unread только для неактивного чужого чата', () => {
    let state = chatsReducer(
      undefined,
      fetchChats.fulfilled(
        { chats: [makeSummary({ id: 'friend-1' }), makeSummary({ id: 'friend-2', title: 'Вика', unread: 0 })], revision: 0 },
        'req',
      ),
    );

    // Активный чат — unread не растёт
    state = chatsReducer(state, setActiveChat('friend-1'));
    state = chatsReducer(state, messageReceived({ message: makeMessage({ id: 1, chatId: 'friend-1' }), currentUserId: 1 }));
    expect(state.summaries.find((s) => s.id === 'friend-1')?.unread).toBe(0);

    // Неактивный чат — unread растёт, дубль по id игнорируется
    state = chatsReducer(state, messageReceived({ message: makeMessage({ id: 2, chatId: 'friend-2' }), currentUserId: 1 }));
    state = chatsReducer(state, messageReceived({ message: makeMessage({ id: 2, chatId: 'friend-2' }), currentUserId: 1 }));
    expect(state.summaries.find((s) => s.id === 'friend-2')?.unread).toBe(1);

    // Своё сообщение не увеличивает unread
    state = chatsReducer(state, messageReceived({ message: makeMessage({ id: 3, chatId: 'friend-2', senderId: 1 }), currentUserId: 1 }));
    expect(state.summaries.find((s) => s.id === 'friend-2')?.unread).toBe(1);
    expect(state.summaries.find((s) => s.id === 'friend-2')?.lastMessage?.id).toBe(3);
  });

  it('fetchMessages.fulfilled мёржит сообщения, пришедшие по WS во время запроса', () => {
    // Пользователь уже открывал чат: в кэше одно сообщение
    let state = chatsReducer(
      undefined,
      fetchMessages.fulfilled({ chatId: 'friend-1', messages: [makeMessage({ id: 10 })] }, 'req', 'friend-1'),
    );
    // Пока летел повторный GET, пришло новое сообщение по WS
    state = chatsReducer(state, messageReceived({ message: makeMessage({ id: 11, text: 'Свежее' }), currentUserId: 1 }));
    // Старый снимок GET (только id 10) не должен затирать id 11
    state = chatsReducer(
      state,
      fetchMessages.fulfilled({ chatId: 'friend-1', messages: [makeMessage({ id: 10 })] }, 'req2', 'friend-1'),
    );
    expect(state.messages['friend-1'].map((m) => m.id)).toEqual([10, 11]);
    expect(state.messagesStatus['friend-1']).toBe('ready');
  });

  it('markRead сбрасывает unread, а устаревший fetchChats не откатывает состояние', () => {
    let state = chatsReducer(
      undefined,
      fetchChats.fulfilled({ chats: [makeSummary({ unread: 3 })], revision: 0 }, 'req'),
    );
    state = chatsReducer(state, messageReceived({ message: makeMessage({ id: 5 }), currentUserId: 1 }));
    state = chatsReducer(state, markRead.fulfilled({ chatId: 'friend-1', lastReadMessageId: 5 }, 'req2', 'friend-1'));
    expect(state.summaries[0].unread).toBe(0);

    const revisionBeforeStale = state.revision;
    // Ответ поллинга, начатого до markRead/WS (старая revision), не применяется
    state = chatsReducer(
      state,
      fetchChats.fulfilled({ chats: [makeSummary({ unread: 7 })], revision: revisionBeforeStale - 1 }, 'req3'),
    );
    expect(state.summaries[0].unread).toBe(0);
    expect(state.summariesStatus).toBe('ready');
  });

  it('удаление события убирает чат события и его сообщения', () => {
    let state = chatsReducer(
      undefined,
      fetchChats.fulfilled(
        { chats: [makeSummary({ id: 'event-4', type: 'event', title: 'Ужин' }), makeSummary({ id: 'friend-1' })], revision: 0 },
        'req',
      ),
    );
    state = chatsReducer(state, setActiveChat('event-4'));
    state = chatsReducer(state, deleteEvent.fulfilled(4, 'req2', 4));
    expect(state.summaries.map((s) => s.id)).toEqual(['friend-1']);
    expect(state.activeChatId).toBeNull();
  });

  it('typing: добавляет, обновляет и очищает устаревшие записи; сообщение снимает индикатор', () => {
    let state = chatsReducer(undefined, receiveTyping({ chatId: 'friend-1', userId: 2, name: 'Борис', at: 1000 }));
    expect(state.typing['friend-1']).toHaveLength(1);

    state = chatsReducer(state, messageReceived({ message: makeMessage({ senderId: 2 }), currentUserId: 1 }));
    expect(state.typing['friend-1']).toBeUndefined();

    state = chatsReducer(state, receiveTyping({ chatId: 'friend-1', userId: 2, name: 'Борис', at: 1000 }));
    state = chatsReducer(state, pruneTyping(5000)); // 1000 < 5000 - 3500 → устарело
    expect(state.typing['friend-1']).toBeUndefined();
  });
});
