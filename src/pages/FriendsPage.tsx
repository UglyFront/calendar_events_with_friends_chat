import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Inbox, MessageCircle, Search, UserMinus, UserPlus, Users, X } from 'lucide-react';
import Avatar from '../components/Avatar';
import ConfirmDialog from '../components/ConfirmDialog';
import DataErrorBanner from '../components/DataErrorBanner';
import EmptyState from '../components/EmptyState';
import PageHeader from '../components/PageHeader';
import Spinner from '../components/Spinner';
import { usersApi } from '../api';
import { getErrorMessage } from '../api/http';
import type { Friendship, SearchUser, UserRelation } from '../api/types';
import { fetchChats } from '../store/chatsSlice';
import { acceptRequest, fetchFriends, removeFriend, sendFriendRequest } from '../store/friendsSlice';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { pushToast } from '../store/uiSlice';
import { FRIEND_FORMS, REQUEST_FORMS, cx, plural } from '../lib/format';

export default function FriendsPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const friendships = useAppSelector((state) => state.friends.items);
  const friendshipsStatus = useAppSelector((state) => state.friends.status);
  const friendshipsError = useAppSelector((state) => state.friends.error);

  const [friendFilter, setFriendFilter] = useState('');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchUser[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<Friendship | null>(null);
  const [removing, setRemoving] = useState(false);

  useEffect(() => {
    dispatch(fetchFriends());
  }, [dispatch]);

  // Поиск новых друзей с дебаунсом
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults(null);
      setSearching(false);
      setSearchError(null);
      return undefined;
    }

    let cancelled = false;
    setSearching(true);
    const timer = window.setTimeout(async () => {
      try {
        const { users } = await usersApi.search(trimmed);
        if (!cancelled) {
          setResults(users);
          setSearchError(null);
        }
      } catch (error) {
        if (!cancelled) {
          setResults([]);
          setSearchError(getErrorMessage(error, 'Не удалось выполнить поиск'));
        }
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 320);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query]);

  const friends = useMemo(
    () =>
      friendships
        .filter((item) => item.direction === 'friends')
        .sort((a, b) => {
          if (a.friend.status !== b.friend.status) return a.friend.status === 'Online' ? -1 : 1;
          return a.friend.name.localeCompare(b.friend.name, 'ru');
        }),
    [friendships],
  );
  const incoming = useMemo(() => friendships.filter((item) => item.direction === 'incoming'), [friendships]);
  const outgoing = useMemo(() => friendships.filter((item) => item.direction === 'outgoing'), [friendships]);

  const filteredFriends = useMemo(() => {
    const q = friendFilter.trim().toLowerCase();
    if (!q) return friends;
    return friends.filter(
      (item) =>
        item.friend.name.toLowerCase().includes(q) ||
        item.friend.login.toLowerCase().includes(q) ||
        item.friend.statusText.toLowerCase().includes(q),
    );
  }, [friends, friendFilter]);

  const reloadSearch = async () => {
    const trimmed = query.trim();
    if (!trimmed) return;
    try {
      const { users } = await usersApi.search(trimmed);
      setResults(users);
    } catch {
      /* тихо игнорируем — основное действие уже выполнено */
    }
  };

  const runAction = async (key: string, action: () => Promise<unknown>, successMessage: string) => {
    if (busyKey) return;
    setBusyKey(key);
    try {
      await action();
      dispatch(pushToast('success', successMessage));
      await reloadSearch();
    } catch (error) {
      dispatch(pushToast('error', getErrorMessage(error)));
    } finally {
      setBusyKey(null);
    }
  };

  const acceptFriend = (item: Friendship) =>
    runAction(
      `accept-${item.id}`,
      async () => {
        await dispatch(acceptRequest(item.id)).unwrap();
        dispatch(fetchChats());
      },
      `${item.friend.name} теперь у вас в друзьях`,
    );

  const declineRequest = (item: Friendship) =>
    runAction(`decline-${item.id}`, () => dispatch(removeFriend(item.id)).unwrap(), 'Заявка отклонена');

  const cancelRequest = (item: Friendship) =>
    runAction(`cancel-${item.id}`, () => dispatch(removeFriend(item.id)).unwrap(), 'Заявка отменена');

  const addFriend = async (user: SearchUser) => {
    if (busyKey) return;
    setBusyKey(`add-${user.id}`);
    try {
      const friendship = await dispatch(sendFriendRequest(user.id)).unwrap();
      if (friendship.status === 'accepted') {
        // Сервер авто-принимает встречную заявку — сообщаем об этом честно
        dispatch(pushToast('success', `${user.name} теперь у вас в друзьях`));
        dispatch(fetchChats());
      } else {
        dispatch(pushToast('success', 'Заявка отправлена'));
      }
      await reloadSearch();
    } catch (error) {
      dispatch(pushToast('error', getErrorMessage(error)));
    } finally {
      setBusyKey(null);
    }
  };

  const handleConfirmRemove = async () => {
    if (!confirmRemove || removing) return;
    setRemoving(true);
    try {
      await dispatch(removeFriend(confirmRemove.id)).unwrap();
      dispatch(pushToast('success', `${confirmRemove.friend.name} удалён(а) из друзей`));
      setConfirmRemove(null);
      await reloadSearch();
    } catch (error) {
      dispatch(pushToast('error', getErrorMessage(error)));
    } finally {
      setRemoving(false);
    }
  };

  /** Актуальное отношение берём из стора друзей, а не из снимка результатов поиска. */
  const relationOf = (user: SearchUser): UserRelation => {
    const existing = friendships.find((item) => item.friend.id === user.id);
    if (!existing) return user.relation;
    return existing.direction === 'friends' ? 'friend' : existing.direction;
  };

  const renderSearchAction = (user: SearchUser) => {
    const relation = relationOf(user);
    if (relation === 'friend') {
      return (
        <span className="chip chip--my-going">
          <Check size={13} />
          В друзьях
        </span>
      );
    }
    if (relation === 'outgoing') {
      return <span className="chip chip--my-invited">Заявка отправлена</span>;
    }
    if (relation === 'incoming') {
      const request = incoming.find((item) => item.friend.id === user.id);
      return (
        <button
          type="button"
          className="btn btn--primary btn--sm"
          disabled={!request || busyKey !== null}
          onClick={() => request && acceptFriend(request)}
        >
          {request && busyKey === `accept-${request.id}` ? <Spinner className="spinner--sm" /> : <Check size={15} />}
          Принять
        </button>
      );
    }
    return (
      <button
        type="button"
        className="btn btn--primary btn--sm"
        disabled={busyKey !== null}
        onClick={() => addFriend(user)}
      >
        {busyKey === `add-${user.id}` ? <Spinner className="spinner--sm" /> : <UserPlus size={15} />}
        Добавить
      </button>
    );
  };

  return (
    <>
      <PageHeader
        title="Друзья"
        subtitle="Находите людей, отправляйте заявки и общайтесь"
        actions={
          <div className="friends-counts">
            <span className="chip chip--neutral">
              <Users size={13} />
              {friends.length} {plural(friends.length, FRIEND_FORMS)}
            </span>
            {incoming.length > 0 && (
              <span className="chip chip--my-invited">
                <Inbox size={13} />
                {incoming.length} {plural(incoming.length, REQUEST_FORMS)}
              </span>
            )}
          </div>
        }
      />

      <div className="friends-layout">
        <div className="friends-main">
          <section className="panel friends-panel" aria-label="Мои друзья">
            <div className="friends-panel__head">
              <div className="friends-panel__title">
                <h2 className="panel__title">Мои друзья</h2>
                <span className="count-pill">{friends.length}</span>
              </div>
              {friends.length > 0 && (
                <label className="friends-filter">
                  <Search size={16} />
                  <input
                    type="text"
                    inputMode="search"
                    placeholder="Поиск по друзьям"
                    value={friendFilter}
                    onChange={(event) => setFriendFilter(event.target.value)}
                    aria-label="Поиск по друзьям"
                  />
                  {friendFilter && (
                    <button
                      type="button"
                      className="friends-filter__clear"
                      onClick={() => setFriendFilter('')}
                      aria-label="Очистить поиск по друзьям"
                    >
                      <X size={13} />
                    </button>
                  )}
                </label>
              )}
            </div>

            {friendshipsError && friendships.length === 0 ? (
              <DataErrorBanner message={friendshipsError} onRetry={() => dispatch(fetchFriends())} />
            ) : friendshipsStatus === 'loading' && friends.length === 0 ? (
              <div className="friends-loading">
                <Spinner />
                Загружаем друзей…
              </div>
            ) : friends.length === 0 ? (
              <EmptyState
                icon={Users}
                tone="accent"
                title="У вас пока нет друзей"
                description="Найдите друзей в блоке «Найти друзей» — по имени или логину — и отправьте заявку."
              />
            ) : filteredFriends.length === 0 ? (
              <EmptyState icon={Search} title="Никого не нашли" description="Попробуйте изменить запрос." />
            ) : (
              <ul className="friend-list">
                {filteredFriends.map((item) => (
                  <li key={item.id} className="friend-row">
                    <Avatar
                      name={item.friend.name}
                      img={item.friend.img}
                      size={48}
                      online={item.friend.status === 'Online'}
                    />
                    <div className="friend-row__text">
                      <strong>{item.friend.name}</strong>
                      <span>
                        @{item.friend.login}
                        {item.friend.statusText ? ` · ${item.friend.statusText}` : ''}
                      </span>
                    </div>
                    <span className={cx('friend-row__presence', item.friend.status === 'Online' && 'is-online')}>
                      {item.friend.status === 'Online' ? 'в сети' : 'не в сети'}
                    </span>
                    <div className="friend-row__actions">
                      <button
                        type="button"
                        className="icon-btn icon-btn--bordered"
                        onClick={() => navigate(`/chats/friend-${item.id}`)}
                        aria-label={`Написать ${item.friend.name}`}
                        title="Открыть чат"
                      >
                        <MessageCircle size={18} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn icon-btn--bordered icon-btn--danger"
                        onClick={() => setConfirmRemove(item)}
                        aria-label={`Удалить ${item.friend.name} из друзей`}
                        title="Удалить из друзей"
                      >
                        <UserMinus size={18} />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="panel friends-panel" aria-label="Заявки в друзья">
            <div className="friends-panel__head">
              <div className="friends-panel__title">
                <h2 className="panel__title">Заявки</h2>
                {incoming.length > 0 && <span className="count-pill count-pill--accent">{incoming.length}</span>}
              </div>
            </div>

            {incoming.length === 0 && outgoing.length === 0 ? (
              <EmptyState
                icon={Inbox}
                title="Заявок пока нет"
                description="Когда кто-то захочет добавить вас в друзья, заявка появится здесь."
              />
            ) : (
              <>
                {incoming.length > 0 && (
                  <div className="requests-group">
                    <h3 className="requests-group__title">Хотят добавить вас</h3>
                    <ul className="request-list">
                      {incoming.map((item) => (
                        <li key={item.id} className="request-row">
                          <Avatar
                            name={item.friend.name}
                            img={item.friend.img}
                            size={44}
                            online={item.friend.status === 'Online'}
                          />
                          <div className="request-row__text">
                            <strong>{item.friend.name}</strong>
                            <span>@{item.friend.login}</span>
                          </div>
                          <div className="request-row__actions">
                            <button
                              type="button"
                              className="btn btn--primary btn--sm"
                              disabled={busyKey !== null}
                              onClick={() => acceptFriend(item)}
                            >
                              {busyKey === `accept-${item.id}` ? (
                                <Spinner className="spinner--sm" />
                              ) : (
                                <Check size={15} />
                              )}
                              Принять
                            </button>
                            <button
                              type="button"
                              className="btn btn--ghost btn--sm"
                              disabled={busyKey !== null}
                              onClick={() => declineRequest(item)}
                            >
                              <X size={15} />
                              Отклонить
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {outgoing.length > 0 && (
                  <div className="requests-group">
                    <h3 className="requests-group__title">Вы отправили</h3>
                    <ul className="request-list">
                      {outgoing.map((item) => (
                        <li key={item.id} className="request-row">
                          <Avatar name={item.friend.name} img={item.friend.img} size={44} />
                          <div className="request-row__text">
                            <strong>{item.friend.name}</strong>
                            <span>@{item.friend.login} · ждём ответа</span>
                          </div>
                          <div className="request-row__actions">
                            <button
                              type="button"
                              className="btn btn--ghost btn--sm"
                              disabled={busyKey !== null}
                              onClick={() => cancelRequest(item)}
                            >
                              <X size={15} />
                              Отменить
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            )}
          </section>
        </div>

        <aside className="friends-aside">
          <section className="panel find-panel" aria-label="Найти друзей">
            <div className="panel__head">
              <h2 className="panel__title">Найти друзей</h2>
            </div>
            <div className={cx('input-wrap', 'find-panel__search', query && 'input-wrap--action')}>
              <span className="input-wrap__icon">
                {searching ? <Spinner className="spinner--sm" /> : <Search size={18} />}
              </span>
              <input
                className="input"
                type="text"
                inputMode="search"
                placeholder="Имя или логин"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                aria-label="Поиск пользователей"
                autoComplete="off"
              />
              {query && (
                <button
                  type="button"
                  className="input-wrap__action"
                  onClick={() => setQuery('')}
                  aria-label="Очистить поиск пользователей"
                >
                  <X size={16} />
                </button>
              )}
            </div>

            {searchError ? (
              <div className="form-error" role="alert">
                {searchError}
              </div>
            ) : results === null ? (
              <div className="find-hint">
                <span className="find-hint__icon">
                  <UserPlus size={20} />
                </span>
                <p>
                  Введите имя или логин — например, <strong>anya</strong> — и отправьте заявку в друзья.
                </p>
              </div>
            ) : results.length === 0 ? (
              !searching && (
                <EmptyState
                  icon={Search}
                  title="Никого не нашли"
                  description="Проверьте написание или попробуйте поискать по логину."
                />
              )
            ) : (
              <ul className="find-list">
                {results.map((user) => (
                  <li key={user.id} className="find-row">
                    <Avatar name={user.name} img={user.img} size={40} online={user.status === 'Online'} />
                    <div className="find-row__text">
                      <strong>{user.name}</strong>
                      <span>@{user.login}</span>
                    </div>
                    <div className="find-row__action">{renderSearchAction(user)}</div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="panel how-panel">
            <h3 className="how-panel__title">Как это работает</h3>
            <ol className="how-list">
              <li>
                <span>1</span>
                <p>Найдите друга по имени или логину и отправьте заявку.</p>
              </li>
              <li>
                <span>2</span>
                <p>После подтверждения откроется личный чат.</p>
              </li>
              <li>
                <span>3</span>
                <p>Приглашайте друзей на события — они увидят их в своём календаре.</p>
              </li>
            </ol>
          </section>
        </aside>
      </div>

      <ConfirmDialog
        open={Boolean(confirmRemove)}
        title="Удалить из друзей?"
        description={
          confirmRemove
            ? `${confirmRemove.friend.name} исчезнет из списка друзей, а личный чат станет недоступен. Вернуть можно новой заявкой.`
            : ''
        }
        confirmLabel="Удалить"
        loading={removing}
        onCancel={() => {
          if (!removing) setConfirmRemove(null);
        }}
        onConfirm={handleConfirmRemove}
      />
    </>
  );
}
