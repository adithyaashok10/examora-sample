import React, { createContext, useContext, useState, useEffect } from 'react';
import { User, UserRole } from '../types';
import { api } from '../services/api';
import { speechService } from '../accessibility/speechService';

interface AuthContextType {
  user: User | null;
  token: string | null;
  role: UserRole | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<UserRole>;
  register: (
    email: string,
    fullName: string,
    password: string,
    role: string,
    academic?: { enrolled_courses?: string[]; academic_year?: string; semester?: string }
  ) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(localStorage.getItem('examora_token'));
  const [role, setRole] = useState<UserRole | null>((localStorage.getItem('examora_role') as UserRole) || null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    const initializeAuth = async () => {
      const savedToken = localStorage.getItem('examora_token');
      if (savedToken) {
        try {
          const profile = await api.getMe();
          setUser(profile);
          setRole(profile.role);
          localStorage.setItem('examora_role', profile.role);
        } catch {
          localStorage.removeItem('examora_token');
          localStorage.removeItem('examora_role');
          setUser(null);
          setToken(null);
          setRole(null);
        }
      }
      setIsLoading(false);
    };

    initializeAuth();
  }, []);

  const login = async (email: string, password: string): Promise<UserRole> => {
    const res = await api.login({ email, password });
    localStorage.setItem('examora_token', res.access_token);
    localStorage.setItem('examora_role', res.role);
    setToken(res.access_token);
    setRole(res.role);

    // Fetch full profile
    const profile = await api.getMe();
    setUser(profile);
    return res.role;
  };

  const register = async (
    email: string,
    fullName: string,
    password: string,
    regRole: string,
    academic?: { enrolled_courses?: string[]; academic_year?: string; semester?: string }
  ) => {
    await api.register({
      email,
      full_name: fullName,
      password,
      role: regRole,
      ...(academic?.enrolled_courses ? { enrolled_courses: academic.enrolled_courses } : {}),
      ...(academic?.academic_year ? { academic_year: academic.academic_year } : {}),
      ...(academic?.semester ? { semester: academic.semester } : {}),
    });
  };

  const logout = async () => {
    // 1. Immediately cancel active speech synthesis and disable TTS
    speechService.stop();
    speechService.setConfig({ enabled: false });

    // 2. Clear server-side session credentials if endpoint reachable
    try {
      await api.logout();
    } catch {
      // Local session must still end regardless of server availability
    } finally {
      // 3. Clear local storage tokens, role, and profile cache
      localStorage.removeItem('examora_token');
      localStorage.removeItem('examora_role');
      localStorage.removeItem('examora_user');
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.clear();
      }

      // 4. Reset React Auth state
      setToken(null);
      setUser(null);
      setRole(null);
      setIsLoading(false);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        role,
        isAuthenticated: !!token && !!user,
        isLoading,
        login,
        register,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
