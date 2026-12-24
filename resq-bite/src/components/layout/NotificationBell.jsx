import { useEffect, useState } from 'react';
import { Bell } from 'lucide-react';
import { getNotifications, markAllNotificationsRead } from '../../services/api';
import { useLiveEvent } from '../../context/LiveContext';

export default function NotificationBell({ dark = false }) {
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const unread = items.filter(item => !item.is_read).length;

  useEffect(() => {
    getNotifications().then(setItems).catch(() => {});
  }, []);

  useLiveEvent('notification', (item) => {
    setItems(prev => [item, ...prev.filter(other => other.id !== item.id)].slice(0, 30));
  });

  const close = () => {
    setOpen(false);
    setItems(prev => prev.map(item => ({ ...item, is_read: 1 })));
  };

  const toggle = () => {
    if (open) return close();
    setOpen(true);
    if (unread > 0) markAllNotificationsRead().catch(() => {});
  };

  return (
    <div className="relative">
      <button
        onClick={toggle}
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
        aria-expanded={open}
        className={`relative p-2.5 rounded-xl transition-colors ${dark ? 'hover:bg-indigo-800' : 'hover:bg-stone-100'}`}
      >
        <Bell className="w-5 h-5" />
        {unread > 0 && (
          <span className="absolute top-0.5 right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[11px] font-bold flex items-center justify-center">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={close} />
          <div className="fixed left-4 right-4 top-20 sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-2 sm:w-80 bg-white text-stone-900 rounded-2xl shadow-xl border border-stone-200 overflow-hidden z-50">
            <h2 className="p-4 font-bold border-b border-stone-100">Notifications</h2>
            {items.length === 0 ? (
              <p className="p-6 text-center text-stone-500 font-medium">Nothing here yet.</p>
            ) : (
              <ul className="max-h-80 overflow-y-auto divide-y divide-stone-100">
                {items.map(item => (
                  <li key={item.id} className={`p-4 ${item.is_read ? '' : 'bg-emerald-50'}`}>
                    <div className="font-bold text-sm">{item.title}</div>
                    <p className="text-sm text-stone-600 mt-0.5">{item.message}</p>
                    <time className="text-xs text-stone-500 mt-1 block">{new Date(item.created_at).toLocaleString()}</time>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  );
}
