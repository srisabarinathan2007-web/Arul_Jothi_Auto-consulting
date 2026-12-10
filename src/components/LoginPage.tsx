import React, { useEffect, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
} from 'firebase/auth';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowRight,
  ArrowUpRight,
  Bike,
  Car,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  FileCheck2,
  KeyRound,
  Mail,
  Phone,
  ShieldCheck,
  Truck,
  User,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import firebaseConfig from '../../firebase-applet-config.json';
import { auth } from '../lib/firebase';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  loginCustomerByVehicleNumber,
} from '../services/rtoService';
import type { VehicleRecord } from '../types/rto';
import { normalizeVehicleNumber } from '../utils/rtoDates';
import { BrandLogo } from './BrandLogo';
import {
  FLEET_REAL_IMAGES,
  FleetShowcase3D,
  type FleetCameraFocus,
} from './FleetShowcase3D';

const ADMIN_USERNAME = 'ARULJOTHIAUTOCONSULTING';
const CONTACT_NAME = 'Sundararajan M';
const CONTACT_PHONE = '7373531010';
const CONTACT_EMAIL = 'aruljothiautoconsulting@gmail.com';

const ROTATING_SERVICE_LINES = [
  'Car, Bike & Heavy Lorry Fitness Certificates (FC)',
  'State & National Permits with Zero Expiry Surprises',
  'Q1–Q4 Quarterly Vehicle Road Tax Ledgers & Receipts',
  'Comprehensive Insurance, RC Transfers & Client Portal',
];

const MARQUEE_ITEMS = [
  'Passenger Cars & Taxis',
  'Two-Wheelers & Motorcycles',
  'Commercial Lorries & Tippers',
  'Fitness Certificate (FC)',
  'National & State Permits',
  'Quarterly Vehicle Tax',
  'Comprehensive Insurance',
  'Sundararajan M · 7373531010',
];

const FLEET_PORTFOLIO: {
  id: 'car' | 'bike' | 'lorry';
  index: string;
  title: string;
  subtitle: string;
  description: string;
  deliverables: string;
}[] = [
  {
    id: 'car',
    index: '01.',
    title: 'Cars & Passenger Vehicles',
    subtitle: 'Private White-Board · Tourist Taxi · Corporate Fleet',
    description:
      'End-to-end registration management, 15-year RC fitness renewal, ownership transfer, hypothecation termination, and timely comprehensive insurance tracking.',
    deliverables: 'FC Renewal · Insurance · Ownership Transfer · Hypothecation',
  },
  {
    id: 'bike',
    index: '02.',
    title: 'Bikes & Two-Wheelers',
    subtitle: 'Commuter Motorcycles · Scooters · Delivery Fleets',
    description:
      'Rapid RTO documentation for two-wheelers including instant third-party and own-damage insurance coverage, RC address updates, and green tax compliance.',
    deliverables: 'Instant Insurance · RC Update · Green Tax · Smart Card RC',
  },
  {
    id: 'lorry',
    index: '03.',
    title: 'Heavy Lorries & Goods Carriers',
    subtitle: 'National Permit · State Goods Carrier · Tippers & Trailers',
    description:
      'Precision compliance for commercial transport fleets—managing annual Fitness Certificates, Q1–Q4 quarterly tax filings, and interstate National Permits.',
    deliverables: 'Annual FC · Q1–Q4 Tax · National Permit · State Permit',
  },
];

const WORKFLOW_STEPS = [
  {
    step: '01.',
    title: 'Fleet & Owner Onboarding',
    detail:
      'Register cars, bikes, and commercial lorries singly or via bulk Excel import with duplicate vehicle safeguards.',
  },
  {
    step: '02.',
    title: 'Live Expiry Surveillance',
    detail:
      'Filter upcoming expiries across Today, Tomorrow, 7 Days, One Month, and This Month for FC, Insurance, and Permits.',
  },
  {
    step: '03.',
    title: 'Quarterly Tax Precision',
    detail:
      'Track Q1–Q4 financial-year tax amounts, GT totals, receipt dates, and balance payments linked to each vehicle.',
  },
  {
    step: '04.',
    title: 'Dedicated Client Access',
    detail:
      'Vehicle owners sign in securely to inspect their personal expiry timeline, service status, and PDF/Excel summaries.',
  },
];

function resolveLoginEmail(
  rawIdentifier: string,
  mode: 'admin' | 'customer'
): string | null {
  const trimmed = rawIdentifier.trim();
  if (!trimmed) return null;
  if (trimmed.includes('@')) {
    return trimmed.toLowerCase();
  }
  if (mode === 'admin' && trimmed.toUpperCase() === ADMIN_USERNAME) {
    return BOOTSTRAP_ADMIN_EMAIL;
  }
  return null;
}

interface LoginPageProps {
  selectedMode: 'admin' | 'customer';
  onModeChange: (mode: 'admin' | 'customer') => void;
  authNotice?: string | null;
  onVehicleLoginSuccess: (vehicle: VehicleRecord) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({
  selectedMode,
  onModeChange,
  authNotice,
  onVehicleLoginSuccess,
}) => {
  const [identifier, setIdentifier] = useState('');
  const [vehicleNumberInput, setVehicleNumberInput] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [showAdminBootstrap, setShowAdminBootstrap] = useState(false);
  const [providerDisabledNotice, setProviderDisabledNotice] = useState(false);
  const [needsVerification, setNeedsVerification] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  // Portfolio & 3D Showcase interactive state
  const [fleetFocus, setFleetFocus] = useState<FleetCameraFocus>('all');
  const [servicePhraseIdx, setServicePhraseIdx] = useState(0);
  const [copiedField, setCopiedField] = useState<'phone' | 'email' | 'inquiry' | null>(
    null
  );
  const [inquiryVehicle, setInquiryVehicle] = useState<'Car' | 'Bike' | 'Lorry'>(
    'Lorry'
  );
  const [inquiryService, setInquiryService] = useState(
    'Fitness Certificate (FC)'
  );
  const [inquiryRegNo, setInquiryRegNo] = useState('');

  const identifierInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setServicePhraseIdx((prev) => (prev + 1) % ROTATING_SERVICE_LINES.length);
    }, 3400);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setTimeout(() => {
      setResendCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [resendCooldown]);

  const copyText = async (
    value: string,
    field: 'phone' | 'email' | 'inquiry'
  ) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      window.setTimeout(() => setCopiedField(null), 2200);
    } catch {
      // Fallback ignored if clipboard permissions restricted
    }
  };

  const focusVehicleAndScroll = (vehicle: FleetCameraFocus) => {
    setFleetFocus(vehicle);
    const el = document.getElementById('fleet-3d');
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const jumpToLogin = () => {
    const el = document.getElementById('portal-login');
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.setTimeout(() => {
      identifierInputRef.current?.focus();
    }, 350);
  };

  const handleVehiclePortalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setShowAdminBootstrap(false);
    setProviderDisabledNotice(false);

    const normalized = normalizeVehicleNumber(vehicleNumberInput);
    if (normalized.length < 4) {
      setErrorMsg(
        'Please enter a valid vehicle registration number (e.g. TN38CR4501).'
      );
      return;
    }

    setLoading(true);
    try {
      const vehicle = await loginCustomerByVehicleNumber(normalized);
      onVehicleLoginSuccess(vehicle);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to locate this vehicle number in our RTO registry.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleAdminActivate = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    const resolvedEmail = resolveLoginEmail(identifier, 'admin');
    if (!resolvedEmail || resolvedEmail !== BOOTSTRAP_ADMIN_EMAIL) {
      setErrorMsg(
        `Enter admin username ${ADMIN_USERNAME} or ${BOOTSTRAP_ADMIN_EMAIL} to initialize.`
      );
      return;
    }
    if (password.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }
    setLoading(true);
    try {
      const cred = await createUserWithEmailAndPassword(
        auth,
        resolvedEmail,
        password
      );
      await sendEmailVerification(cred.user);
      setShowAdminBootstrap(false);
      setNeedsVerification(true);
      setResendCooldown(60);
      setInfoMsg(
        `Admin account initialized for ${ADMIN_USERNAME}. A verification link was sent to ${resolvedEmail} — open it (check Inbox & Spam) and then sign in.`
      );
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed') {
        setProviderDisabledNotice(true);
        setErrorMsg(
          'Email/Password authentication must be enabled in Firebase Console before creating the admin login.'
        );
      } else if (code === 'auth/email-already-in-use') {
        setShowAdminBootstrap(false);
        setErrorMsg(
          'This admin account already exists. Please enter the correct password or use "Forgot password?".'
        );
      } else if (code === 'auth/too-many-requests') {
        setErrorMsg(
          'Too many requests were sent in a short time. Please wait 2–3 minutes before trying again, and check Inbox/Spam for an existing verification link.'
        );
      } else {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Unable to initialize admin account.'
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerification = async () => {
    if (resendCooldown > 0) return;
    setErrorMsg(null);
    setInfoMsg(null);

    const resolvedEmail = resolveLoginEmail(identifier, selectedMode);
    if (!resolvedEmail || !password) {
      setErrorMsg(
        'Enter your username/email and password above first, then click Resend Verification Link.'
      );
      return;
    }

    setLoading(true);
    try {
      const cred = await signInWithEmailAndPassword(
        auth,
        resolvedEmail,
        password
      );
      await cred.user.reload();
      if (cred.user.emailVerified) {
        setNeedsVerification(false);
        setInfoMsg('Email verified! Loading your portal...');
        return;
      }
      await sendEmailVerification(cred.user);
      setResendCooldown(60);
      setInfoMsg(
        `A fresh verification link was sent to ${resolvedEmail}. Please check your Inbox and Spam folder, click the link, then sign in.`
      );
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/too-many-requests') {
        setResendCooldown(60);
        setErrorMsg(
          `Firebase temporarily paused emails due to repeated requests. Wait 2–3 minutes or check Inbox & Spam in ${resolvedEmail} for the verification link already sent.`
        );
      } else {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Could not resend verification email right now.'
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const handleCredentialSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setShowAdminBootstrap(false);
    setProviderDisabledNotice(false);

    const trimmedId = identifier.trim();
    if (!trimmedId || !password) {
      setErrorMsg('Please enter both your username/email and password.');
      return;
    }

    const resolvedEmail = resolveLoginEmail(trimmedId, selectedMode);
    if (!resolvedEmail) {
      setErrorMsg(
        selectedMode === 'admin'
          ? `Enter admin username (${ADMIN_USERNAME}) or registered admin email.`
          : 'Please enter your registered email address to sign in with password, or use Google Sign-In below.'
      );
      return;
    }

    setLoading(true);
    try {
      const cred = await signInWithEmailAndPassword(
        auth,
        resolvedEmail,
        password
      );
      await cred.user.reload();
      if (!cred.user.emailVerified) {
        setNeedsVerification(true);
      } else {
        setNeedsVerification(false);
      }
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/too-many-requests') {
        setNeedsVerification(true);
        setErrorMsg(
          `Too many sign-in or verification requests were sent. Wait 2–3 minutes before retrying, and open the verification link already sent to ${resolvedEmail} (check Inbox & Spam).`
        );
      } else if (code === 'auth/operation-not-allowed') {
        setProviderDisabledNotice(true);
        setErrorMsg(
          'Email/Password sign-in is not yet enabled in your Firebase project.'
        );
      } else if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found'
      ) {
        if (resolvedEmail === BOOTSTRAP_ADMIN_EMAIL) {
          setShowAdminBootstrap(true);
          setErrorMsg(
            'Admin credentials were not matched or this admin account has not been initialized in Firebase Authentication yet.'
          );
        } else {
          setErrorMsg(
            'Invalid username/email or password. Please verify and try again.'
          );
        }
      } else {
        setErrorMsg(
          err instanceof Error ? err.message : 'Authentication failed.'
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    const resolved = resolveLoginEmail(resetEmail, selectedMode);
    if (!resolved) {
      setErrorMsg(
        selectedMode === 'admin'
          ? `Enter a valid email or admin username (${ADMIN_USERNAME}).`
          : 'Please enter a valid registered email address.'
      );
      return;
    }
    setLoading(true);
    try {
      await sendPasswordResetEmail(auth, resolved);
      setInfoMsg(
        `If an account exists for ${resolved}, a password reset link has been sent.`
      );
      setForgotMode(false);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/too-many-requests') {
        setErrorMsg(
          'Too many password reset requests were made. Please wait a few minutes and check your inbox.'
        );
      } else {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Failed to send password reset email.'
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const formattedInquiryText = `Hello ${CONTACT_NAME} (ARUL JOTHI AUTO CONSULTING), I need RTO assistance for a ${inquiryVehicle}${
    inquiryRegNo.trim() ? ` (${inquiryRegNo.trim().toUpperCase()})` : ''
  } regarding ${inquiryService}.`;

  return (
    <div id="top" className="min-h-screen bg-[#071022] text-white">
      {/* Sticky Top Bar (Strict 3-Zone Contract) */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#081123]/95">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display text-sm sm:text-base font-extrabold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            ARUL JOTHI AUTO CONSULTING
          </a>

          <nav
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300"
            aria-label="Primary portfolio navigation"
          >
            <a
              href="#fleet-3d"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Real Fleet
            </a>
            <a
              href="#services"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Services
            </a>
            <a
              href="#workflow"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Workflow
            </a>
            <a
              href="#contact"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Contact
            </a>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={jumpToLogin}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Portal Sign In
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Above-the-Fold Hero: Interactive 3D Car, Bike & Lorry Showcase + Portal Login */}
      <section
        id="fleet-3d"
        className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-8 pb-14 lg:pt-10 lg:pb-16"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          {/* Left 7 Columns: Kinetic Typography + 3D Car, Bike & Lorry Stage */}
          <div className="lg:col-span-7 flex flex-col justify-between gap-5">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-4"
            >
              <BrandLogo variant="dark" />

              <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.7rem] font-extrabold tracking-tight leading-[1.12] text-white [text-wrap:balance]">
                Complete RTO Fleet &amp;{' '}
                <span className="animate-text-shine">
                  Quarterly Tax Consulting
                </span>
              </h1>

              {/* Animated Rotating Service Headline */}
              <div className="h-7 overflow-hidden relative flex items-center">
                <AnimatePresence mode="wait">
                  <motion.p
                    key={servicePhraseIdx}
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -14 }}
                    transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
                    className="text-sm sm:text-base font-medium text-blue-300 truncate"
                  >
                    {ROTATING_SERVICE_LINES[servicePhraseIdx]}
                  </motion.p>
                </AnimatePresence>
              </div>
            </motion.div>

            {/* Live 3D Animated Car, Bike & Lorry Scene */}
            <motion.div
              initial={{ opacity: 0, scale: 0.985 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.65, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
              className="flex-1 min-h-[430px] sm:min-h-[480px]"
            >
              <FleetShowcase3D
                focus={fleetFocus}
                onFocusChange={setFleetFocus}
              />
            </motion.div>

            {/* Unboxed Metadata Bar */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.16 }}
              className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs text-slate-300 border-t border-white/10"
            >
              <div className="flex flex-wrap items-center gap-2 pt-3">
                <span className="font-semibold text-white">Car</span>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-amber-300">Bike</span>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-blue-300">Lorry</span>
                <span aria-hidden="true">·</span>
                <span>FC, Insurance, Permits &amp; Q1–Q4 Tax</span>
              </div>
              <div className="pt-3 flex items-center gap-2 tabular-nums">
                <span className="text-slate-400">Consultant:</span>
                <span className="font-semibold text-white">{CONTACT_NAME}</span>
                <span aria-hidden="true">·</span>
                <a
                  href={`tel:+91${CONTACT_PHONE}`}
                  className="font-semibold text-blue-400 hover:text-blue-300 transition-colors"
                >
                  {CONTACT_PHONE}
                </a>
              </div>
            </motion.div>
          </div>

          {/* Right 5 Columns: Secure Portal Sign-In Card */}
          <motion.div
            id="portal-login"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-5 flex flex-col justify-between rounded-2xl bg-white text-slate-900 p-6 sm:p-8 shadow-2xl border border-slate-200"
          >
            <div className="space-y-6">
              <div className="space-y-1.5">
                <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900">
                  {forgotMode
                    ? 'Reset Account Password'
                    : selectedMode === 'admin'
                    ? 'Administrator Sign In'
                    : 'Customer Portal Sign In'}
                </h2>
                <p className="text-sm text-slate-500">
                  {forgotMode
                    ? 'Enter your registered email or admin username to receive a reset link.'
                    : selectedMode === 'admin'
                    ? 'Access fleet records, expiry alerts, tax ledgers, and reports.'
                    : 'Enter your registered vehicle number to view expiry dates, tax details, and service updates.'}
                </p>
              </div>

              {/* Two Separate Login Modes */}
              {!forgotMode && (
                <div
                  className="grid grid-cols-2 p-1 rounded-xl bg-slate-100 border border-slate-200"
                  role="tablist"
                  aria-label="Login mode"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={selectedMode === 'admin'}
                    onClick={() => {
                      onModeChange('admin');
                      setErrorMsg(null);
                      setInfoMsg(null);
                      setShowAdminBootstrap(false);
                      setProviderDisabledNotice(false);
                    }}
                    className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-sm font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                      selectedMode === 'admin'
                        ? 'bg-[#0B162C] text-white shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <ShieldCheck className="h-4 w-4 shrink-0" />
                    Admin Login
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={selectedMode === 'customer'}
                    onClick={() => {
                      onModeChange('customer');
                      setForgotMode(false);
                      setErrorMsg(null);
                      setInfoMsg(null);
                      setShowAdminBootstrap(false);
                      setProviderDisabledNotice(false);
                      setNeedsVerification(false);
                    }}
                    className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-sm font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                      selectedMode === 'customer'
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <UserCheck className="h-4 w-4 shrink-0" />
                    Customer Login
                  </button>
                </div>
              )}

              {(authNotice || needsVerification) && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 space-y-2.5">
                  <div className="flex items-start gap-2.5">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
                    <span>
                      {authNotice ||
                        'Your email address must be verified using the link sent to your inbox (or Spam folder) before opening the portal.'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleResendVerification}
                    disabled={loading || resendCooldown > 0}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    {resendCooldown > 0
                      ? `Resend Verification Link (${resendCooldown}s)`
                      : 'Resend Verification Link'}
                  </button>
                </div>
              )}

              {errorMsg && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800 space-y-2.5">
                  <div className="flex items-start gap-2.5">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
                    <span>{errorMsg}</span>
                  </div>

                  {providerDisabledNotice && (
                    <div className="rounded-lg bg-white border border-red-200 p-3 text-slate-700 space-y-1.5">
                      <div className="font-semibold text-slate-900">
                        Enable Email/Password in Firebase Console:
                      </div>
                      <ol className="list-decimal list-inside space-y-1 text-[11px] text-slate-600">
                        <li>
                          Open{' '}
                          <a
                            href={`https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/providers`}
                            target="_blank"
                            rel="noreferrer"
                            className="font-semibold text-blue-600 underline"
                          >
                            Firebase Authentication Sign-in Methods
                          </a>
                        </li>
                        <li>Select Email/Password, enable it, and click Save.</li>
                        <li>
                          Return here and sign in with your admin username and
                          password.
                        </li>
                      </ol>
                    </div>
                  )}

                  {showAdminBootstrap && (
                    <button
                      type="button"
                      onClick={handleAdminActivate}
                      disabled={loading}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B162C] px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer disabled:opacity-60"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      First-Time Setup: Initialize Admin Account
                    </button>
                  )}
                </div>
              )}

              {infoMsg && (
                <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
                  <span>{infoMsg}</span>
                </div>
              )}

              {forgotMode ? (
                <form onSubmit={handlePasswordReset} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      {selectedMode === 'admin'
                        ? 'Admin Username or Email'
                        : 'Registered Email Address'}
                    </label>
                    <input
                      type="text"
                      required
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      placeholder={
                        selectedMode === 'admin'
                          ? ADMIN_USERNAME
                          : 'name@example.com'
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>

                  <div className="flex items-center gap-3 pt-1">
                    <button
                      type="submit"
                      disabled={loading}
                      className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 transition-colors cursor-pointer disabled:opacity-60"
                    >
                      <KeyRound className="h-4 w-4" />
                      {loading ? 'Sending...' : 'Send Reset Link'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setForgotMode(false);
                        setErrorMsg(null);
                      }}
                      className="px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Back
                    </button>
                  </div>
                </form>
              ) : selectedMode === 'customer' ? (
                <form onSubmit={handleVehiclePortalSubmit} className="space-y-4">
                  <div>
                    <label
                      htmlFor="customer-vehicle-number"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Vehicle Number
                    </label>
                    <div className="relative">
                      <Car className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="customer-vehicle-number"
                        ref={identifierInputRef}
                        type="text"
                        required
                        value={vehicleNumberInput}
                        onChange={(e) =>
                          setVehicleNumberInput(
                            e.target.value.toUpperCase().replace(/[^A-Z0-9\-]/g, '')
                          )
                        }
                        placeholder="e.g. TN38CR4501"
                        autoComplete="off"
                        className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 py-2.5 text-sm font-mono font-semibold uppercase tracking-wider text-slate-900 placeholder:text-slate-400 placeholder:font-sans placeholder:font-normal placeholder:tracking-normal focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      />
                    </div>
                    <p className="mt-1.5 text-[11px] text-slate-500">
                      Enter your registration number without spaces to view FC, Insurance, Permit, and Quarterly Tax records.
                    </p>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <span>
                      {loading
                        ? 'Checking Vehicle Record...'
                        : 'Access Customer Portal'}
                    </span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </form>
              ) : (
                <form onSubmit={handleCredentialSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Admin Username or Email
                    </label>
                    <input
                      ref={identifierInputRef}
                      type="text"
                      required
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder={ADMIN_USERNAME}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-semibold text-slate-700">
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setForgotMode(true);
                          setErrorMsg(null);
                        }}
                        className="text-xs font-medium text-blue-600 hover:text-blue-700 cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter your password"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                        aria-label={
                          showPassword ? 'Hide password' : 'Show password'
                        }
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white bg-[#0B162C] hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <span>
                      {loading ? 'Authenticating...' : 'Sign In to Admin Portal'}
                    </span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </form>
              )}
            </div>

            {/* Direct Contact Summary Inside Login Rail */}
            <div className="mt-7 pt-5 border-t border-slate-200 space-y-2 text-xs">
              <div className="font-semibold text-slate-900">
                Direct Consulting Desk
              </div>
              <div className="text-slate-600">
                <span className="font-semibold text-slate-800">
                  {CONTACT_NAME}
                </span>{' '}
                <span aria-hidden="true">·</span>{' '}
                <a
                  href={`tel:+91${CONTACT_PHONE}`}
                  className="font-mono font-semibold text-blue-600 hover:underline tabular-nums"
                >
                  {CONTACT_PHONE}
                </a>
              </div>
              <a
                href={`mailto:${CONTACT_EMAIL}`}
                className="inline-block text-slate-600 hover:text-blue-600 transition-colors"
              >
                {CONTACT_EMAIL}
              </a>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Continuous Animated Service Marquee Divider */}
      <div className="border-y border-white/10 bg-[#0B162C] py-3.5 overflow-hidden">
        <div className="animate-marquee flex items-center gap-8 text-xs sm:text-sm font-medium text-slate-300">
          {[...MARQUEE_ITEMS, ...MARQUEE_ITEMS].map((item, idx) => (
            <div
              key={`${item}-${idx}`}
              className="flex items-center gap-8 whitespace-nowrap"
            >
              <span>{item}</span>
              <span className="text-blue-500" aria-hidden="true">
                ·
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Portfolio Services Section (Light Editorial Contrast Surface) */}
      <section id="services" className="bg-slate-50 text-slate-900 py-16 lg:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-12">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            className="max-w-3xl space-y-3"
          >
            <p className="text-xs font-semibold text-blue-600">
              Fleet Portfolio &amp; RTO Specialization
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 [text-wrap:balance]">
              Dedicated Compliance for Cars, Bikes &amp; Commercial Lorries
            </h2>
            <p className="text-base text-slate-600 leading-relaxed">
              Select any vehicle class below to inspect its live animated showcase
              and explore our managed RTO documentation scope.
            </p>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {FLEET_PORTFOLIO.map((item, index) => {
              const Icon =
                item.id === 'car'
                  ? Car
                  : item.id === 'bike'
                  ? Bike
                  : Truck;
              const isFocused = fleetFocus === item.id;
              const vehicleImg = FLEET_REAL_IMAGES[item.id];
              return (
                <motion.article
                  key={item.id}
                  initial={{ opacity: 0, y: 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{
                    duration: 0.45,
                    delay: index * 0.08,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  whileHover={{ y: -4 }}
                  className={`group rounded-2xl bg-white overflow-hidden border transition-colors flex flex-col justify-between ${
                    isFocused
                      ? 'border-blue-600 shadow-lg'
                      : 'border-slate-200 shadow-sm hover:border-blue-300'
                  }`}
                >
                  <div>
                    {/* Real 4:3 Photorealistic Vehicle Frame */}
                    <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#081123]">
                      <img
                        src={vehicleImg.src}
                        alt={vehicleImg.alt}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover object-center transition-transform duration-500 ease-out group-hover:scale-105"
                      />
                      <div
                        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#081123]/75 via-transparent to-transparent"
                        aria-hidden="true"
                      />
                      <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between text-white">
                        <span className="font-mono text-xs font-bold text-blue-300 tabular-nums">
                          {item.index}
                        </span>
                        <Icon className="h-4 w-4 text-slate-200" />
                      </div>
                    </div>

                    <div className="p-6 space-y-3">
                      <div className="space-y-1">
                        <h3 className="font-display text-xl font-bold text-slate-900">
                          {item.title}
                        </h3>
                        <div className="text-xs font-medium text-slate-500">
                          {item.subtitle}
                        </div>
                      </div>

                      <p className="text-sm text-slate-600 leading-relaxed">
                        {item.description}
                      </p>
                    </div>
                  </div>

                  <div className="px-6 pb-6 pt-4 border-t border-slate-100 space-y-4">
                    <div className="text-xs font-medium text-slate-500">
                      {item.deliverables}
                    </div>
                    <button
                      type="button"
                      onClick={() => focusVehicleAndScroll(item.id)}
                      className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-600 hover:text-blue-700 transition-colors cursor-pointer"
                    >
                      View in Animated Stage
                      <ArrowUpRight className="h-4 w-4" />
                    </button>
                  </div>
                </motion.article>
              );
            })}
          </div>
        </div>
      </section>

      {/* Consulting Workflow & Proof Strip */}
      <section
        id="workflow"
        className="bg-white text-slate-900 border-t border-slate-200 py-16 lg:py-20"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.5 }}
              className="max-w-2xl space-y-2.5"
            >
              <p className="text-xs font-semibold text-blue-600">
                How ARUL JOTHI AUTO CONSULTING Works
              </p>
              <h2 className="font-display text-3xl font-extrabold tracking-tight text-slate-900 [text-wrap:balance]">
                Zero Missed Renewals Across Your Entire Fleet
              </h2>
            </motion.div>

            <div className="flex flex-wrap items-center gap-6 text-sm text-slate-600 tabular-nums">
              <div>
                <div className="font-display text-2xl font-extrabold text-[#0B162C]">
                  4 Core Docs
                </div>
                <div className="text-xs text-slate-500">
                  FC · Insurance · Permit · NP
                </div>
              </div>
              <div className="h-8 w-px bg-slate-200" aria-hidden="true" />
              <div>
                <div className="font-display text-2xl font-extrabold text-[#0B162C]">
                  Q1 – Q4
                </div>
                <div className="text-xs text-slate-500">
                  Full Financial Year Tax
                </div>
              </div>
              <div className="h-8 w-px bg-slate-200" aria-hidden="true" />
              <div>
                <div className="font-display text-2xl font-extrabold text-[#0B162C]">
                  100% Digital
                </div>
                <div className="text-xs text-slate-500">
                  PDF &amp; Excel Reports
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {WORKFLOW_STEPS.map((item, idx) => (
              <motion.div
                key={item.step}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.42, delay: idx * 0.08 }}
                className="rounded-2xl border border-slate-200 bg-slate-50/70 p-6 space-y-3"
              >
                <div className="font-mono text-sm font-bold text-blue-600 tabular-nums">
                  {item.step}
                </div>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  {item.title}
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {item.detail}
                </p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Dedicated Contact & Consultation Section */}
      <section
        id="contact"
        className="bg-[#081123] text-white border-t border-white/10 py-16 lg:py-20"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            {/* Contact Information Showcase */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.5 }}
              className="lg:col-span-6 space-y-6"
            >
              <div className="space-y-2.5">
                <p className="text-xs font-semibold text-blue-400">
                  Contact Information
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-white [text-wrap:balance]">
                  Speak Directly with Our Principal Auto Consultant
                </h2>
                <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-xl">
                  For vehicle fitness renewals, quarterly road tax payments,
                  permit endorsements, or new customer portal activation, reach
                  out anytime.
                </p>
              </div>

              <div className="space-y-4 pt-2">
                {/* Consultant Name */}
                <div className="rounded-2xl border border-white/10 bg-[#0B162C] p-5 flex items-center gap-4">
                  <div className="h-11 w-11 rounded-xl bg-blue-600/20 border border-blue-400/30 text-blue-300 flex items-center justify-center shrink-0">
                    <User className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-xs text-slate-400">
                      Principal Consultant
                    </div>
                    <div className="font-display text-lg font-bold text-white">
                      {CONTACT_NAME}
                    </div>
                    <div className="text-xs text-slate-300">
                      ARUL JOTHI AUTO CONSULTING · RTO &amp; Tax Advisory
                    </div>
                  </div>
                </div>

                {/* Mobile Number */}
                <div className="rounded-2xl border border-white/10 bg-[#0B162C] p-5 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className="h-11 w-11 rounded-xl bg-blue-600/20 border border-blue-400/30 text-blue-300 flex items-center justify-center shrink-0">
                      <Phone className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="text-xs text-slate-400">
                        Direct Mobile Number
                      </div>
                      <a
                        href={`tel:+91${CONTACT_PHONE}`}
                        className="font-mono text-lg font-bold text-white hover:text-blue-300 transition-colors tabular-nums"
                      >
                        {CONTACT_PHONE}
                      </a>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => copyText(CONTACT_PHONE, 'phone')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10 transition-colors cursor-pointer"
                    >
                      {copiedField === 'phone' ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Copy
                        </>
                      )}
                    </button>
                    <a
                      href={`tel:+91${CONTACT_PHONE}`}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-500 transition-colors"
                    >
                      Call Now
                    </a>
                  </div>
                </div>

                {/* Email Address */}
                <div className="rounded-2xl border border-white/10 bg-[#0B162C] p-5 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="h-11 w-11 rounded-xl bg-blue-600/20 border border-blue-400/30 text-blue-300 flex items-center justify-center shrink-0">
                      <Mail className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs text-slate-400">
                        Official Consulting Email
                      </div>
                      <a
                        href={`mailto:${CONTACT_EMAIL}`}
                        className="block text-sm sm:text-base font-semibold text-white hover:text-blue-300 transition-colors truncate"
                      >
                        {CONTACT_EMAIL}
                      </a>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => copyText(CONTACT_EMAIL, 'email')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10 transition-colors cursor-pointer"
                    >
                      {copiedField === 'email' ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Copy
                        </>
                      )}
                    </button>
                    <a
                      href={`mailto:${CONTACT_EMAIL}`}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-white text-[#081123] px-3.5 py-2 text-xs font-semibold hover:bg-slate-200 transition-colors"
                    >
                      Send Email
                    </a>
                  </div>
                </div>
              </div>
            </motion.div>

            {/* Interactive Quick RTO Inquiry Composer */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.5, delay: 0.1 }}
              className="lg:col-span-6 rounded-2xl border border-white/10 bg-[#0B162C] p-6 sm:p-8 space-y-5"
            >
              <div className="flex items-center gap-3">
                <FileCheck2 className="h-5 w-5 text-blue-400" />
                <div>
                  <h3 className="font-display text-lg font-bold text-white">
                    Quick RTO Service Inquiry
                  </h3>
                  <p className="text-xs text-slate-400">
                    Prepare a service request directly for {CONTACT_NAME}
                  </p>
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-2">
                    Vehicle Category
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['Car', 'Bike', 'Lorry'] as const).map((type) => (
                      <button
                        key={type}
                        type="button"
                        onClick={() => setInquiryVehicle(type)}
                        className={`py-2 px-3 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                          inquiryVehicle === type
                            ? 'bg-blue-600 border-blue-500 text-white'
                            : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        {type}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    RTO Service Needed
                  </label>
                  <select
                    value={inquiryService}
                    onChange={(e) => setInquiryService(e.target.value)}
                    className="w-full rounded-xl border border-white/15 bg-[#071022] px-3.5 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none"
                  >
                    <option value="Fitness Certificate (FC)">
                      Fitness Certificate (FC)
                    </option>
                    <option value="Quarterly Vehicle Road Tax">
                      Quarterly Vehicle Road Tax
                    </option>
                    <option value="Insurance Renewal">Insurance Renewal</option>
                    <option value="State / National Permit">
                      State / National Permit
                    </option>
                    <option value="Ownership Transfer / RC Update">
                      Ownership Transfer / RC Update
                    </option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Vehicle Registration Number (Optional)
                  </label>
                  <input
                    type="text"
                    value={inquiryRegNo}
                    onChange={(e) => setInquiryRegNo(e.target.value)}
                    placeholder="e.g. TN 39 AB 4567"
                    className="w-full rounded-xl border border-white/15 bg-[#071022] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 uppercase focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div className="rounded-xl border border-white/10 bg-[#071022] p-3.5 text-xs text-slate-300 leading-relaxed">
                  {formattedInquiryText}
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <a
                    href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(
                      `RTO Inquiry - ${inquiryVehicle} - ${inquiryService}`
                    )}&body=${encodeURIComponent(formattedInquiryText)}`}
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 transition-colors whitespace-nowrap"
                  >
                    <Mail className="h-4 w-4" />
                    Email {CONTACT_NAME}
                  </a>
                  <button
                    type="button"
                    onClick={() => copyText(formattedInquiryText, 'inquiry')}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-semibold text-slate-200 hover:bg-white/10 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {copiedField === 'inquiry' ? (
                      <>
                        <Check className="h-4 w-4 text-emerald-400" />
                        Message Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4" />
                        Copy Summary
                      </>
                    )}
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Minimal Copyright & Contact Footer */}
      <footer className="bg-[#050b18] border-t border-white/10 py-6 text-xs text-slate-400">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div>
            ARUL JOTHI AUTO CONSULTING · RTO Services &amp; Vehicle Management
          </div>
          <div className="flex flex-wrap items-center gap-3 tabular-nums">
            <span>{CONTACT_NAME}</span>
            <span aria-hidden="true">·</span>
            <a
              href={`tel:+91${CONTACT_PHONE}`}
              className="hover:text-white transition-colors"
            >
              {CONTACT_PHONE}
            </a>
            <span aria-hidden="true">·</span>
            <a
              href={`mailto:${CONTACT_EMAIL}`}
              className="hover:text-white transition-colors"
            >
              {CONTACT_EMAIL}
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
};
