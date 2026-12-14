interface TelegramHapticFeedback {
  impactOccurred: (style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft') => void;
  notificationOccurred: (type: 'error' | 'success' | 'warning') => void;
  selectionChanged: () => void;
}

interface TelegramWebApp {
  initData: string;
  initDataUnsafe?: {
    start_param?: string;
    user?: {
      id: number;
      username?: string;
      first_name: string;
      photo_url?: string;
    };
  };
  ready: () => void;
  expand: () => void;
  disableVerticalSwipes?: () => void;
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
  openTelegramLink?: (url: string) => void;
  openInvoice?: (url: string, callback?: (status: string) => void) => void;
  shareToStory?: (
    mediaUrl: string,
    params?: {
      text?: string;
      widget_link?: { url: string; name?: string };
    }
  ) => void;
  HapticFeedback?: TelegramHapticFeedback;
}

declare global {
  interface Window {
    Telegram?: {
      WebApp?: TelegramWebApp;
    };
  }
}

export function getWebApp(): TelegramWebApp | null {
  return window.Telegram?.WebApp ?? null;
}

export function isRunningInTelegram(): boolean {
  const wa = getWebApp();
  return Boolean(wa && wa.initData && wa.initData.length > 0);
}

export function initTelegramApp(): void {
  const wa = getWebApp();
  if (!wa) return;
  try {
    wa.ready();
    wa.expand();
    wa.disableVerticalSwipes?.();
    wa.setHeaderColor?.('#090A0F');
    wa.setBackgroundColor?.('#090A0F');
  } catch (err) {
    console.warn('[TelegramWebApp] init warning:', err);
  }
}

export function getAuthHeader(): string {
  const wa = getWebApp();
  if (wa?.initData) {
    return `tma ${wa.initData}`;
  }
  const devMock = import.meta.env.VITE_DEV_MOCK_AUTH === 'true' || import.meta.env.DEV;
  if (devMock) {
    return 'tma dev_mock';
  }
  return '';
}

export function getStartParam(): string | null {
  const wa = getWebApp();
  if (wa?.initDataUnsafe?.start_param) {
    return wa.initDataUnsafe.start_param;
  }
  const urlParams = new URLSearchParams(window.location.search);
  return urlParams.get('startapp') || urlParams.get('tgWebAppStartParam');
}

export function hapticImpact(style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft' = 'light'): void {
  try {
    getWebApp()?.HapticFeedback?.impactOccurred(style);
  } catch {
    // ignore outside Telegram
  }
}

export function hapticNotification(type: 'success' | 'warning' | 'error'): void {
  try {
    getWebApp()?.HapticFeedback?.notificationOccurred(type);
  } catch {
    // ignore outside Telegram
  }
}

export function openTelegramShareLink(url: string, text: string): void {
  const shareUrl = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
  const wa = getWebApp();
  if (wa?.openTelegramLink) {
    wa.openTelegramLink(shareUrl);
  } else {
    window.open(shareUrl, '_blank', 'noopener,noreferrer');
  }
}

export function openStarsInvoice(
  invoiceUrl: string,
  callback?: (status: string) => void
): boolean {
  const wa = getWebApp();
  if (wa?.openInvoice) {
    wa.openInvoice(invoiceUrl, callback);
    return true;
  }
  window.open(invoiceUrl, '_blank', 'noopener,noreferrer');
  return false;
}

export function canShareToStory(): boolean {
  const wa = getWebApp();
  return Boolean(wa?.shareToStory && isRunningInTelegram());
}

/**
 * Telegram requires a public HTTPS media URL for shareToStory (data: URLs are rejected).
 * `mediaUrl` is the uploaded PNG URL; `dataUrl` is used for the browser download fallback.
 */
export function shareStoryToTelegram(
  mediaUrl: string | null,
  dataUrl: string,
  text: string,
  botLink: string
): 'shared' | 'fallback_download' {
  const wa = getWebApp();
  if (mediaUrl && wa?.shareToStory && isRunningInTelegram()) {
    try {
      wa.shareToStory(mediaUrl, {
        text,
        widget_link: {
          url: botLink,
          name: '⚡ CYBER SYNDICATE',
        },
      });
      return 'shared';
    } catch (err) {
      console.warn('[TelegramWebApp] shareToStory failed, falling back to download:', err);
    }
  }

  // Fallback in browser/dev mode: download the generated 1080x1920 PNG poster
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `cyber-syndicate-story-${Date.now()}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  return 'fallback_download';
}
