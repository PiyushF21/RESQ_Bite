import { createContext, useContext, useState } from 'react';
import * as api from '../services/api';

const AuthContext = createContext();

const readSession = () => {
  try {
    const user = JSON.parse(localStorage.getItem('resq_user'));
    const token = localStorage.getItem('resq_token');
    return user && token ? { user, token } : { user: null, token: null };
  } catch {
    return { user: null, token: null };
  }
};

export const AuthProvider = ({ children }) => {
  const [{ user, token }, setSession] = useState(readSession);

  const login = async (email, password) => {
    const data = await api.login(email, password);
    localStorage.setItem('resq_token', data.token);
    localStorage.setItem('resq_user', JSON.stringify(data.user));
    setSession({ user: data.user, token: data.token });
    return data.user;
  };

  const register = async (userData) => {
    const data = await api.register(userData);
    localStorage.setItem('resq_token', data.token);
    localStorage.setItem('resq_user', JSON.stringify(data.user));
    setSession({ user: data.user, token: data.token });
    return data.user;
  };

  const logout = () => {
    localStorage.removeItem('resq_token');
    localStorage.removeItem('resq_user');
    setSession({ user: null, token: null });
  };

  const isAuthenticated = !!token && !!user;

  return (
    <AuthContext.Provider value={{ user, token, login, register, logout, isAuthenticated }}>
      {children}
    </AuthContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext);
