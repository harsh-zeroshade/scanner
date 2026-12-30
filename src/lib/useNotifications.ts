import { useCallback, useEffect, useState } from 'react';

export type NotifState = {
  permission: NotificationPermission;
  request: () => Promise<void>;
  notify: (title: string, body: string, icon?: string) => void;
};

const ICON = '/favicon.svg';

export function useNotifications(): NotifState {
  const [permission, setPermission] = useState<NotificationPermission>(
    'Notification' in window ? Notification.permission : 'denied',
  );

  // Stay in sync if the user changes permission in browser settings
  useEffect(() => {
    if (!('Notification' in window)) return;
    navigator.permissions
      ?.query({ name: 'notifications' })
      .then((status) => {
        const sync = () => setPermission(Notification.permission);
        status.addEventListener('change', sync);
        return () => status.removeEventListener('change', sync);
      })
      .catch(() => {});
  }, []);

  const request = useCallback(async () => {
    if (!('Notification' in window)) return;
    const result = await Notification.requestPermission();
    setPermission(result);
  }, []);

  const notify = useCallback(
    (title: string, body: string, icon: string = ICON) => {
      if (!('Notification' in window) || Notification.permission !== 'granted') return;
      try {
        new Notification(title, { body, icon });
      } catch {
        // Some browsers require a service worker for notifications; silently fail
      }
    },
    [],
  );

  return { permission, request, notify };
}
