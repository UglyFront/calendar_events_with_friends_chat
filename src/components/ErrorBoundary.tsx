import { Component, type ErrorInfo, type ReactNode } from 'react';
import { LogoMark } from './Logo';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

/** Страховка от «белого экрана» при неожиданной ошибке рендера. */
export default class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Необработанная ошибка интерфейса', error, info);
  }

  render(): ReactNode {
    if (!this.state.hasError) return this.props.children;

    return (
      <div className="crash" role="alert">
        <LogoMark size={52} />
        <h1>Что-то пошло не так</h1>
        <p>
          Интерфейс столкнулся с неожиданной ошибкой. Перезагрузите страницу — ваши события и сообщения
          сохранятся.
        </p>
        <button type="button" className="btn btn--primary" onClick={() => window.location.reload()}>
          Перезагрузить
        </button>
      </div>
    );
  }
}
