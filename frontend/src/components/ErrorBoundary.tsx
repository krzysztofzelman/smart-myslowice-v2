import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import { captureException } from '@sentry/react';
import { RotateCw, TriangleAlert } from 'lucide-react';
import { LanguageContext } from '../i18n/LanguageContext';
import styles from './ErrorBoundary.module.css';

interface ErrorBoundaryProps {
  children: ReactNode;
  fallback?: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

export default class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    captureException(error, { extra: { componentStack: errorInfo.componentStack } });
    console.error('ErrorBoundary caught:', error, errorInfo);
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return (
        <LanguageContext.Consumer>
          {(ctx) => {
            const t = ctx!.t;
            return (
              <div role="alert" className={styles.wrap}>
                <span className={styles.icon} aria-hidden="true">
                  <TriangleAlert size={28} strokeWidth={1.9} />
                </span>
                <h2 className={styles.title}>{t.errorBoundary.title}</h2>
                <p className={styles.message}>{t.errorBoundary.message}</p>
                <div className={styles.actions}>
                  <button type="button" onClick={this.handleReset} className={styles.primaryBtn}>
                    <RotateCw size={15} strokeWidth={2} aria-hidden="true" />
                    {t.errorBoundary.retry}
                  </button>
                  <button
                    type="button"
                    onClick={() => { window.location.href = '/'; }}
                    className={styles.secondaryBtn}
                  >
                    {t.errorBoundary.home}
                  </button>
                </div>
                {import.meta.env.DEV && this.state.error && (
                  <pre className={styles.debug}>
                    {this.state.error.message}
                    {'\n'}
                    {this.state.error.stack}
                  </pre>
                )}
              </div>
            );
          }}
        </LanguageContext.Consumer>
      );
    }

    return this.props.children;
  }
}
