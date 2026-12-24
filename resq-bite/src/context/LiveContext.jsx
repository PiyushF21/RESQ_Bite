import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext';

const LiveContext = createContext({ socket: null, connected: false });

// Keeps one live connection open while someone is logged in.
export const LiveProvider = ({ children }) => {
  const { user } = useAuth();
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);
  const userId = user?.id;

  useEffect(() => {
    if (!userId) return undefined;
    const connection = io();
    connection.on('connect', () => setConnected(true));
    connection.on('disconnect', () => setConnected(false));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- shares the connection opened here
    setSocket(connection);
    return () => {
      connection.disconnect();
      setSocket(null);
      setConnected(false);
    };
  }, [userId]);

  const value = useMemo(() => ({ socket, connected }), [socket, connected]);
  return <LiveContext.Provider value={value}>{children}</LiveContext.Provider>;
};

// eslint-disable-next-line react-refresh/only-export-components
export const useLiveStatus = () => useContext(LiveContext).connected;

// Runs handler whenever the server sends this event.
// eslint-disable-next-line react-refresh/only-export-components
export const useLiveEvent = (event, handler) => {
  const { socket } = useContext(LiveContext);
  const latest = useRef(handler);

  useEffect(() => {
    latest.current = handler;
  }, [handler]);

  useEffect(() => {
    if (!socket) return undefined;
    const listener = (data) => latest.current(data);
    socket.on(event, listener);
    return () => socket.off(event, listener);
  }, [socket, event]);
};

// Reloads after a dropped connection comes back, because events were missed meanwhile.
// eslint-disable-next-line react-refresh/only-export-components
export const useLiveReconnect = (reload) => {
  const dropped = useRef(false);
  useLiveEvent('disconnect', () => { dropped.current = true; });
  useLiveEvent('connect', () => {
    if (dropped.current) reload();
    dropped.current = false;
  });
};
