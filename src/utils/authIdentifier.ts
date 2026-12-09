/**
 * Converts a 10-digit Indian mobile number (or +91 format) into a deterministic
 * Firebase Auth identifier so customers and staff can register & sign in with ONLY
 * their Mobile Number + Name + Password on Firebase Spark Free Plan (zero SMS fees),
 * while still allowing standard email addresses when entered.
 */
export function normalizeIndianPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  return digits;
}

export function isValidIndianMobile(raw: string): boolean {
  const clean = normalizeIndianPhone(raw);
  return /^[6-9]\d{9}$/.test(clean);
}

export function resolveAuthEmail(phoneOrEmail: string): {
  authEmail: string;
  normalizedPhone: string | null;
  isPhoneLogin: boolean;
} {
  const trimmed = phoneOrEmail.trim();
  if (trimmed.includes('@')) {
    return {
      authEmail: trimmed.toLowerCase(),
      normalizedPhone: null,
      isPhoneLogin: false,
    };
  }

  const phone = normalizeIndianPhone(trimmed);
  if (!/^[6-9]\d{9}$/.test(phone)) {
    throw new Error('Enter a valid 10-digit Indian mobile number (or an email address)');
  }

  return {
    authEmail: `91${phone}@phone.pandianstore.app`,
    normalizedPhone: phone,
    isPhoneLogin: true,
  };
}
