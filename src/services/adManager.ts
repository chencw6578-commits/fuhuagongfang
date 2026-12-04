import { AudioManager } from './audioManager';

declare global {
  interface Window {
    PokiSDK?: {
      init: () => Promise<void>;
      gameplayStart: () => void;
      gameplayStop: () => void;
      commercialBreak: () => Promise<void>;
      rewardedBreak: () => Promise<boolean>;
    };
    CrazyGames?: {
      SDK?: {
        game?: {
          gameplayStart: () => void;
          gameplayStop: () => void;
        };
        ad?: {
          requestAd: (
            type: 'midgame' | 'rewarded',
            callbacks: {
              adStarted?: () => void;
              adFinished?: () => void;
              adError?: () => void;
            }
          ) => void;
        };
      };
    };
  }
}

export type RewardPlacement =
  | 'revive_blast'
  | 'take_all'
  | 'free_reroll'
  | 'lucky_start'
  | 'extra_turns';

export interface ActiveAdOverlay {
  type: 'interstitial' | 'rewarded';
  placement?: RewardPlacement;
  finish: (granted: boolean) => void;
}

type OverlayListener = (overlay: ActiveAdOverlay | null) => void;

class AdSDKManager {
  lastInterstitial = 0;
  cooldownMs = 150000; // 2.5 minutes mandatory cooldown
  private overlayListener: OverlayListener | null = null;
  private isPlaying = false;

  setOverlayListener(listener: OverlayListener | null): void {
    this.overlayListener = listener;
  }

  gameplayStart(): void {
    if (this.isPlaying) return;
    this.isPlaying = true;
    try {
      if (window.PokiSDK) window.PokiSDK.gameplayStart();
      if (window.CrazyGames?.SDK?.game) window.CrazyGames.SDK.game.gameplayStart();
    } catch {
      // Ignore missing platform SDK hooks
    }
  }

  gameplayStop(): void {
    if (!this.isPlaying) return;
    this.isPlaying = false;
    try {
      if (window.PokiSDK) window.PokiSDK.gameplayStop();
      if (window.CrazyGames?.SDK?.game) window.CrazyGames.SDK.game.gameplayStop();
    } catch {
      // Ignore
    }
  }

  canShowInterstitial(): boolean {
    return Date.now() - this.lastInterstitial >= this.cooldownMs;
  }

  getCooldownRemainingSec(): number {
    const diff = this.cooldownMs - (Date.now() - this.lastInterstitial);
    return diff > 0 ? Math.ceil(diff / 1000) : 0;
  }

  showInterstitial(onComplete?: () => void): void {
    const now = Date.now();
    if (now - this.lastInterstitial < this.cooldownMs) {
      if (onComplete) onComplete();
      return;
    }

    this.gameplayStop();
    AudioManager.muteAll(true);

    const finalize = () => {
      this.lastInterstitial = Date.now();
      AudioManager.muteAll(false);
      this.gameplayStart();
      if (onComplete) onComplete();
    };

    if (window.PokiSDK) {
      window.PokiSDK.commercialBreak().then(finalize).catch(finalize);
      return;
    }

    if (window.CrazyGames?.SDK?.ad) {
      window.CrazyGames.SDK.ad.requestAd('midgame', {
        adFinished: finalize,
        adError: finalize,
      });
      return;
    }

    // Standalone web preview simulated break
    if (this.overlayListener) {
      this.overlayListener({
        type: 'interstitial',
        finish: () => {
          this.overlayListener?.(null);
          finalize();
        },
      });
    } else {
      finalize();
    }
  }

  showRewarded(
    placement: RewardPlacement,
    onRewardGranted: () => void,
    onClosed?: () => void
  ): void {
    this.gameplayStop();
    AudioManager.muteAll(true);

    const finalize = (granted: boolean) => {
      if (granted) onRewardGranted();
      AudioManager.muteAll(false);
      this.gameplayStart();
      if (onClosed) onClosed();
    };

    if (window.PokiSDK) {
      window.PokiSDK.rewardedBreak().then(finalize).catch(() => finalize(false));
      return;
    }

    if (window.CrazyGames?.SDK?.ad) {
      window.CrazyGames.SDK.ad.requestAd('rewarded', {
        adFinished: () => finalize(true),
        adError: () => finalize(false),
      });
      return;
    }

    // Standalone web preview simulated rewarded ad
    if (this.overlayListener) {
      this.overlayListener({
        type: 'rewarded',
        placement,
        finish: (granted: boolean) => {
          this.overlayListener?.(null);
          finalize(granted);
        },
      });
    } else {
      finalize(true);
    }
  }
}

export const AdManager = new AdSDKManager();
