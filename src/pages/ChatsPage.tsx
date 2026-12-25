import {
  Fragment,
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type CSSProperties,
  type ChangeEvent,
  type DragEvent as ReactDragEvent,
  type KeyboardEvent,
} from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarDays,
  FileText,
  MessageCircle,
  MessagesSquare,
  Mic,
  Paperclip,
  RefreshCw,
  Send,
  Trash2,
  Upload,
} from 'lucide-react';
import Avatar from '../components/Avatar';
import AudioPlayer from '../components/AudioPlayer';
import EmptyState from '../components/EmptyState';
import PageHeader from '../components/PageHeader';
import Spinner from '../components/Spinner';
import { chatsApi } from '../api';
import { getErrorMessage } from '../api/http';
import type { ChatSummary, Message } from '../api/types';
import { createRequestId, realtime, trackPendingSend } from '../realtime/RealtimeClient';
import { fetchChats, fetchMessages, markRead, messageReceived, pruneTyping, setActiveChat } from '../store/chatsSlice';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { openCreateEvent, openEventView, pushToast } from '../store/uiSlice';
import { contrastText } from '../lib/colors';
import { formatChatTime, formatDateShort, formatMessageDay, formatTime, toISODate } from '../lib/date';
import { MEMBER_FORMS, cx, messagePreview, plural } from '../lib/format';
import { useAttachmentUrl } from '../lib/useAttachmentUrl';

const EMPTY_MESSAGES: Message[] = [];
const TYPING_TTL = 3500;

function dragHasFiles(event: { dataTransfer: DataTransfer | null }): boolean {
  const types = event.dataTransfer?.types;
  return Boolean(types && Array.from(types).includes('Files'));
}

export default function ChatsPage() {
  const { chatId } = useParams<{ chatId?: string }>();
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const user = useAppSelector((state) => state.auth.user);
  const summaries = useAppSelector((state) => state.chats.summaries);
  const summariesStatus = useAppSelector((state) => state.chats.summariesStatus);

  // Свежий список чатов при входе на страницу
  useEffect(() => {
    dispatch(fetchChats());
  }, [dispatch]);

  // Открытие чата: активный чат + загрузка сообщений + отметка о прочтении
  useEffect(() => {
    dispatch(setActiveChat(chatId ?? null));
    if (!chatId) return undefined;

    let cancelled = false;
    (async () => {
      try {
        await dispatch(fetchMessages(chatId)).unwrap();
        if (!cancelled) dispatch(markRead(chatId));
      } catch {
        /* статус ошибки уже в сторе — покажем его в переписке */
      }
    })();

    return () => {
      cancelled = true;
      dispatch(setActiveChat(null));
    };
  }, [chatId, dispatch]);

  const activeSummary = chatId ? summaries.find((item) => item.id === chatId) ?? null : null;
  const unreadTotal = summaries.reduce((sum, item) => sum + item.unread, 0);

  if (!user) return null;

  return (
    <>
      <PageHeader title="Чаты" subtitle="Обсуждайте встречи и просто болтайте" />

      <div className="chats-shell">
        <aside className={cx('chat-list-pane', chatId && 'is-hidden-mobile')} aria-label="Список чатов">
          <div className="chat-list-head">
            <h2 className="chat-list-title">Сообщения</h2>
            {unreadTotal > 0 && <span className="count-pill count-pill--accent">{unreadTotal}</span>}
          </div>

          {summariesStatus === 'loading' && summaries.length === 0 ? (
            <div className="chat-list-state">
              <Spinner />
              <span>Загружаем чаты…</span>
            </div>
          ) : summariesStatus === 'error' && summaries.length === 0 ? (
            <div className="chat-list-state">
              <span>Не удалось загрузить чаты</span>
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => dispatch(fetchChats())}
              >
                <RefreshCw size={15} />
                Повторить
              </button>
            </div>
          ) : summaries.length === 0 ? (
            <EmptyState
              icon={MessagesSquare}
              title="Пока нет чатов"
              description="Добавьте друзей или создайте событие — чаты появятся здесь автоматически."
              action={
                <div className="chat-list-empty-actions">
                  <Link to="/friends" className="btn btn--secondary btn--sm">
                    Найти друзей
                  </Link>
                  <button
                    type="button"
                    className="btn btn--primary btn--sm"
                    onClick={() => dispatch(openCreateEvent())}
                  >
                    Создать событие
                  </button>
                </div>
              }
            />
          ) : (
            <ul className="chat-list">
              {summaries.map((summary) => (
                <li key={summary.id}>
                  <ChatListItem
                    summary={summary}
                    active={summary.id === chatId}
                    userId={user.id}
                    onClick={() => navigate(`/chats/${summary.id}`)}
                  />
                </li>
              ))}
            </ul>
          )}
        </aside>

        <section className={cx('chat-pane', !chatId && 'is-hidden-mobile')} aria-label="Переписка">
          {!chatId ? (
            <div className="chat-placeholder">
              <span className="chat-placeholder__art">
                <MessagesSquare size={34} />
              </span>
              <strong>Выберите чат</strong>
              <p>Здесь появится переписка с друзьями и участниками событий. Слева — все ваши чаты.</p>
            </div>
          ) : activeSummary ? (
            <ChatConversation key={activeSummary.id} summary={activeSummary} userId={user.id} />
          ) : summariesStatus === 'error' ? (
            <div className="chat-placeholder">
              <span className="chat-placeholder__art">
                <MessageCircle size={34} />
              </span>
              <strong>Не удалось загрузить чаты</strong>
              <p>Проверьте соединение с сервером и попробуйте ещё раз.</p>
              <button type="button" className="btn btn--secondary btn--sm" onClick={() => dispatch(fetchChats())}>
                <RefreshCw size={15} />
                Повторить
              </button>
            </div>
          ) : summariesStatus === 'ready' ? (
            <div className="chat-placeholder">
              <span className="chat-placeholder__art">
                <MessageCircle size={34} />
              </span>
              <strong>Чат недоступен</strong>
              <p>Возможно, событие удалено или вы больше не участник. Выберите другой чат из списка.</p>
              <button type="button" className="btn btn--secondary btn--sm" onClick={() => navigate('/chats')}>
                <ArrowLeft size={16} />
                К списку чатов
              </button>
            </div>
          ) : (
            <div className="chat-placeholder">
              <Spinner className="spinner--lg" />
              <p>Открываем чат…</p>
            </div>
          )}
        </section>
      </div>
    </>
  );
}

/* ============================================================
   Элемент списка чатов
   ============================================================ */
function previewText(summary: ChatSummary, userId: number): string {
  const message = summary.lastMessage;
  if (!message) {
    return summary.type === 'event' ? 'Чат события — обсудите детали' : 'Начните переписку';
  }
  const body = messagePreview(message);
  if (message.senderId === userId) return `Вы: ${body}`;
  if (summary.type === 'event') return `${message.user.name}: ${body}`;
  return body;
}

function ChatListItem({
  summary,
  active,
  userId,
  onClick,
}: {
  summary: ChatSummary;
  active: boolean;
  userId: number;
  onClick: () => void;
}) {
  const friend = summary.friend;
  const event = summary.event;
  const preview = previewText(summary, userId);
  const last = summary.lastMessage;
  const buttonRef = useRef<HTMLButtonElement>(null);

  // Открытый чат всегда виден в списке (например, при переходе по прямой ссылке)
  useEffect(() => {
    if (active) buttonRef.current?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  return (
    <button
      ref={buttonRef}
      type="button"
      className={cx('chat-item', active && 'is-active')}
      onClick={onClick}
      aria-current={active ? 'true' : undefined}
    >
      {summary.type === 'friend' && friend ? (
        <Avatar name={friend.name} img={friend.img} size={44} online={friend.status === 'Online'} />
      ) : (
        <span
          className="chat-item__event-avatar"
          style={event ? ({ background: event.color, color: contrastText(event.color) } as CSSProperties) : undefined}
        >
          <CalendarDays size={20} />
        </span>
      )}

      <span className="chat-item__body">
        <span className="chat-item__top">
          <span className="chat-item__title">{summary.title}</span>
          {last && <span className="chat-item__time">{formatChatTime(summary.updatedAt)}</span>}
        </span>
        <span className="chat-item__bottom">
          <span className="chat-item__preview">{preview}</span>
          {summary.unread > 0 && (
            <span className="chat-item__unread">{summary.unread > 99 ? '99+' : summary.unread}</span>
          )}
        </span>
      </span>
    </button>
  );
}

/* ============================================================
   Переписка
   ============================================================ */
function ChatConversation({ summary, userId }: { summary: ChatSummary; userId: number }) {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const messages = useAppSelector((state) => state.chats.messages[summary.id]) ?? EMPTY_MESSAGES;
  const status = useAppSelector((state) => state.chats.messagesStatus[summary.id]) ?? 'idle';
  const typingEntries = useAppSelector((state) => state.chats.typing[summary.id]);
  const events = useAppSelector((state) => state.events.items);
  const bodyRef = useRef<HTMLDivElement>(null);
  const stickToBottomRef = useRef(true);
  const composerRef = useRef<ChatComposerHandle>(null);
  const dragDepthRef = useRef(0);
  const [dragActive, setDragActive] = useState(false);

  const friend = summary.friend;
  const event = summary.event;
  const fullEvent = event ? events.find((item) => item.id === event.id) : undefined;

  // «Печатает…»: периодически чистим устаревшие записи
  useEffect(() => {
    if (!typingEntries?.length) return undefined;
    const timer = window.setInterval(() => dispatch(pruneTyping(Date.now())), 1200);
    return () => window.clearInterval(timer);
  }, [typingEntries?.length, dispatch]);

  const activeTypers = (typingEntries ?? []).filter(
    (entry) => entry.userId !== userId && entry.at > Date.now() - TYPING_TTL,
  );

  const scrollChatToBottom = () => {
    const el = bodyRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  };

  const handleChatScroll = () => {
    const el = bodyRef.current;
    if (!el) return;
    // Держимся низа, пока пользователь не отлистал вверх (запас 80px)
    stickToBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  };

  // Автопрокрутка вниз при открытии чата и новых сообщениях.
  // Скроллим именно .chat-body (а не scrollIntoView, который задевает и .app__main).
  useEffect(() => {
    stickToBottomRef.current = true;
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      scrollChatToBottom();
      raf2 = requestAnimationFrame(scrollChatToBottom);
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
    // summary.id и messages.length — триггеры нового чата/новых сообщений
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [summary.id, messages.length]);

  // Если высота ленты изменилась (подгрузились шрифты, blob-вложения, картинки) —
  // остаёмся внизу, пока пользователь сам не пролистал переписку вверх.
  useEffect(() => {
    const el = bodyRef.current;
    if (!el) return undefined;
    let raf = 0;
    const stick = () => {
      if (!stickToBottomRef.current) return;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const node = bodyRef.current;
        if (node && stickToBottomRef.current) node.scrollTop = node.scrollHeight;
      });
    };
    const mutation = new MutationObserver(stick);
    mutation.observe(el, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['src'],
    });
    const resize = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(stick) : null;
    resize?.observe(el);
    window.addEventListener('povod:chat-media-loaded', stick);
    void document.fonts?.ready.then(stick).catch(() => undefined);
    return () => {
      cancelAnimationFrame(raf);
      mutation.disconnect();
      resize?.disconnect();
      window.removeEventListener('povod:chat-media-loaded', stick);
    };
  }, [summary.id]);

  let subtitle = '';
  if (summary.type === 'friend' && friend) {
    subtitle = `${friend.status === 'Online' ? 'в сети' : 'не в сети'}${friend.statusText ? ` · ${friend.statusText}` : ''}`;
  } else if (event) {
    const participants = fullEvent?.participants.length;
    subtitle = `${formatDateShort(event.date, true)} · ${event.startTime}–${event.endTime}`;
    if (participants) subtitle += ` · ${participants} ${plural(participants, MEMBER_FORMS)}`;
  }

  const typingLabel =
    activeTypers.length === 1
      ? `${activeTypers[0].name} печатает…`
      : activeTypers.length > 1
        ? `${activeTypers.map((entry) => entry.name).join(', ')} печатают…`
        : '';

  // Защита от случайного открытия файла браузером, если промахнуться мимо зоны чата,
  // и сброс оверлея, если перетаскивание отменили (Esc / уход из окна).
  useEffect(() => {
    const prevent = (event: DragEvent) => {
      if (dragHasFiles(event)) event.preventDefault();
    };
    const reset = () => {
      dragDepthRef.current = 0;
      setDragActive(false);
    };
    const onWindowDrop = (event: DragEvent) => {
      if (!dragHasFiles(event)) return;
      event.preventDefault();
      reset();
    };
    window.addEventListener('dragover', prevent);
    window.addEventListener('drop', onWindowDrop);
    window.addEventListener('dragend', reset);
    window.addEventListener('blur', reset);
    return () => {
      window.removeEventListener('dragover', prevent);
      window.removeEventListener('drop', onWindowDrop);
      window.removeEventListener('dragend', reset);
      window.removeEventListener('blur', reset);
    };
  }, []);

  const handleDragEnter = (event: ReactDragEvent<HTMLDivElement>) => {
    if (!dragHasFiles(event)) return;
    event.preventDefault();
    dragDepthRef.current += 1;
    setDragActive(true);
  };

  const handleDragOver = (event: ReactDragEvent<HTMLDivElement>) => {
    if (!dragHasFiles(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  };

  const handleDragLeave = (event: ReactDragEvent<HTMLDivElement>) => {
    if (!dragHasFiles(event)) return;
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) setDragActive(false);
  };

  const handleDrop = (event: ReactDragEvent<HTMLDivElement>) => {
    if (!dragHasFiles(event)) return;
    event.preventDefault();
    dragDepthRef.current = 0;
    setDragActive(false);
    const files = Array.from(event.dataTransfer.files ?? []);
    if (files.length > 0) composerRef.current?.addFiles(files);
  };

  return (
    <div
      className={cx('chat-conversation', dragActive && 'is-dragover')}
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {dragActive && (
        <div className="chat-dropzone" role="status" aria-live="polite">
          <span className="chat-dropzone__icon">
            <Upload size={26} />
          </span>
          <strong>Отпустите, чтобы отправить файл</strong>
          <span>Фото, видео, аудио или документ до 20 МБ</span>
        </div>
      )}

      <header className="chat-head">
        <button
          type="button"
          className="icon-btn icon-btn--bordered chat-back"
          onClick={() => navigate('/chats')}
          aria-label="К списку чатов"
        >
          <ArrowLeft size={18} />
        </button>

        {summary.type === 'friend' && friend ? (
          <Avatar name={friend.name} img={friend.img} size={42} online={friend.status === 'Online'} />
        ) : (
          <span
            className="chat-head__event-icon"
            style={event ? ({ background: event.color, color: contrastText(event.color) } as CSSProperties) : undefined}
          >
            <CalendarDays size={20} />
          </span>
        )}

        <div className="chat-head__text">
          <h2 className="chat-head__title">{summary.title}</h2>
          {subtitle && <p className="chat-head__sub">{subtitle}</p>}
        </div>

        {summary.type === 'event' && event && (
          <button
            type="button"
            className="btn btn--secondary btn--sm chat-head__event"
            onClick={() => dispatch(openEventView(event.id))}
            title="Открыть событие"
          >
            <CalendarDays size={16} />
            <span>Событие</span>
          </button>
        )}
      </header>

      <div className="chat-body" ref={bodyRef} onScroll={handleChatScroll} aria-live="polite">
        {status === 'loading' && messages.length === 0 ? (
          <div className="chat-state">
            <Spinner />
            <span>Загружаем сообщения…</span>
          </div>
        ) : status === 'error' && messages.length === 0 ? (
          <div className="chat-state">
            <span>Не удалось загрузить сообщения</span>
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => dispatch(fetchMessages(summary.id))}
            >
              <RefreshCw size={15} />
              Повторить
            </button>
          </div>
        ) : messages.length === 0 && status !== 'loading' ? (
          <div className="chat-thread-empty">
            <span className="chat-thread-empty__icon">
              <MessageCircle size={24} />
            </span>
            <div className="chat-thread-empty__text">
              <strong>Начните разговор</strong>
              <span>
                {summary.type === 'event'
                  ? 'Обсудите детали встречи с участниками события.'
                  : `Напишите ${friend?.name ?? 'другу'} первое сообщение.`}
              </span>
            </div>
          </div>
        ) : (
          messages.map((message, index) => {
            const prev = messages[index - 1];
            const dayKey = toISODate(new Date(message.createdAt));
            const prevDayKey = prev ? toISODate(new Date(prev.createdAt)) : null;
            const showDay = dayKey !== prevDayKey;
            const isMine = message.senderId === userId;
            const showAuthor =
              summary.type === 'event' && !isMine && (!prev || prev.senderId !== message.senderId || showDay);
            return (
              <Fragment key={message.id}>
                {showDay && (
                  <div className="chat-day">
                    <span>{formatMessageDay(message.createdAt)}</span>
                  </div>
                )}
                <MessageBubble
                  message={message}
                  isMine={isMine}
                  showAuthor={showAuthor}
                  showAvatar={summary.type === 'event' && !isMine}
                />
              </Fragment>
            );
          })
        )}
        <div className="chat-bottom" />
      </div>

      {typingLabel && (
        <div className="chat-typing" aria-live="polite">
          <span className="chat-typing__dots">
            <i />
            <i />
            <i />
          </span>
          {typingLabel}
        </div>
      )}

      <ChatComposer ref={composerRef} chatId={summary.id} userId={userId} />
    </div>
  );
}

/* ============================================================
   Сообщение
   ============================================================ */
function MessageAttachment({ message }: { message: Message }) {
  const { fileUrl, fileType, fileName } = message;
  // Вложения чата отдаются только авторизованным участникам: грузим blob с Bearer-токеном
  // и показываем через локальный object URL (legacy /static/... используются как есть).
  const { src, loading, error } = useAttachmentUrl(fileUrl, fileType || undefined);

  if (!fileUrl) return null;
  if (loading) {
    return <span className="msg__attachment-state">Загрузка вложения…</span>;
  }
  if (error || !src) {
    return <span className="msg__attachment-state msg__attachment-state--error">Не удалось загрузить вложение</span>;
  }

  if (fileType === 'image') {
    return (
      <a className="msg__image-link" href={src} target="_blank" rel="noreferrer" title="Открыть изображение">
        <img
          className="msg__image"
          src={src}
          alt={fileName || 'Изображение'}
          loading="lazy"
          onLoad={() => window.dispatchEvent(new Event('povod:chat-media-loaded'))}
        />
      </a>
    );
  }
  if (fileType === 'video') {
    return (
      <video
        className="msg__video"
        src={src}
        controls
        preload="metadata"
        onLoadedMetadata={() => window.dispatchEvent(new Event('povod:chat-media-loaded'))}
      />
    );
  }
  if (fileType === 'audio') {
    return <AudioPlayer src={src} seed={fileName || fileUrl} />;
  }
  return (
    <a
      className="msg__file"
      href={src}
      target="_blank"
      rel="noreferrer"
      download={fileName || undefined}
      title="Скачать файл"
    >
      <span className="msg__file-icon">
        <FileText size={18} />
      </span>
      <span className="msg__file-name">{fileName || 'Файл'}</span>
    </a>
  );
}

function MessageBubble({
  message,
  isMine,
  showAuthor,
  showAvatar,
}: {
  message: Message;
  isMine: boolean;
  showAuthor: boolean;
  showAvatar: boolean;
}) {
  const hasText = Boolean(message.text.trim());
  const isMediaOnly = Boolean(message.fileUrl) && !hasText && (message.fileType === 'image' || message.fileType === 'video');

  return (
    <div className={cx('msg', isMine ? 'msg--mine' : 'msg--theirs')}>
      {showAvatar && <Avatar name={message.user?.name ?? '?'} img={message.user?.img} size={30} className="msg__avatar" />}
      <div className={cx('msg__stack', isMediaOnly && 'msg__stack--media')}>
        {showAuthor && <span className="msg__author">{message.user?.name}</span>}
        <div className={cx('msg__bubble', isMediaOnly && 'msg__bubble--media')}>
          <MessageAttachment message={message} />
          {hasText && <p className="msg__text">{message.text}</p>}
          <span className="msg__time">{formatTime(message.createdAt)}</span>
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   Поле ввода: текст, вложения и голосовые сообщения
   ============================================================ */
const MAX_FILE_SIZE = 20 * 1024 * 1024;
const MAX_VOICE_SECONDS = 120;

function formatRecordTime(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function pickVoiceMimeType(): string | undefined {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return undefined;
  }
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type));
}

interface ChatComposerHandle {
  addFiles: (files: File[]) => void;
}

const ChatComposer = forwardRef<ChatComposerHandle, { chatId: string; userId: number }>(
  function ChatComposer({ chatId, userId }, ref) {
  const dispatch = useAppDispatch();
  const [text, setText] = useState('');
  const [uploading, setUploading] = useState(false);
  const [sending, setSending] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const lastTypingRef = useRef(0);
  const mountedRef = useRef(true);
  const uploadingRef = useRef(false);

  // Запись голосового через MediaRecorder
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const discardRef = useRef(false);
  const startingRef = useRef(false);
  const recordStartedAtRef = useRef(0);
  const recordTimerRef = useRef<number | null>(null);

  const stopStream = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  };

  const clearRecordTimer = () => {
    if (recordTimerRef.current !== null) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
  };

  // Если пользователь ушёл из чата во время записи — выключаем микрофон и отменяем отправку
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      discardRef.current = true;
      clearRecordTimer();
      const recorder = recorderRef.current;
      if (recorder && recorder.state !== 'inactive') {
        try {
          recorder.stop();
        } catch {
          /* noop */
        }
      }
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    };
  }, []);

  const resize = () => {
    const node = textareaRef.current;
    if (!node) return;
    node.style.height = 'auto';
    node.style.height = `${Math.min(node.scrollHeight, 128)}px`;
  };

  const sendFallback = async (body: { text?: string; attachment?: { url: string; type: string; name: string } }) => {
    const { message } = await chatsApi.send(chatId, body);
    dispatch(messageReceived({ message, currentUserId: userId }));
  };

  const sendText = async () => {
    const value = text.trim();
    if (!value || sending || uploading || recording) return;

    setText('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.focus();
    }
    // После отправки сразу разрешаем следующее событие «печатает…»
    lastTypingRef.current = 0;

    // Основной путь — WebSocket; сообщение вернётся broadcast'ом с сервера.
    const requestId = createRequestId();
    if (realtime.sendMessage({ chatId, text: value, requestId })) {
      // Если сервер отклонит отправку (ошибка доступа/валидации), вернём текст в поле,
      // если пользователь ещё ничего не успел напечатать.
      trackPendingSend(requestId, () => {
        if (!mountedRef.current) return;
        setText((prev) => (prev ? prev : value));
        textareaRef.current?.focus();
      });
      return;
    }

    // Фолбэк, если сокет временно недоступен.
    setSending(true);
    try {
      await sendFallback({ text: value });
    } catch (error) {
      setText((prev) => (prev ? prev : value));
      dispatch(pushToast('error', getErrorMessage(error, 'Не удалось отправить сообщение')));
    } finally {
      setSending(false);
    }
  };

  /** Загружает файл на сервер и отправляет сообщение с вложением (WS, при недоступности — REST). */
  const uploadAndSend = async (file: File, textValue: string) => {
    if (uploadingRef.current || recording) return;
    uploadingRef.current = true;
    setUploading(true);
    try {
      const { attachment } = await chatsApi.upload(chatId, file);
      const payloadAttachment = { url: attachment.url, type: attachment.type, name: attachment.name };

      if (textValue) {
        // Очищаем поле, только если пользователь не начал печатать что-то новое за время загрузки
        setText((prev) => (prev === textValue ? '' : prev));
        if (textareaRef.current) textareaRef.current.style.height = 'auto';
      }

      const body = { text: textValue || undefined, attachment: payloadAttachment };
      if (!realtime.sendMessage({ chatId, ...body })) {
        await sendFallback(body);
      }
    } catch (error) {
      if (textValue) setText((prev) => (prev ? prev : textValue));
      if (mountedRef.current) {
        dispatch(
          pushToast(
            'error',
            getErrorMessage(error, textValue ? 'Не удалось загрузить файл' : 'Не удалось отправить голосовое сообщение'),
          ),
        );
      }
    } finally {
      uploadingRef.current = false;
      if (mountedRef.current) setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleFile = async (file: File) => {
    if (uploadingRef.current || uploading || recording) return;
    if (file.size > MAX_FILE_SIZE) {
      if (fileInputRef.current) fileInputRef.current.value = '';
      dispatch(pushToast('error', 'Файл больше 20 МБ — выберите файл поменьше'));
      return;
    }
    await uploadAndSend(file, text.trim());
  };

  /**
   * Принимает файлы, перетащенные в чат (drag&drop). Несколько файлов отправляются
   * последовательно; подпись из поля ввода прикрепляется к первому файлу.
   */
  const addDroppedFiles = async (files: File[]) => {
    if (!files.length || recording) return;
    let caption = text.trim();
    for (const file of files) {
      if (!mountedRef.current) break;
      if (file.size > MAX_FILE_SIZE) {
        dispatch(pushToast('error', `«${file.name}» больше 20 МБ — файл пропущен`));
        continue;
      }
      if (uploadingRef.current) {
        dispatch(pushToast('info', 'Дождитесь окончания текущей загрузки'));
        break;
      }
      await uploadAndSend(file, caption);
      caption = '';
    }
  };

  useImperativeHandle(ref, () => ({
    addFiles: (files: File[]) => {
      void addDroppedFiles(files);
    },
  }));

  const startRecording = async () => {
    if (recording || uploading || sending || startingRef.current) return;

    if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      dispatch(pushToast('error', 'Этот браузер не поддерживает запись голоса'));
      return;
    }

    startingRef.current = true;
    let acquiredStream: MediaStream | null = null;

    try {
      acquiredStream = await navigator.mediaDevices.getUserMedia({ audio: true });

      // Пока ждали разрешение на микрофон, пользователь мог уйти из чата или запустить запись повторно
      if (!mountedRef.current || recorderRef.current || streamRef.current) {
        acquiredStream.getTracks().forEach((track) => track.stop());
        return;
      }

      const mimeType = pickVoiceMimeType();
      let recorder: MediaRecorder;
      try {
        recorder = mimeType ? new MediaRecorder(acquiredStream, { mimeType }) : new MediaRecorder(acquiredStream);
      } catch (error) {
        acquiredStream.getTracks().forEach((track) => track.stop());
        throw error;
      }

      streamRef.current = acquiredStream;
      recorderRef.current = recorder;
      chunksRef.current = [];
      discardRef.current = false;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) chunksRef.current.push(event.data);
      };

      recorder.onstop = () => {
        clearRecordTimer();
        stopStream();
        recorderRef.current = null;

        const recordedMs = Date.now() - recordStartedAtRef.current;
        const chunks = chunksRef.current;
        chunksRef.current = [];

        if (!mountedRef.current) return;
        setRecording(false);
        setRecordSeconds(0);

        if (discardRef.current) return;
        if (recordedMs < 350 || chunks.length === 0) {
          dispatch(pushToast('info', 'Слишком короткая запись — попробуйте ещё раз'));
          return;
        }

        const type = (recorder.mimeType || mimeType || 'audio/webm').split(';')[0];
        const blob = new Blob(chunks, { type });
        if (!blob.size) {
          dispatch(pushToast('error', 'Не удалось записать голосовое — попробуйте ещё раз'));
          return;
        }

        const extension = type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm';
        const file = new File([blob], `voice-${Date.now()}.${extension}`, { type });
        void uploadAndSend(file, '');
      };

      recordStartedAtRef.current = Date.now();
      setRecordSeconds(0);
      setRecording(true);
      recorder.start();

      recordTimerRef.current = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - recordStartedAtRef.current) / 1000);
        setRecordSeconds(elapsed);
        // Ограничение длины голосового — 2 минуты
        if (elapsed >= MAX_VOICE_SECONDS && recorder.state !== 'inactive') {
          try {
            recorder.stop();
          } catch {
            /* noop */
          }
        }
      }, 250);
    } catch {
      if (acquiredStream) acquiredStream.getTracks().forEach((track) => track.stop());
      stopStream();
      if (mountedRef.current) {
        dispatch(
          pushToast('error', 'Не удалось получить доступ к микрофону. Разрешите доступ в настройках браузера'),
        );
      }
    } finally {
      startingRef.current = false;
    }
  };

  const stopRecording = () => {
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        /* noop */
      }
    }
  };

  const cancelRecording = () => {
    discardRef.current = true;
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        /* noop */
      }
    } else {
      clearRecordTimer();
      setRecording(false);
      setRecordSeconds(0);
      stopStream();
    }
  };

  const handleChange = (event: ChangeEvent<HTMLTextAreaElement>) => {
    setText(event.target.value);
    resize();
    const now = Date.now();
    if (event.target.value.trim() && now - lastTypingRef.current > 1500) {
      lastTypingRef.current = now;
      realtime.sendTyping(chatId);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      sendText();
    }
  };

  return (
    <div className="composer">
      <input
        ref={fileInputRef}
        type="file"
        className="sr-only"
        accept="image/jpeg,image/png,image/webp,image/gif,video/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.txt,.zip"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) handleFile(file);
        }}
        aria-label="Прикрепить файл"
        tabIndex={-1}
        disabled={recording}
      />

      {recording ? (
        <>
          <button
            type="button"
            className="composer__cancel"
            onClick={cancelRecording}
            aria-label="Отменить запись"
            title="Отменить запись"
          >
            <Trash2 size={19} />
          </button>

          <div className="composer__recording" role="status" aria-live="polite">
            <span className="composer__rec-dot" />
            <span className="composer__rec-text">Запись голосового…</span>
            <span className="composer__rec-time">{formatRecordTime(recordSeconds)}</span>
            <span className="composer__rec-wave" aria-hidden="true">
              <i />
              <i />
              <i />
              <i />
              <i />
            </span>
          </div>

          <button
            type="button"
            className="composer__send composer__send--voice"
            onClick={stopRecording}
            aria-label="Отправить голосовое сообщение"
            title="Отправить голосовое"
          >
            <Send size={19} />
          </button>
        </>
      ) : (
        <>
          <button
            type="button"
            className="icon-btn composer__attach"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            aria-label="Прикрепить фото или файл"
            title="Прикрепить фото или файл (до 20 МБ)"
          >
            {uploading ? <Spinner className="spinner--sm" /> : <Paperclip size={20} />}
          </button>

          <textarea
            ref={textareaRef}
            className="composer__input"
            rows={1}
            placeholder={uploading ? 'Отправляем вложение…' : 'Написать сообщение…'}
            value={text}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            maxLength={4000}
            aria-label="Текст сообщения"
          />

          <button
            type="button"
            className="icon-btn composer__attach"
            onClick={startRecording}
            disabled={uploading || sending}
            aria-label="Записать голосовое сообщение"
            title="Записать голосовое сообщение"
          >
            <Mic size={20} />
          </button>

          <button
            type="button"
            className="composer__send"
            onClick={sendText}
            disabled={!text.trim() || sending || uploading}
            aria-label="Отправить сообщение"
            title="Отправить (Enter)"
          >
            <Send size={19} />
          </button>
        </>
      )}
    </div>
  );
  },
);
