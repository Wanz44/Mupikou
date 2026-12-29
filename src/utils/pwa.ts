import { useCallback, useEffect, useRef, useState } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function isStandaloneDisplayMode(): boolean {
  if (typeof window === 'undefined') return false;
  const matchStandalone =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  const iosStandalone = (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
  return Boolean(matchStandalone || iosStandalone);
}

export function isIOSUserAgent(userAgent?: string, maxTouchPoints = 0): boolean {
  const ua = (userAgent ?? (typeof window !== 'undefined' ? window.navigator.userAgent : '')).toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) return true;
  // iPadOS 13+ reports Macintosh with touch points
  if (/macintosh/.test(ua) && maxTouchPoints > 1) return true;
  return false;
}

/**
 * Returns true if the user is currently focused inside an editable form control,
 * so the service worker update never interrupts data entry with a reload.
 */
export function isUserActivelyEditing(el?: Element | null): boolean {
  const target =
    el !== undefined
      ? el
      : typeof document !== 'undefined'
        ? document.activeElement
        : null;
  if (!target) return false;
  const tag = (target as { tagName?: string }).tagName?.toUpperCase() || '';
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
    const inputEl = target as { type?: string; readOnly?: boolean; disabled?: boolean };
    if (inputEl.disabled || inputEl.readOnly) return false;
    const nonTypingTypes = new Set(['button', 'submit', 'reset', 'checkbox', 'radio', 'file', 'hidden']);
    if (tag === 'INPUT' && inputEl.type && nonTypingTypes.has(inputEl.type.toLowerCase())) {
      return false;
    }
    return true;
  }
  const editable = (target as { isContentEditable?: boolean }).isContentEditable === true;
  return editable;
}

export function shouldReloadOnControllerChange(opts: {
  userRequestedUpdate: boolean;
  activelyEditing: boolean;
}): boolean {
  return opts.userRequestedUpdate && !opts.activelyEditing;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(() => isStandaloneDisplayMode());
  const [isIOS, setIsIOS] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? isIOSUserAgent(window.navigator.userAgent, window.navigator.maxTouchPoints || 0)
      : false
  );

  useEffect(() => {
    setIsInstalled(isStandaloneDisplayMode());
    setIsIOS(isIOSUserAgent(window.navigator.userAgent, window.navigator.maxTouchPoints || 0));

    const mediaQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(display-mode: standalone)')
        : null;
    const handleDisplayModeChange = (e: MediaQueryListEvent) => {
      if (e.matches) {
        setIsInstalled(true);
        setDeferredPrompt(null);
      }
    };

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    mediaQuery?.addEventListener?.('change', handleDisplayModeChange);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      mediaQuery?.removeEventListener?.('change', handleDisplayModeChange);
    };
  }, []);

  const install = useCallback(async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    if (!deferredPrompt) return 'unavailable';
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return 'accepted';
    }
    return 'dismissed';
  }, [deferredPrompt]);

  return {
    isInstallable: Boolean(deferredPrompt) && !isInstalled,
    isInstalled,
    isIOS: isIOS && !isInstalled,
    install,
  };
}

export function useServiceWorkerUpdate() {
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [pendingReloadAfterBlur, setPendingReloadAfterBlur] = useState(false);
  const userRequestedUpdateRef = useRef(false);
  const reloadingRef = useRef(false);

  const safeReload = useCallback(() => {
    if (reloadingRef.current) return;
    if (isUserActivelyEditing()) {
      setPendingReloadAfterBlur(true);
      return;
    }
    reloadingRef.current = true;
    window.location.reload();
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

    let isUnmounted = false;
    let registrationRef: ServiceWorkerRegistration | null = null;

    const handleControllerChange = () => {
      // Never reload unexpectedly while the user has not clicked "Mettre à jour" or is typing.
      if (
        shouldReloadOnControllerChange({
          userRequestedUpdate: userRequestedUpdateRef.current,
          activelyEditing: isUserActivelyEditing(),
        })
      ) {
        safeReload();
      } else if (userRequestedUpdateRef.current) {
        setPendingReloadAfterBlur(true);
      }
    };

    const trackInstallingWorker = (reg: ServiceWorkerRegistration) => {
      const installing = reg.installing;
      if (!installing) return;
      installing.addEventListener('statechange', () => {
        if (
          installing.state === 'installed' &&
          navigator.serviceWorker.controller &&
          !isUnmounted
        ) {
          setWaitingWorker(reg.waiting || installing);
          setDismissed(false);
        }
      });
    };

    navigator.serviceWorker.addEventListener('controllerchange', handleControllerChange);

    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((reg) => {
        if (isUnmounted) return;
        registrationRef = reg;
        if (reg.waiting && navigator.serviceWorker.controller) {
          setWaitingWorker(reg.waiting);
        }
        reg.addEventListener('updatefound', () => trackInstallingWorker(reg));
        // Check for updates periodically without reloading active sessions
        void reg.update().catch(() => {});
      })
      .catch(() => {
        // Ignore registration failures in restricted preview sandboxes
      });

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && registrationRef) {
        void registrationRef.update().catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      isUnmounted = true;
      navigator.serviceWorker.removeEventListener('controllerchange', handleControllerChange);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [safeReload]);

  // If a reload was requested but deferred while editing, execute once user leaves the input.
  useEffect(() => {
    if (!pendingReloadAfterBlur) return;
    const onFocusOut = () => {
      setTimeout(() => {
        if (!isUserActivelyEditing()) {
          setPendingReloadAfterBlur(false);
          safeReload();
        }
      }, 150);
    };
    document.addEventListener('focusout', onFocusOut);
    return () => document.removeEventListener('focusout', onFocusOut);
  }, [pendingReloadAfterBlur, safeReload]);

  const applyUpdate = useCallback(() => {
    if (isUserActivelyEditing()) {
      setPendingReloadAfterBlur(true);
      return;
    }
    userRequestedUpdateRef.current = true;
    if (waitingWorker) {
      waitingWorker.postMessage({ type: 'SKIP_WAITING' });
      // Fallback if controllerchange does not fire quickly
      window.setTimeout(() => {
        if (!isUserActivelyEditing() && !reloadingRef.current) {
          safeReload();
        }
      }, 800);
    } else {
      safeReload();
    }
  }, [safeReload, waitingWorker]);

  const dismissUpdate = useCallback(() => {
    setDismissed(true);
  }, []);

  return {
    updateAvailable: Boolean(waitingWorker) && !dismissed,
    pendingReloadAfterBlur,
    applyUpdate,
    dismissUpdate,
  };
}
