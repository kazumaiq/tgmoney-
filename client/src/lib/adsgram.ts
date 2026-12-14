interface AdsgramShowResult {
  done: boolean;
  description: string;
  state: 'load' | 'render' | 'playing' | 'destroy';
  error: boolean;
}

interface AdsgramController {
  show: () => Promise<AdsgramShowResult>;
}

declare global {
  interface Window {
    Adsgram?: {
      init: (params: { blockId: string; debug?: boolean }) => AdsgramController;
    };
  }
}

export interface AdWatchOptions {
  onMockCountdown?: (secondsLeft: number | null) => void;
}

/**
 * Runs AdsGram rewarded video ad. In DEV_MOCK_AUTH or when AdsGram SDK is unavailable,
 * runs a safe 3-second simulated ad countdown.
 */
export async function showRewardedAd(options?: AdWatchOptions): Promise<{
  completed: boolean;
  simulated: boolean;
}> {
  const blockId = import.meta.env.VITE_ADSGRAM_BLOCK_ID || '';
  const isDevMock = import.meta.env.VITE_DEV_MOCK_AUTH === 'true' || import.meta.env.DEV;

  if (window.Adsgram && blockId && blockId !== 'int-0000') {
    try {
      const controller = window.Adsgram.init({ blockId });
      const result = await controller.show();
      return { completed: Boolean(result.done && !result.error), simulated: false };
    } catch (err) {
      if (!isDevMock) {
        console.warn('[AdsGram] Ad failed or closed early:', err);
        return { completed: false, simulated: false };
      }
    }
  }

  if (!isDevMock) {
    throw new Error('Рекламный блок AdsGram не настроен (VITE_ADSGRAM_BLOCK_ID)');
  }

  // Safe 3-second simulation in DEV_MOCK_AUTH
  for (let sec = 3; sec >= 1; sec--) {
    options?.onMockCountdown?.(sec);
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  options?.onMockCountdown?.(null);

  return { completed: true, simulated: true };
}
