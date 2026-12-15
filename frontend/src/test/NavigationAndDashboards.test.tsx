import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { Navbar } from '../components/Navbar';
import { LoginPage } from '../pages/LoginPage';
import { RegisterPage } from '../pages/RegisterPage';
import { AuthProvider } from '../contexts/AuthContext';
import { AccessibilityProvider } from '../contexts/AccessibilityContext';

describe('Examora Navigation & Authentication UI Components', () => {
  it('renders Navbar with Examora branding and accessible landmark navigation', () => {
    render(
      <MemoryRouter>
        <AuthProvider>
          <AccessibilityProvider>
            <Navbar />
          </AccessibilityProvider>
        </AuthProvider>
      </MemoryRouter>
    );

    const brand = screen.getByLabelText(/examora home/i);
    expect(brand).toBeDefined();

    const nav = screen.getByRole('navigation', { name: /main application navigation/i });
    expect(nav).toBeDefined();

    const signInLink = screen.getByRole('link', { name: /sign in/i });
    expect(signInLink).toBeDefined();
    expect(signInLink.getAttribute('href')).toBe('/login');
  });

  it('renders LoginPage with form inputs and one-click demo personas', () => {
    render(
      <MemoryRouter>
        <AuthProvider>
          <AccessibilityProvider>
            <LoginPage />
          </AccessibilityProvider>
        </AuthProvider>
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: /sign in to examora/i })).toBeDefined();
    expect(screen.getByLabelText(/email address/i)).toBeDefined();
    expect(screen.getByLabelText(/password/i)).toBeDefined();

    // Verify presence of quick demo buttons
    expect(screen.getByText(/dr\. sarah \(faculty\)/i)).toBeDefined();
    expect(screen.getByText(/aarav \(blind mode\)/i)).toBeDefined();
    expect(screen.getByText(/elena \(low vision\)/i)).toBeDefined();
    expect(screen.getByText(/sysadmin/i)).toBeDefined();
  });

  it('renders RegisterPage with role options for student and faculty', () => {
    render(
      <MemoryRouter>
        <AuthProvider>
          <AccessibilityProvider>
            <RegisterPage />
          </AccessibilityProvider>
        </AuthProvider>
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: /create examora account/i })).toBeDefined();
    expect(screen.getByLabelText(/full name/i)).toBeDefined();
    expect(screen.getByLabelText(/academic email/i)).toBeDefined();
    expect(screen.getByRole('button', { name: /student/i })).toBeDefined();
    expect(screen.getByRole('button', { name: /faculty/i })).toBeDefined();
  });
});
