import React, { useState, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  linkWithCredential,
  RecaptchaVerifier,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signOut,
  updateProfile,
  type ConfirmationResult,
} from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { Lock, Phone, User, Store, ShieldCheck, KeyRound } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { BrandLogo } from '@/components/common/BrandLogo';
import { isFirebaseConfigured, requireAuth, requireDb } from '@/lib/firebase';
import { isValidIndianMobile, normalizeIndianPhone, resolveAuthEmail } from '@/utils/authIdentifier';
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

  const [mode, setMode] = useState<'login' | 'register'>(initialMode);

  // Registration & Login fields
  const [fullName, setFullName] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');

  // Registration OTP verification state (real Firebase Phone Auth, never simulated)
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [loading, setLoading] = useState(false);
  const confirmationRef = useRef<ConfirmationResult | null>(null);
  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);

  const requireOtpOnRegister = settings.enable_phone_otp;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isFirebaseConfigured) {
      showToast('Firebase credentials missing', 'error', 'Configure .env first');
      return;
    }

    try {
      setLoading(true);
      const auth = requireAuth();
      const { authEmail } = resolveAuthEmail(identifier);
      await signInWithEmailAndPassword(auth, authEmail, password);
      await refreshProfile();
      showToast('Signed in successfully', 'success');
      navigate(from, { replace: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign in failed';
      showToast(
        'Sign in failed',
        'error',
        msg.includes('invalid-credential')
          ? 'Incorrect mobile number or password.'
          : msg
      );
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterStart = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isFirebaseConfigured) {
      showToast('Firebase credentials missing', 'error', 'Configure .env first');
      return;
    }

    try {
      setLoading(true);
      const auth = requireAuth();
      const db = requireDb();

      if (!fullName.trim() || fullName.trim().length < 2) {
        throw new Error('Username / Full Name is required');
      }
      if (!isValidIndianMobile(identifier)) {
        throw new Error('Enter a valid 10-digit Indian mobile number');
      }
      if (password.length < 6) {
        throw new Error('Password must be at least 6 characters');
      }

      const cleanPhone = normalizeIndianPhone(identifier);

      if (!requireOtpOnRegister) {
        // Direct Mobile + Username + Password registration (when OTP is disabled by Owner in Settings)
        const { authEmail } = resolveAuthEmail(cleanPhone);
        const cred = await createUserWithEmailAndPassword(auth, authEmail, password);
        const cleanName = fullName.trim();
        await updateProfile(cred.user, { displayName: cleanName });
        await setDoc(doc(db, 'users', cred.user.uid), {
          full_name: cleanName,
          phone: cleanPhone,
          email: null,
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
        return;
      }

      // Real Firebase SMS OTP step for registration
      if (!recaptchaRef.current) {
        recaptchaRef.current = new RecaptchaVerifier(auth, 'firebase-recaptcha-container', {
          size: 'invisible',
        });
      }

      const confirmation = await signInWithPhoneNumber(
        auth,
        `+91${cleanPhone}`,
        recaptchaRef.current
      );
      confirmationRef.current = confirmation;
      setOtpSent(true);
      showToast(`OTP sent to +91 ${cleanPhone}`, 'success');
    } catch (err) {
      if (recaptchaRef.current) {
        try {
          recaptchaRef.current.clear();
        } catch {
          // Ignore reCAPTCHA cleanup error
        }
        recaptchaRef.current = null;
      }
      const msg = err instanceof Error ? err.message : 'Registration failed';
      showToast(
        'Could not send OTP',
        'error',
        msg.includes('billing-not-enabled') || msg.includes('operation-not-allowed')
          ? 'Firebase SMS OTP requires enabling Phone Auth in Firebase Console (use "Phone numbers for testing" on Spark free tier, or Blaze for live SMS; or disable OTP in Store Settings).'
          : msg.includes('email-already-in-use')
            ? 'This mobile number is already registered. Please sign in.'
            : msg
      );
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtpAndCompleteRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmationRef.current) return;

    try {
      setLoading(true);
      const auth = requireAuth();
      const db = requireDb();

      const cleanPhone = normalizeIndianPhone(identifier);
      const { authEmail } = resolveAuthEmail(cleanPhone);
      const cleanName = fullName.trim();

      const cred = await confirmationRef.current.confirm(otpCode.trim());

      const alreadyLinked = cred.user.providerData.some((p) => p.providerId === 'password');
      if (alreadyLinked) {
        await signOut(auth);
        setOtpSent(false);
        setOtpCode('');
        setMode('login');
        throw new Error('This mobile number is already registered. Please sign in with Phone & Password.');
      }

      const passwordCred = EmailAuthProvider.credential(authEmail, password);
      await linkWithCredential(cred.user, passwordCred);
      await updateProfile(cred.user, { displayName: cleanName });

      await setDoc(doc(db, 'users', cred.user.uid), {
        full_name: cleanName,
        phone: cleanPhone,
        email: null,
        role: 'customer',
        permissions: [],
        preferred_language: 'en',
        is_active: true,
        phone_verified: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });

      await refreshProfile();
      showToast('Mobile verified & account created!', 'success');
      navigate(from, { replace: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'OTP verification failed';
      showToast(
        'Registration verification failed',
        'error',
        msg.includes('email-already-in-use') || msg.includes('credential-already-in-use')
          ? 'This mobile number already has a password account. Please sign in instead.'
          : msg
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-10 space-y-6">
      <div className="text-center">
        <BrandLogo variant="hero" />
        <h1 className="text-2xl font-extrabold text-slate-900 mt-4">
          {mode === 'login' ? 'Sign In' : 'Create Account'}
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          {mode === 'login'
            ? 'Sign in with your Mobile Number & Password'
            : 'Register with Username, Mobile Number, Password & OTP'}
        </p>
      </div>

      <Card className="space-y-4">
        <div id="firebase-recaptcha-container" />

        {mode === 'login' ? (
          <form onSubmit={handleLogin} className="space-y-3">
            <Input
              label="Mobile Number"
              type="text"
              required
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="9876543210"
              leftIcon={<Phone className="w-4 h-4" />}
            />

            <Input
              label="Password"
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              leftIcon={<Lock className="w-4 h-4" />}
            />

            <Button type="submit" className="w-full" loading={loading}>
              Sign In
            </Button>

            <div className="text-center text-xs text-slate-600 pt-2">
              New to Pandian Store?{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setOtpSent(false);
                  setOtpCode('');
                }}
                className="font-bold text-brand-700 hover:underline"
              >
                Create Account
              </button>
            </div>
          </form>
        ) : otpSent && requireOtpOnRegister ? (
          <form onSubmit={handleVerifyOtpAndCompleteRegister} className="space-y-3">
            <div className="rounded-xl bg-brand-50 border border-brand-200 p-3 text-xs text-brand-900">
              Enter the 6-digit OTP sent to <strong>+91 {normalizeIndianPhone(identifier)}</strong> to complete registration for <strong>{fullName}</strong>.
            </div>

            <Input
              label="6-Digit OTP"
              required
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value)}
              placeholder="123456"
              leftIcon={<KeyRound className="w-4 h-4" />}
            />

            <Button type="submit" className="w-full" loading={loading}>
              Verify OTP & Create Account
            </Button>

            <button
              type="button"
              onClick={() => {
                setOtpSent(false);
                setOtpCode('');
              }}
              className="text-xs text-brand-700 font-semibold hover:underline w-full text-center"
            >
              Edit phone number or details
            </button>
          </form>
        ) : (
          <form onSubmit={handleRegisterStart} className="space-y-3">
            <Input
              label="Username / Full Name"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g., Selvamani"
              leftIcon={<User className="w-4 h-4" />}
            />

            <Input
              label="10-Digit Mobile Number"
              type="tel"
              required
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="9876543210"
              leftIcon={<Phone className="w-4 h-4" />}
            />

            <Input
              label="Password"
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              leftIcon={<Lock className="w-4 h-4" />}
            />

            <Button type="submit" className="w-full" loading={loading}>
              {requireOtpOnRegister ? 'Send OTP & Verify Phone' : 'Create Account'}
            </Button>

            <div className="text-center text-xs text-slate-600 pt-2">
              Already registered?{' '}
              <button
                type="button"
                onClick={() => setMode('login')}
                className="font-bold text-brand-700 hover:underline"
              >
                Sign In with Phone & Password
              </button>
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

  const [identifier, setIdentifier] = useState('');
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

      const { authEmail } = resolveAuthEmail(identifier);
      const cred = await signInWithEmailAndPassword(auth, authEmail, password);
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
            <span>Sign in with your Mobile Number & Password</span>
          </div>

          <form onSubmit={handleStaffLogin} className="space-y-3">
            <Input
              label="Mobile Number (or Email)"
              type="text"
              required
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="9876543210"
              leftIcon={<Phone className="w-4 h-4" />}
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
