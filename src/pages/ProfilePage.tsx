import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Camera, LogOut, Mail, Monitor, Moon, Save, Sun, Users } from 'lucide-react';
import Avatar from '../components/Avatar';
import ConfirmDialog from '../components/ConfirmDialog';
import PageHeader from '../components/PageHeader';
import Spinner from '../components/Spinner';
import { usersApi } from '../api';
import { getErrorMessage } from '../api/http';
import { clearAuth, setUser } from '../store/authSlice';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { setThemePreference, pushToast, type ThemePreference } from '../store/uiSlice';
import { EVENT_FORMS, FRIEND_FORMS, cx, plural } from '../lib/format';

const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const AVATAR_MAX_SIZE = 5 * 1024 * 1024;

const THEME_OPTIONS: Array<{ value: ThemePreference; label: string; icon: typeof Sun }> = [
  { value: 'system', label: 'Как в системе', icon: Monitor },
  { value: 'light', label: 'Светлая', icon: Sun },
  { value: 'dark', label: 'Тёмная', icon: Moon },
];

interface FormErrors {
  name?: string;
  statusText?: string;
}

export default function ProfilePage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const user = useAppSelector((state) => state.auth.user);
  const friendships = useAppSelector((state) => state.friends.items);
  const events = useAppSelector((state) => state.events.items);
  const chats = useAppSelector((state) => state.chats.summaries);
  const themePreference = useAppSelector((state) => state.ui.themePreference);

  const [name, setName] = useState(user?.name ?? '');
  const [statusText, setStatusText] = useState(user?.statusText ?? '');
  const [errors, setErrors] = useState<FormErrors>({});
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const friendsCount = useMemo(
    () => friendships.filter((item) => item.direction === 'friends').length,
    [friendships],
  );

  if (!user) return null;

  const isDirty = name.trim() !== user.name || statusText.trim() !== user.statusText;

  const handleAvatarChange = async (event: ChangeEvent<HTMLInputElement>) => {
    if (saving || uploadingAvatar) return;
    const file = event.target.files?.[0];
    if (!file) return;

    if (!AVATAR_TYPES.includes(file.type)) {
      dispatch(pushToast('error', 'Подойдёт JPG, PNG, WebP или GIF'));
      event.target.value = '';
      return;
    }
    if (file.size > AVATAR_MAX_SIZE) {
      dispatch(pushToast('error', 'Фото профиля — не больше 5 МБ'));
      event.target.value = '';
      return;
    }

    setUploadingAvatar(true);
    try {
      const { user: updated } = await usersApi.uploadAvatar(file);
      dispatch(setUser(updated));
      dispatch(pushToast('success', 'Фото профиля обновлено'));
    } catch (error) {
      dispatch(pushToast('error', getErrorMessage(error, 'Не удалось загрузить фото')));
    } finally {
      setUploadingAvatar(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving || uploadingAvatar) return;
    const nextErrors: FormErrors = {};
    const trimmedName = name.trim();
    const trimmedStatus = statusText.trim();

    if (trimmedName.length < 2) nextErrors.name = 'Имя — минимум 2 символа';
    else if (trimmedName.length > 60) nextErrors.name = 'Имя — не больше 60 символов';
    if (trimmedStatus.length > 80) nextErrors.statusText = 'Статус — не больше 80 символов';

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    setSaving(true);
    try {
      const { user: updated } = await usersApi.updateMe({ name: trimmedName, statusText: trimmedStatus });
      dispatch(setUser(updated));
      setName(updated.name);
      setStatusText(updated.statusText);
      dispatch(pushToast('success', 'Профиль обновлён'));
    } catch (error) {
      dispatch(pushToast('error', getErrorMessage(error, 'Не удалось сохранить профиль')));
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    setName(user.name);
    setStatusText(user.statusText);
    setErrors({});
  };

  const handleLogout = () => {
    setLogoutOpen(false);
    dispatch(clearAuth());
    navigate('/auth', { replace: true });
  };

  return (
    <>
      <PageHeader title="Профиль" subtitle="Как вас видят друзья и участники событий" />

      <div className="profile-layout">
        <section className="panel profile-card" aria-label="Карточка профиля">
          <div className="profile-card__cover" aria-hidden="true" />

          <div className="profile-card__avatar-wrap">
            <button
              type="button"
              className="profile-avatar"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadingAvatar || saving}
              aria-label="Сменить фото профиля"
              title="Сменить фото профиля"
            >
              <Avatar name={user.name} img={user.img} size={104} />
              <span className="profile-avatar__overlay">
                {uploadingAvatar ? <Spinner className="spinner--sm spinner--light" /> : <Camera size={22} />}
              </span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              className="sr-only"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={handleAvatarChange}
              aria-label="Загрузить фото профиля"
              tabIndex={-1}
            />
          </div>

          <h2 className="profile-card__name">{user.name}</h2>
          <p className="profile-card__login">@{user.login}</p>
          <p className={statusText.trim() ? 'profile-card__status' : 'profile-card__status profile-card__status--empty'}>
            {user.statusText || 'Пока без статуса — добавьте пару слов о себе'}
          </p>

          <div className="profile-card__meta">
            <span>
              <Mail size={15} />
              {user.email}
            </span>
            <span>
              <i className={user.status === 'Online' ? 'online-dot' : 'offline-dot'} />
              {user.status === 'Online' ? 'в сети' : 'не в сети'}
            </span>
          </div>

          <div className="profile-stats">
            <div className="profile-stat">
              <strong>{friendsCount}</strong>
              <span>{plural(friendsCount, FRIEND_FORMS)}</span>
            </div>
            <div className="profile-stat">
              <strong>{events.length}</strong>
              <span>{plural(events.length, EVENT_FORMS)}</span>
            </div>
            <div className="profile-stat">
              <strong>{chats.length}</strong>
              <span>{plural(chats.length, ['чат', 'чата', 'чатов'])}</span>
            </div>
          </div>

          <p className="profile-card__hint">
            <Users size={14} />
            Нажмите на фото, чтобы загрузить новый аватар
          </p>
        </section>

        <div className="profile-col">
          <section className="panel profile-form-card" aria-label="Настройки профиля">
            <div className="panel__head">
              <h2 className="panel__title">Настройки профиля</h2>
            </div>

            <form className="profile-form" onSubmit={handleSubmit} noValidate>
              <div className="field">
                <label className="field__label" htmlFor="profile-name">
                  Имя
                </label>
                <input
                  id="profile-name"
                  className={errors.name ? 'input input--error' : 'input'}
                  type="text"
                  maxLength={60}
                  placeholder="Как к вам обращаться"
                  value={name}
                  onChange={(event) => {
                    setName(event.target.value);
                    if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
                  }}
                  aria-invalid={Boolean(errors.name)}
                />
                {errors.name ? <span className="field__error">{errors.name}</span> : null}
              </div>

              <div className="field">
                <div className="field__label-row">
                  <label className="field__label" htmlFor="profile-status">
                    Статус
                  </label>
                  <span className="field__counter">{statusText.length}/80</span>
                </div>
                <input
                  id="profile-status"
                  className={errors.statusText ? 'input input--error' : 'input'}
                  type="text"
                  maxLength={80}
                  placeholder="Например: всегда за приключения"
                  value={statusText}
                  onChange={(event) => {
                    setStatusText(event.target.value);
                    if (errors.statusText) setErrors((prev) => ({ ...prev, statusText: undefined }));
                  }}
                  aria-invalid={Boolean(errors.statusText)}
                />
                {errors.statusText ? (
                  <span className="field__error">{errors.statusText}</span>
                ) : (
                  <span className="field__hint">Короткая фраза — её увидят друзья и участники событий.</span>
                )}
              </div>

              <div className="profile-form__row">
                <div className="field">
                  <label className="field__label" htmlFor="profile-login">
                    Логин
                  </label>
                  <input id="profile-login" className="input" type="text" value={user.login} disabled readOnly />
                </div>
                <div className="field">
                  <label className="field__label" htmlFor="profile-email">
                    Email
                  </label>
                  <input id="profile-email" className="input" type="email" value={user.email} disabled readOnly />
                </div>
              </div>
              <p className="field__hint">Логин и почта — ваша визитка в системе, пока их нельзя изменить.</p>

              <div className="profile-form__actions">
                <button type="submit" className="btn btn--primary" disabled={saving || uploadingAvatar || !isDirty}>
                  {saving ? <Spinner className="spinner--sm" /> : <Save size={17} />}
                  Сохранить изменения
                </button>
                <button
                  type="button"
                  className="btn btn--secondary"
                  onClick={handleReset}
                  disabled={saving || uploadingAvatar || !isDirty}
                >
                  Сбросить
                </button>
              </div>
            </form>
          </section>

          <section className="panel profile-appearance" aria-label="Оформление">
            <div className="profile-appearance__text-wrap">
              <h2 className="panel__title">Оформление</h2>
              <p className="profile-appearance__text">
                «Как в системе» следует настройке устройства и меняется вместе с ней.
              </p>
            </div>
            <div className="theme-switch" role="group" aria-label="Тема интерфейса">
              {THEME_OPTIONS.map(({ value, label, icon: Icon }) => (
                <button
                  key={value}
                  type="button"
                  className={cx('theme-switch__btn', themePreference === value && 'is-active')}
                  onClick={() => dispatch(setThemePreference(value))}
                  aria-pressed={themePreference === value}
                >
                  <Icon size={16} />
                  {label}
                </button>
              ))}
            </div>
          </section>

          <section className="panel profile-danger" aria-label="Аккаунт">
            <div>
              <h2 className="panel__title">Аккаунт</h2>
              <p className="profile-danger__text">Выйти из аккаунта на этом устройстве. События и переписка никуда не денутся.</p>
            </div>
            <button type="button" className="btn btn--secondary" onClick={() => setLogoutOpen(true)}>
              <LogOut size={17} />
              Выйти
            </button>
          </section>
        </div>
      </div>

      <ConfirmDialog
        open={logoutOpen}
        title="Выйти из аккаунта?"
        description="Чтобы вернуться, понадобится снова ввести логин и пароль."
        confirmLabel="Выйти"
        danger
        onCancel={() => setLogoutOpen(false)}
        onConfirm={handleLogout}
      />
    </>
  );
}
