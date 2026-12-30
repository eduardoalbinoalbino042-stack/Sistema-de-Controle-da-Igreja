import React, { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider } from './context/AuthContext';
import { NotificationProvider } from './context/NotificationContext';
import { ConfigProvider } from './context/ConfigContext';
import { ToastHost } from './components/ui/ToastHost';
import { PrintPreviewHost } from './components/ui/PrintPreviewHost';

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || String(error) };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('App ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="h-screen w-full flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-6">
          <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 text-center space-y-4 shadow-xl">
            <img
              src="/assets/aistudio/Logo-Png_ee24b0b5.png"
              alt="Church Control"
              className="w-12 h-12 mx-auto object-contain"
            />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Ocorreu um erro ao carregar a tela
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-white text-xs font-semibold cursor-pointer transition-colors"
            >
              Recarregar página
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <AuthProvider>
        <ConfigProvider>
          <NotificationProvider>
            <ThemeProvider>
              <App />
              <ToastHost />
              <PrintPreviewHost />
            </ThemeProvider>
          </NotificationProvider>
        </ConfigProvider>
      </AuthProvider>
    </ErrorBoundary>
  </StrictMode>,
);
