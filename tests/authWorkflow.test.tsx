import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { LanguageProvider } from '@/contexts/LanguageContext';
import { ToastProvider } from '@/contexts/ToastContext';
import { StoreSettingsProvider } from '@/contexts/StoreSettingsContext';
import { CustomerAuthPage, StaffLoginPage } from '@/pages/account/AuthPages';

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    user: null,
    profile: null,
    roleSlug: null,
    permissions: [],
    loading: false,
    isConfigured: true,
    isStaffUser: false,
    hasPermission: () => false,
    refreshProfile: vi.fn(),
    signOut: vi.fn(),
  }),
}));

describe('Registration (Phone + Username + Password + OTP) & Login (Phone + Password)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('requires Username, Mobile Number, Password, and OTP step on /register', () => {
    render(
      <MemoryRouter>
        <LanguageProvider>
          <ToastProvider>
            <StoreSettingsProvider>
              <CustomerAuthPage initialMode="register" />
            </StoreSettingsProvider>
          </ToastProvider>
        </LanguageProvider>
      </MemoryRouter>
    );

    expect(screen.getByLabelText(/username \/ full name/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/10-digit mobile number/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/password/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /send otp & verify phone/i })).toBeInTheDocument();
  });

  it('requires only Mobile Number and Password on /login and /staff-login (no OTP)', () => {
    const { unmount } = render(
      <MemoryRouter>
        <LanguageProvider>
          <ToastProvider>
            <StoreSettingsProvider>
              <CustomerAuthPage initialMode="login" />
            </StoreSettingsProvider>
          </ToastProvider>
        </LanguageProvider>
      </MemoryRouter>
    );

    expect(screen.getByLabelText(/mobile number/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/password/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /send otp/i })).not.toBeInTheDocument();

    // Switching to register switches into OTP registration flow
    fireEvent.click(screen.getByRole('button', { name: /create account/i }));
    expect(screen.getByRole('button', { name: /send otp & verify phone/i })).toBeInTheDocument();
    unmount();

    render(
      <MemoryRouter>
        <LanguageProvider>
          <ToastProvider>
            <StoreSettingsProvider>
              <StaffLoginPage />
            </StoreSettingsProvider>
          </ToastProvider>
        </LanguageProvider>
      </MemoryRouter>
    );

    expect(screen.getByLabelText(/mobile number/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/password/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /send otp/i })).not.toBeInTheDocument();
  });
});
