import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  AtSign,
  CalendarDays,
  Eye,
  EyeOff,
  Lock,
  MessagesSquare,
  Moon,
  Sparkles,
  Sun,
  UserPlus,
  UserRound,
} from 'lucide-react';
import { Logo } from '../components/Logo';
import Spinner from '../components/Spinner';
import { getErrorMessage } from '../api/http';
import { login, register } from '../store/authSlice';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { toggleTheme } from '../store/uiSlice';
import { cx, isEmail } from '../lib/format';

type Mode = 'login' | 'register';

interface FieldErrors {
  name?: string;
  login?: string;
  email?: string;
  password?: string;
}

const FEATURES = [
  {
    icon: CalendarDays,
    tone: 'orange',
    title: 'Общий календарь',
    text: 'Все встречи, посиделки и праздники — на одном экране.',
  },
  {
    icon: UserPlus,
    tone: 'indigo',
    title: 'Приглашения и ответы',
    text: 'Сразу видно, кто идёт, а кто не сможет прийти.',
  },
  {
    icon: MessagesSquare,
    tone: 'green',
    title: 'Чаты для друзей и событий',
    text: 'Детали встреч и тёплое общение не теряются в переписках.',
  },
];

const INITIAL_ERRORS: FieldErrors = {};

export default function AuthPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const theme = useAppSelector((state) => state.ui.theme);

  const [mode, setMode] = useState<Mode>('login');
  const [name, setName] = useState('');
  const [loginValue, setLoginValue] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>(INITIAL_ERRORS);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const switchMode = (next: Mode) => {
    if (next === mode || submitting) return;
    setMode(next);
    setErrors(INITIAL_ERRORS);
    setFormError(null);
  };

  const validate = (): boolean => {
    const next: FieldErrors = {};

    if (mode === 'register') {
      const trimmedName = name.trim();
      if (trimmedName.length < 2) next.name = 'Как к вам обращаться? Минимум 2 символа';
      else if (trimmedName.length > 60) next.name = 'Слишком длинное имя';

      if (!/^[a-zA-Z0-9_]{3,30}$/.test(loginValue.trim())) {
        next.login = '3–30 символов: латиница, цифры или нижнее подчёркивание';
      }
      if (!isEmail(email.trim())) next.email = 'Проверьте адрес почты';
    } else if (!loginValue.trim()) {
      next.login = 'Введите логин';
    }

    if (password.length < 6) next.password = 'Минимум 6 символов';
    else if (password.length > 72) next.password = 'Слишком длинный пароль';

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    if (!validate()) return;

    setSubmitting(true);
    try {
      if (mode === 'login') {
        await dispatch(login({ login: loginValue.trim(), password })).unwrap();
      } else {
        await dispatch(
          register({
            name: name.trim(),
            login: loginValue.trim(),
            email: email.trim(),
            password,
          }),
        ).unwrap();
      }
      navigate('/', { replace: true });
    } catch (error) {
      setFormError(getErrorMessage(error, 'Не удалось выполнить вход. Попробуйте ещё раз'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth">
      <section className="auth__hero">
        <div className="auth__hero-top">
          <Logo variant="dark" to="/auth" />
          <div className="auth__hero-actions">
            <span className="auth__badge">
              <Sparkles size={14} />
              общий календарь встреч
            </span>
            <button
              type="button"
              className="icon-btn icon-btn--bordered"
              onClick={() => dispatch(toggleTheme())}
              aria-label={theme === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему'}
              title={theme === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему'}
            >
              {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </button>
          </div>
        </div>

        <div className="auth__hero-main">
          <h1 className="auth__headline">
            Планируйте <span className="auth__headline-mark">встречи</span>, а не переписки.
          </h1>
          <p className="auth__lead">
            «Повод» собирает ваши встречи с друзьями в одном календаре: приглашайте, обсуждайте детали в
            чате и просто приходите вовремя.
          </p>

          <ul className="auth__features">
            {FEATURES.map(({ icon: Icon, tone, title, text }) => (
              <li key={title}>
                <span className={cx('auth__feature-icon', `auth__feature-icon--${tone}`)}>
                  <Icon size={20} />
                </span>
                <div>
                  <strong>{title}</strong>
                  <span>{text}</span>
                </div>
              </li>
            ))}
          </ul>

          <div className="auth__collage" aria-hidden="true">
            <div className="auth__demo auth__demo--event">
              <div className="auth__demo-date">
                <strong>27</strong>
                <span>дек</span>
              </div>
              <div>
                <p className="auth__demo-eyebrow">пятница · 19:00</p>
                <h3>Ужин с друзьями</h3>
                <div className="auth__demo-avatars">
                  <span>АК</span>
                  <span>МЛ</span>
                  <span>+3</span>
                </div>
              </div>
            </div>

            <div className="auth__demo auth__demo--chat">
              <span className="auth__demo-msg">Уже бронирую стол 🍕</span>
              <span className="auth__demo-msg auth__demo-msg--me">Тогда я за десертом!</span>
            </div>

            <div className="auth__demo auth__demo--sticker">
              <CalendarDays size={15} />4 события на этой неделе
            </div>
          </div>
        </div>

        <footer className="auth__hero-foot">Повод © 2026 · встречи с друзьями без лишней суеты</footer>
      </section>

      <section className="auth__panel">
        <div className="auth__card">
          <div className="auth__tabs" role="tablist" aria-label="Вход или регистрация">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              className={cx('auth__tab', mode === 'login' && 'is-active')}
              onClick={() => switchMode('login')}
            >
              Вход
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              className={cx('auth__tab', mode === 'register' && 'is-active')}
              onClick={() => switchMode('register')}
            >
              Регистрация
            </button>
          </div>

          <div className="auth__card-head">
            <h2>{mode === 'login' ? 'С возвращением!' : 'Давайте знакомиться'}</h2>
            <p>
              {mode === 'login'
                ? 'Войдите, чтобы увидеть свои события и сообщения.'
                : 'Создайте аккаунт — это займёт меньше минуты.'}
            </p>
          </div>

          <form className="auth__form" onSubmit={onSubmit} noValidate>
            {formError && (
              <div className="form-error" role="alert">
                <AlertCircle size={16} />
                <span>{formError}</span>
              </div>
            )}

            {mode === 'register' && (
              <div className="field">
                <label className="field__label" htmlFor="auth-name">
                  Как вас зовут
                </label>
                <div className="input-wrap">
                  <span className="input-wrap__icon">
                    <UserRound size={18} />
                  </span>
                  <input
                    id="auth-name"
                    className={cx('input', errors.name && 'input--error')}
                    type="text"
                    placeholder="Аня Смирнова"
                    autoComplete="name"
                    maxLength={60}
                    value={name}
                    onChange={(event) => {
                      setName(event.target.value);
                      if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
                      if (formError) setFormError(null);
                    }}
                    aria-invalid={Boolean(errors.name)}
                  />
                </div>
                {errors.name && <span className="field__error">{errors.name}</span>}
              </div>
            )}

            <div className="field">
              <label className="field__label" htmlFor="auth-login">
                Логин
              </label>
              <div className="input-wrap">
                <span className="input-wrap__icon">
                  <AtSign size={18} />
                </span>
                <input
                  id="auth-login"
                  className={cx('input', errors.login && 'input--error')}
                  type="text"
                  placeholder={mode === 'login' ? 'Ваш логин' : 'Например, anya_sunny'}
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={30}
                  value={loginValue}
                  onChange={(event) => {
                    setLoginValue(event.target.value);
                    if (errors.login) setErrors((prev) => ({ ...prev, login: undefined }));
                    if (formError) setFormError(null);
                  }}
                  aria-invalid={Boolean(errors.login)}
                />
              </div>
              {errors.login && <span className="field__error">{errors.login}</span>}
            </div>

            {mode === 'register' && (
              <div className="field">
                <label className="field__label" htmlFor="auth-email">
                  Email
                </label>
                <div className="input-wrap">
                  <span className="input-wrap__icon">
                    <AtSign size={18} />
                  </span>
                  <input
                    id="auth-email"
                    className={cx('input', errors.email && 'input--error')}
                    type="email"
                    placeholder="anya@example.com"
                    autoComplete="email"
                    maxLength={254}
                    value={email}
                    onChange={(event) => {
                      setEmail(event.target.value);
                      if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
                      if (formError) setFormError(null);
                    }}
                    aria-invalid={Boolean(errors.email)}
                  />
                </div>
                {errors.email && <span className="field__error">{errors.email}</span>}
              </div>
            )}

            <div className="field">
              <label className="field__label" htmlFor="auth-password">
                Пароль
              </label>
              <div className="input-wrap input-wrap--action">
                <span className="input-wrap__icon">
                  <Lock size={18} />
                </span>
                <input
                  id="auth-password"
                  className={cx('input', errors.password && 'input--error')}
                  type={showPassword ? 'text' : 'password'}
                  placeholder={mode === 'login' ? 'Ваш пароль' : 'Минимум 6 символов'}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  maxLength={72}
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value);
                    if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
                    if (formError) setFormError(null);
                  }}
                  aria-invalid={Boolean(errors.password)}
                />
                <button
                  type="button"
                  className="input-wrap__action"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Скрыть пароль' : 'Показать пароль'}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              {errors.password && <span className="field__error">{errors.password}</span>}
            </div>

            <button type="submit" className="btn btn--primary btn--lg btn--block auth__submit" disabled={submitting}>
              {submitting ? (
                <>
                  <Spinner className="spinner--sm" />
                  {mode === 'login' ? 'Входим…' : 'Создаём аккаунт…'}
                </>
              ) : (
                <>
                  {mode === 'login' ? 'Войти' : 'Создать аккаунт'}
                  <ArrowRight size={18} />
                </>
              )}
            </button>
          </form>

          <p className="auth__switch">
            {mode === 'login' ? 'Впервые здесь?' : 'Уже есть аккаунт?'}{' '}
            <button type="button" onClick={() => switchMode(mode === 'login' ? 'register' : 'login')}>
              {mode === 'login' ? 'Зарегистрироваться' : 'Войти'}
            </button>
          </p>
        </div>
      </section>
    </div>
  );
}
