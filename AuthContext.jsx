import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

const AuthContext = createContext();

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [student, setStudent] = useState(null);
  const [assignedClasses, setAssignedClasses] = useState([]);
  const [token, setToken] = useState(
    () => localStorage.getItem('elsewedy_token') || sessionStorage.getItem('elsewedy_token') || null
  );
  const [loading, setLoading] = useState(true);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [authNotice, setAuthNotice] = useState('');

  // Authenticate on initial load if token exists
  useEffect(() => {
    async function loadUser() {
      if (!token) {
        setLoading(false);
        return;
      }

      try {
        const res = await fetch('/api/auth/me', {
          headers: { Authorization: `Bearer ${token}` }
        });

        if (res.ok) {
          const data = await res.json();
          setUser(data.user);
          setStudent(data.student);
          setAssignedClasses(data.assignedClasses || []);
        } else {
          // Token expired or invalidated
          localStorage.removeItem('elsewedy_token');
          sessionStorage.removeItem('elsewedy_token');
          setToken(null);
          setUser(null);
        }
      } catch (err) {
        console.error('[Auth Error]', err);
      } finally {
        setLoading(false);
      }
    }

    loadUser();
  }, [token]);

  // Notifications fetcher (skip polling while user is locked in mandatory password change)
  const fetchNotifications = useCallback(async () => {
    if (!token || user?.must_change_password) return;
    try {
      const res = await fetch('/api/notifications', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setNotifications(data.notifications || []);
        setUnreadCount(data.unreadCount || 0);
      } else if (res.status === 401) {
        const errData = await res.json().catch(() => ({}));
        if (errData.code === 'SESSION_INVALIDATED') {
          logout(errData.error || '');
        }
      } else if (res.status === 403) {
        const errData = await res.json().catch(() => ({}));
        if (errData.code === 'PASSWORD_CHANGE_REQUIRED') {
          setUser((prev) => (prev ? { ...prev, must_change_password: true } : prev));
        }
      }
    } catch (err) {
      console.error('[Notif Fetch Error]', err);
    }
  }, [token, user?.must_change_password]);

  // Periodic polling for realtime notifications
  useEffect(() => {
    if (!user || user.must_change_password) return;
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 8000);
    return () => clearInterval(interval);
  }, [user, fetchNotifications]);

  const persistToken = (newToken, rememberMe) => {
    localStorage.removeItem('elsewedy_token');
    sessionStorage.removeItem('elsewedy_token');
    if (rememberMe) {
      localStorage.setItem('elsewedy_token', newToken);
    } else {
      sessionStorage.setItem('elsewedy_token', newToken);
    }
  };

  // Login action supporting selected method (email | phone | national_id) and rememberMe
  const login = async (identifier, password, loginMethod = 'email', rememberMe = false) => {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier,
        password,
        login_method: loginMethod,
        remember_me: rememberMe
      })
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'البيانات غير صحيحة، يرجى التأكد من البيانات');
    }

    persistToken(data.token, rememberMe);
    setToken(data.token);
    setUser(data.user);
    setStudent(data.student);
    setAssignedClasses(data.assignedClasses || []);
    return data;
  };

  // Complete session directly after account activation
  const completeAuthSession = (data, rememberMe = false) => {
    persistToken(data.token, rememberMe);
    setToken(data.token);
    setUser(data.user);
    setStudent(data.student);
    setAssignedClasses(data.assignedClasses || []);
  };

  // Update cached user/student state after personal profile edit
  const updateUserSession = (nextUser, nextStudent) => {
    if (nextUser) setUser(nextUser);
    if (nextStudent !== undefined) setStudent(nextStudent);
  };

  // Logout action (optionally sets a post-logout banner notice on Login screen)
  const logout = (notice = '') => {
    localStorage.removeItem('elsewedy_token');
    sessionStorage.removeItem('elsewedy_token');
    setToken(null);
    setUser(null);
    setStudent(null);
    setAssignedClasses([]);
    setNotifications([]);
    setUnreadCount(0);
    setAuthNotice(typeof notice === 'string' ? notice : '');
  };

  const markNotificationRead = async (id) => {
    try {
      await fetch(`/api/notifications/${id}/read`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}` }
      });
      fetchNotifications();
    } catch (err) {
      console.error(err);
    }
  };

  const markAllNotificationsRead = async () => {
    try {
      await fetch('/api/notifications/read-all', {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}` }
      });
      fetchNotifications();
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        student,
        assignedClasses,
        token,
        loading,
        login,
        completeAuthSession,
        updateUserSession,
        logout,
        authNotice,
        clearAuthNotice: () => setAuthNotice(''),
        notifications,
        unreadCount,
        fetchNotifications,
        markNotificationRead,
        markAllNotificationsRead
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
