import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';

const ToastContext = createContext();

const HIDDEN = { show: false, message: '', type: 'success' };

export const ToastProvider = ({ children }) => {
  const [toast, setToast] = useState(HIDDEN);
  const timer = useRef(null);

  // Must stay stable: dashboards list it as a dependency of the effect that loads their data.
  const showToast = useCallback((message, type = 'success') => {
    clearTimeout(timer.current);
    setToast({ show: true, message, type });
    timer.current = setTimeout(() => setToast(HIDDEN), 4000);
  }, []);

  const value = useMemo(() => ({ toast, showToast }), [toast, showToast]);

  return <ToastContext.Provider value={value}>{children}</ToastContext.Provider>;
};

// eslint-disable-next-line react-refresh/only-export-components
export const useToast = () => useContext(ToastContext);
