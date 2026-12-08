import React, { useState, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  createUserWithEmailAndPassword,
  RecaptchaVerifier,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signOut,
  updateProfile,
  type ConfirmationResult,
} from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { Lock, Phone, Mail, Store, ShieldCheck } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { BrandLogo } from '@/components/common/BrandLogo';
import { isFirebaseConfigured, requireAuth, requireDb } from '@/lib/firebase';
import { useStoreSettings } from '@/contexts/StoreSettingsContext';
import { useToast } from '@/contexts/ToastContext';
import { useAuth } from '@/contexts/AuthContext';

export const CustomerAuthPage: React.FC<{ initialMode?: 'login' | 'register' }> = ({
  initialMode = 'login',
}) => {
  const { settings } = useStoreSettings();
  const { showToast } = useToast();
  const { refreshProfile } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? '/account';

  const [authTab, setAuthTab] = useState<'email' | 'phone'>(
    settings.enable_phone_otp ? 'phone' : 'email'
  );
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);

  // Email auth
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Phone OTP auth (real Firebase Auth Phone provider, never simulated)
  const [otpPhone, setOtpPhone] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [loading, setLoading] = useState(false);
  const confirmationRef = useRef<ConfirmationResult | null>(null);
  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isFirebaseConfigured) {
      showToast('Firebase credentials missing', 'error', 'Configure .env first');
      return;
    }

    try {
      setLoading(true);
      const auth = requireAuth();
      const db = requireDb();

      if (mode === 'register') {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        const cleanName = fullName.trim() || 'Pandian Customer';
        await updateProfile(cred.user, { displayName: cleanName });

        await setDoc(doc(db, 'users', cred.user.uid), {
          full_name: cleanName,
          phone: phone.trim() || null,
          email: email.trim(),
          role: 'customer',
          permissions: [],
          preferred_language: 'en',
          is_active: true,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        });

        await refreshProfile();
        showToast('Account created & signed in!', 'success');
        navigate(from, { replace: true });
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
        await refreshProfile();
        showToast('Signed in successfully', 'success');
        navigate(from, { replace: true });
      }
    } catch (err) {
      showToast('Authentication failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isFirebaseConfigured) return;
    try {
      setLoading(true);
      const auth = requireAuth();
      const formatted = otpPhone.trim().startsWith('+')
        ? otpPhone.trim()
        : `+91${otpPhone.trim()}`;

      if (!recaptchaRef.current) {
        recaptchaRef.current = new RecaptchaVerifier(auth, 'firebase-recaptcha-container', {
          size: 'invisible',
        });
      }

      const confirmation = await signInWithPhoneNumber(auth, formatted, recaptchaRef.current);
      confirmationRef.current = confirmation;
      setOtpSent(true);
      showToast('OTP sent via Firebase Phone Auth', 'success');
    } catch (err) {
      showToast(
        'Could not send OTP',
        'error',
        err instanceof Error
          ? err.message
          : 'Ensure Phone sign-in provider is enabled in Firebase Authentication Console.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmationRef.current) return;
    try {
      setLoading(true);
      await confirmationRef.current.confirm(otpCode.trim());
      await refreshProfile();
      showToast('Phone verified & signed in!', 'success');
      navigate(from, { replace: true });
    } catch (err) {
      showToast('OTP verification failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-10 space-y-6">
      <div className="text-center">
        <BrandLogo variant="hero" />
        <h1 className="text-2xl font-extrabold text-slate-900 mt-4">
          {mode === 'login' ? 'Customer Sign In' : 'Create Customer Account'}
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Order fresh groceries & vegetables in Sivakasi
        </p>
      </div>

      <Card className="space-y-4">
        {settings.enable_phone_otp && (
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-cream-100 border border-cream-300 text-xs font-bold">
            <button
              type="button"
              onClick={() => setAuthTab('phone')}
              className={`py-2 rounded-lg ${
                authTab === 'phone' ? 'bg-brand-700 text-white' : 'text-slate-600'
              }`}
            >
              Mobile OTP
            </button>
            <button
              type="button"
              onClick={() => setAuthTab('email')}
              className={`py-2 rounded-lg ${
                authTab === 'email' ? 'bg-brand-700 text-white' : 'text-slate-600'
              }`}
            >
              Email & Password
            </button>
          </div>
        )}

        <div id="firebase-recaptcha-container" />

        {authTab === 'phone' && settings.enable_phone_otp ? (
          otpSent ? (
            <form onSubmit={handleVerifyOtp} className="space-y-3">
              <Input
                label="6-Digit OTP"
                required
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value)}
                placeholder="123456"
              />
              <Button type="submit" className="w-full" loading={loading}>
                Verify OTP & Sign In
              </Button>
              <button
                type="button"
                onClick={() => setOtpSent(false)}
                className="text-xs text-brand-700 font-semibold hover:underline w-full text-center"
              >
                Change phone number
              </button>
            </form>
          ) : (
            <form onSubmit={handleSendOtp} className="space-y-3">
              <Input
                label="Mobile Number"
                required
                value={otpPhone}
                onChange={(e) => setOtpPhone(e.target.value)}
                placeholder="9876543210"
                leftIcon={<Phone className="w-4 h-4" />}
              />
              <Button type="submit" className="w-full" loading={loading}>
                Send OTP
              </Button>
            </form>
          )
        ) : (
          <form onSubmit={handleEmailAuth} className="space-y-3">
            {mode === 'register' && (
              <>
                <Input
                  label="Full Name"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Your name"
                />
                <Input
                  label="Mobile Number (for Sivakasi delivery)"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="10-digit mobile number"
                  leftIcon={<Phone className="w-4 h-4" />}
                />
              </>
            )}
            <Input
              label="Email Address"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              leftIcon={<Mail className="w-4 h-4" />}
            />
            <Input
              label="Password"
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              leftIcon={<Lock className="w-4 h-4" />}
            />

            <Button type="submit" className="w-full" loading={loading}>
              {mode === 'login' ? 'Sign In' : 'Register'}
            </Button>

            <div className="text-center text-xs text-slate-600 pt-2">
              {mode === 'login' ? (
                <>
                  New to Pandian Store?{' '}
                  <button
                    type="button"
                    onClick={() => setMode('register')}
                    className="font-bold text-brand-700 hover:underline"
                  >
                    Create Account
                  </button>
                </>
              ) : (
                <>
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => setMode('login')}
                    className="font-bold text-brand-700 hover:underline"
                  >
                    Sign In
                  </button>
                </>
              )}
            </div>
          </form>
        )}
      </Card>

      <div className="text-center">
        <Link
          to="/staff-login"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-brand-700"
        >
          <Store className="w-3.5 h-3.5" />
          Store Owner / Staff Login →
        </Link>
      </div>
    </div>
  );
};

export const StaffLoginPage: React.FC = () => {
  const { showToast } = useToast();
  const { refreshProfile } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleStaffLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isFirebaseConfigured) {
      showToast('Firebase not configured', 'error', 'Configure .env credentials first.');
      return;
    }

    try {
      setLoading(true);
      const auth = requireAuth();
      const db = requireDb();

      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      const snap = await getDoc(doc(db, 'users', cred.user.uid));
      const data = snap.exists()
        ? (snap.data() as { role?: string; is_active?: boolean })
        : null;

      if (!data?.role || data.role === 'customer') {
        await signOut(auth);
        throw new Error('This account is a customer account, not authorized for Store Management.');
      }
      if (data.is_active === false) {
        await signOut(auth);
        throw new Error('Staff account is deactivated. Contact the Store Owner.');
      }

      await refreshProfile();
      showToast('Welcome to Pandian Store Management', 'success');
      if (data.role === 'delivery_staff') {
        navigate('/delivery', { replace: true });
      } else if (data.role === 'billing_staff') {
        navigate('/pos', { replace: true });
      } else {
        navigate('/admin', { replace: true });
      }
    } catch (err) {
      showToast('Staff login failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-brand-950 flex items-center justify-center px-4 py-10">
      <div className="max-w-md w-full space-y-6">
        <div className="text-center">
          <BrandLogo variant="hero" />
          <h1 className="text-2xl font-extrabold text-white mt-4">Store Management Portal</h1>
          <p className="text-xs text-brand-200 mt-1">
            Owner, Manager, Billing, Inventory & Delivery Staff Sign In
          </p>
        </div>

        <Card className="space-y-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-brand-800 bg-brand-50 p-2.5 rounded-xl border border-brand-100">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>Authenticated via Firebase Auth & Firestore Security Rules</span>
          </div>

          <form onSubmit={handleStaffLogin} className="space-y-3">
            <Input
              label="Staff Email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="owner@pandianstore.in"
              leftIcon={<Mail className="w-4 h-4" />}
            />
            <Input
              label="Password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              leftIcon={<Lock className="w-4 h-4" />}
            />
            <Button type="submit" size="lg" className="w-full" loading={loading}>
              Sign In to Management
            </Button>
          </form>

          <div className="text-center pt-2">
            <Link to="/" className="text-xs font-semibold text-brand-700 hover:underline">
              ← Return to Customer Storefront
            </Link>
          </div>
        </Card>
      </div>
    </div>
  );
};
