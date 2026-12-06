import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';
import { Keyboard } from '@capacitor/keyboard';

async function initCapacitorAndroid() {
  if (!Capacitor.isNativePlatform()) {
    return;
  }

  // 1. Configure Android Status Bar to match Equalify's #101C2C navy theme
  try {
    await StatusBar.setOverlaysWebView({ overlay: false });
  } catch {
    // Android 15+ enforces edge-to-edge; safe-area CSS handles top inset automatically
  }
  try {
    await StatusBar.setBackgroundColor({ color: '#101C2C' });
    await StatusBar.setStyle({ style: Style.Dark });
  } catch {
    // Ignore on platforms where status bar styling is restricted
  }

  // 2. Keep bottom sheets & focused inputs usable when Android soft keyboard opens
  try {
    await Keyboard.addListener('keyboardDidShow', () => {
      document.body.classList.add('keyboard-open');
      const activeEl = document.activeElement;
      if (activeEl && typeof activeEl.scrollIntoView === 'function') {
        setTimeout(() => {
          activeEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        }, 60);
      }
      if (typeof window.syncSafeLayoutOffsets === 'function') {
        window.syncSafeLayoutOffsets();
      }
    });

    await Keyboard.addListener('keyboardDidHide', () => {
      document.body.classList.remove('keyboard-open');
      if (typeof window.syncSafeLayoutOffsets === 'function') {
        window.syncSafeLayoutOffsets();
      }
    });
  } catch {
    // Keyboard plugin not active
  }

  // 3. Hardware Back-button handling: sheets -> inputs/search -> tabs -> exit on Home
  try {
    await App.addListener('backButton', () => {
      const result = typeof window.handleEqualifyBack === 'function'
        ? window.handleEqualifyBack()
        : { handled: false, action: 'exit' };
      if (!result.handled && result.action === 'exit') {
        App.exitApp();
      }
    });
  } catch {
    // App plugin listener fallback
  }
}

initCapacitorAndroid();
