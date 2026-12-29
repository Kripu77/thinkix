type LogLevel = 'error' | 'warn' | 'info' | 'debug';
type LogContext = Record<string, unknown>;

interface PostHogWindow {
  posthog?: { capture: (event: string, data?: LogContext) => void };
}

const LOCAL_HOSTNAMES = ['localhost', '127.0.0.1'];

function isDevelopment(): boolean {
  return (
    process.env.NODE_ENV === 'development' ||
    (typeof window !== 'undefined' && LOCAL_HOSTNAMES.includes(window.location.hostname))
  );
}

export function createLogger(packageName: string) {
  const log = (level: LogLevel, message: string, context?: LogContext) => {
    if (isDevelopment()) {
      const print = level === 'error' || level === 'warn' ? console[level] : console.log;
      print(`[${packageName}] ${message}`, ...(context ? [context] : []));
    }

    if (typeof window !== 'undefined' && (level === 'error' || level === 'warn')) {
      (window as PostHogWindow).posthog?.capture(`${packageName}_${level}`, { message, ...context });
    }
  };

  return {
    error: (message: string, error?: Error, context?: LogContext) =>
      log('error', message, error ? { ...context, error: error.message, stack: error.stack } : context),
    warn: (message: string, context?: LogContext) => log('warn', message, context),
    info: (message: string, context?: LogContext) => log('info', message, context),
    debug: (message: string, context?: LogContext) => log('debug', message, context),
  };
}
