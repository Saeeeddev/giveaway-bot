/// <reference types="vite/client" />

interface TelegramThemeParams {
  bg_color?: string;
  text_color?: string;
  hint_color?: string;
  button_color?: string;
  button_text_color?: string;
  secondary_bg_color?: string;
}

interface TelegramWebApp {
  initDataUnsafe?: { start_param?: string; user?: { language_code?: string; id?: number } };
  themeParams?: TelegramThemeParams;
  colorScheme?: 'light' | 'dark';
  ready: () => void;
  expand: () => void;
  requestFullscreen?: () => void;
  viewportStableHeight?: number;
  platform?: string;
  version?: string;
  safeAreaInset?: { top?: number; bottom?: number };
  contentSafeAreaInset?: { top?: number; bottom?: number };
  openTelegramLink?: (url: string) => void;
  onEvent: (event: string, handler: () => void) => void;
  offEvent: (event: string, handler: () => void) => void;
  Serverless: {
    call: (
      name: string,
      input: Record<string, unknown>,
      cb: (err: unknown, result: unknown) => void,
    ) => void;
  };
}

interface Window {
  Telegram?: { WebApp?: TelegramWebApp };
}
