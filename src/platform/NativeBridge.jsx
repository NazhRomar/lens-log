import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { App as CapApp } from '@capacitor/app';
import { selectLens, takeOut, toggleWear } from '../db/actions';
import { widgetLensId } from './widget';
import { db } from '../db/db';
import { runBackHandlers } from './back';
import { createLinkGate } from './linkGate';
import { isNative } from './native';
import { ACTIONS, ACTION_IDS, onNotificationAction } from './notifications';
import { syncReminders } from './reminders';

const SCHEME = 'com.nazhromar.lenslog://';
const HANDLED_KEY = 'lenslog.handledLaunchUrl';

// One widget tap can arrive twice (cold start, or a double-tap): handle it once.
const allowLink = createLinkGate(3000);

/** Widget "Put in / Take out": log it, then go back to the home screen. */
async function toggleFromWidget() {
  const settings = await db.settings.get('settings');
  if (!settings?.onboarded) return false;
  // Puts in the lens chosen for widgets (Settings → Home-screen widgets).
  await toggleWear(await widgetLensId());
  return true;
}

/**
 * Android-only glue that needs the router: the hardware back button,
 * notification taps and buttons, widget taps (deep links), and refreshing
 * reminders and widgets when the app comes back to the foreground.
 * Renders nothing.
 */
export default function NativeBridge() {
  const navigate = useNavigate();
  const location = useLocation();
  const pathRef = useRef(location.pathname);
  useEffect(() => {
    pathRef.current = location.pathname;
  }, [location.pathname]);

  useEffect(() => {
    if (!isNative) return undefined;

    async function openLink(url) {
      if (!url?.startsWith(SCHEME) || !allowLink(url)) return;
      const path = url.slice(SCHEME.length);
      if (path === 'wear/toggle') {
        if (await toggleFromWidget()) {
          navigate('/');
          CapApp.minimizeApp();
        }
      } else if (path === 'open/supplies') {
        navigate('/supplies');
      } else {
        navigate('/');
      }
    }

    // Cold start from a widget: handle the launch link once (not again after a reload).
    CapApp.getLaunchUrl().then((launch) => {
      const url = launch?.url;
      if (!url) return;
      try {
        if (sessionStorage.getItem(HANDLED_KEY) === url) return;
        sessionStorage.setItem(HANDLED_KEY, url);
      } catch {
        // storage unavailable: handle it anyway
      }
      openLink(url);
    });
    const urlOpen = CapApp.addListener('appUrlOpen', ({ url }) => openLink(url));

    const back = CapApp.addListener('backButton', () => {
      const dialog = document.querySelector('dialog[open]');
      if (dialog) return dialog.close(); // fires the dialog's onClose
      if (runBackHandlers()) return undefined;
      if (pathRef.current !== '/') {
        if ((window.history.state?.idx ?? 0) > 0) navigate(-1);
        else navigate('/', { replace: true });
        return undefined;
      }
      return CapApp.minimizeApp();
    });

    const resume = CapApp.addListener('resume', () => syncReminders());

    const offAction = onNotificationAction(async (actionId, notification) => {
      if (actionId === ACTION_IDS.takeOut) {
        await takeOut();
        navigate('/');
      } else if (actionId === ACTION_IDS.replace || notification?.actionTypeId === ACTIONS.replace) {
        // Open the replace sheet for the lens set the reminder is about.
        const lensId = notification?.extra?.lensId;
        if (lensId) await selectLens(lensId);
        navigate('/?replace=1');
      } else {
        navigate('/');
      }
    });

    return () => {
      urlOpen.then((s) => s.remove());
      back.then((s) => s.remove());
      resume.then((s) => s.remove());
      offAction();
    };
  }, [navigate]);

  return null;
}
