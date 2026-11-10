import React from 'react';
import { AlertTriangle } from 'lucide-react';
import Button from '../ui/Button';
import styles from './ErrorBoundary.module.css';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('ErrorBoundary caught error:', error, errorInfo);
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
    if (window.location.pathname.startsWith('/organizer/events/') && !window.location.pathname.endsWith('/dashboard')) {
      window.location.assign('/organizer/dashboard');
    } else {
      window.location.reload();
    }
  };

  render() {
    if (this.state.hasError) {
      const errorMsg = this.state.error?.message || String(this.state.error);
      const stackTrace = this.state.error?.stack || '';
      return (
        <div className={styles.container}>
          <div className={styles.card} role="alert">
            <div className={styles.icon}>
              <AlertTriangle size={22} strokeWidth={2} />
            </div>
            <h2 className={styles.title}>
              An unexpected error occurred
            </h2>
            <p className={styles.description}>
              A client-side navigation or rendering issue interrupted this view. Reloading or navigating back to the dashboard will restore your session.
            </p>
            {errorMsg && (
              <details className={styles.details}>
                <summary className={styles.summary}>Error details</summary>
                <pre className={styles.trace}>
                  {errorMsg}
                  {stackTrace && `\n\n${stackTrace}`}
                </pre>
              </details>
            )}
            <div className={styles.actions}>
              <Button
                variant="primary"
                onClick={this.handleReset}
              >
                Reload view
              </Button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
