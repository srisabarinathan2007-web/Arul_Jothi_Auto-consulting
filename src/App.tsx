/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { auth } from './lib/firebase';
import {
  ensureUserProfile,
  loginCustomerByVehicleNumber,
} from './services/rtoService';
import type {
  CustomerVehicleSession,
  ToastMessage,
  UserProfile,
  VehicleRecord,
} from './types/rto';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginPage } from './components/LoginPage';
import { AdminDashboard } from './components/admin/AdminDashboard';
import { CustomerPortal } from './components/customer/CustomerPortal';

const CUSTOMER_SESSION_STORAGE_KEY = 'aj_customer_vehicle_session';

function buildVehiclePortalProfile(vehicle: VehicleRecord): UserProfile {
  return {
    uid: `veh_portal_${vehicle.id}`,
    email: vehicle.customerEmail || '',
    name: vehicle.ownerName,
    phone: vehicle.phoneNumber,
    username: vehicle.vehicleNumber,
    role: 'customer',
    canEditOwn: false,
    status: 'active',
  };
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [vehicleSession, setVehicleSession] =
    useState<CustomerVehicleSession | null>(null);
  const [loginMode, setLoginMode] = useState<'admin' | 'customer'>('admin');
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback(
    (type: 'success' | 'error' | 'info', title: string, detail?: string) => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev, { id, type, title, detail }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    []
  );

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!firebaseUser) {
        try {
          const rawSaved = window.localStorage.getItem(
            CUSTOMER_SESSION_STORAGE_KEY
          );
          if (rawSaved) {
            const parsed = JSON.parse(rawSaved) as CustomerVehicleSession;
            if (parsed?.vehicleNumber) {
              const vehicle = await loginCustomerByVehicleNumber(
                parsed.vehicleNumber
              );
              setVehicleSession({
                vehicleId: vehicle.id,
                vehicleNumber: vehicle.vehicleNumber,
              });
              setProfile(buildVehiclePortalProfile(vehicle));
              setAuthNotice(null);
              setAuthReady(true);
              return;
            }
          }
        } catch {
          try {
            window.localStorage.removeItem(CUSTOMER_SESSION_STORAGE_KEY);
          } catch {
            // Ignore storage clear errors
          }
        }
        setVehicleSession(null);
        setProfile(null);
        setAuthReady(true);
        return;
      }

      if (!firebaseUser.emailVerified) {
        setAuthNotice(
          `Please verify your email address (${firebaseUser.email}) using the verification link in your inbox (or Spam folder) before accessing the portal.`
        );
        await signOut(auth);
        setVehicleSession(null);
        setProfile(null);
        setAuthReady(true);
        return;
      }

      try {
        const userProf = await ensureUserProfile(firebaseUser);
        setVehicleSession(null);
        setAuthNotice(null);
        setProfile(userProf);
      } catch (err) {
        setAuthNotice(
          err instanceof Error
            ? err.message
            : 'Unable to load account profile. Please try again.'
        );
        setProfile(null);
      } finally {
        setAuthReady(true);
      }
    });

    return () => unsubscribe();
  }, []);

  const handleVehiclePortalLogin = (vehicle: VehicleRecord) => {
    const session: CustomerVehicleSession = {
      vehicleId: vehicle.id,
      vehicleNumber: vehicle.vehicleNumber,
    };
    try {
      window.localStorage.setItem(
        CUSTOMER_SESSION_STORAGE_KEY,
        JSON.stringify(session)
      );
    } catch {
      // Ignore storage persistence errors
    }
    setAuthNotice(null);
    setVehicleSession(session);
    setProfile(buildVehiclePortalProfile(vehicle));
  };

  const handleLogout = async () => {
    try {
      window.localStorage.removeItem(CUSTOMER_SESSION_STORAGE_KEY);
    } catch {
      // Ignore storage clear errors
    }
    if (auth.currentUser) {
      await signOut(auth);
    }
    setVehicleSession(null);
    setProfile(null);
    pushToast('info', 'Signed Out', 'Your session has been closed securely.');
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#081123] flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="h-9 w-9 rounded-full border-2 border-blue-500 border-t-transparent animate-spin mx-auto" />
          <div className="text-xs font-medium text-slate-300 tracking-wide">
            Initializing ARUL JOTHI AUTO CONSULTING...
          </div>
        </div>
      </div>
    );
  }

  return (
    <ErrorBoundary>
      {!profile ? (
        <LoginPage
          selectedMode={loginMode}
          onModeChange={setLoginMode}
          authNotice={authNotice}
          onVehicleLoginSuccess={handleVehiclePortalLogin}
        />
      ) : profile.role === 'admin' ? (
        <AdminDashboard
          profile={profile}
          onLogout={handleLogout}
          onToast={pushToast}
        />
      ) : (
        <CustomerPortal
          profile={profile}
          vehicleSession={vehicleSession}
          onProfileUpdated={setProfile}
          onLogout={handleLogout}
          onToast={pushToast}
        />
      )}

      {/* Toast Notifications */}
      {toasts.length > 0 && (
        <div
          className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none"
          aria-live="polite"
        >
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`pointer-events-auto flex items-start gap-3 rounded-xl border p-3.5 shadow-lg bg-white ${
                t.type === 'success'
                  ? 'border-emerald-200'
                  : t.type === 'error'
                  ? 'border-red-200'
                  : 'border-slate-200'
              }`}
            >
              {t.type === 'success' && (
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
              )}
              {t.type === 'error' && (
                <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
              )}
              {t.type === 'info' && (
                <Info className="h-4 w-4 text-blue-600 shrink-0 mt-0.5" />
              )}
              <div className="flex-1 min-w-0">
                <div className="text-xs font-semibold text-slate-900">
                  {t.title}
                </div>
                {t.detail && (
                  <div className="text-xs text-slate-600 mt-0.5">{t.detail}</div>
                )}
              </div>
              <button
                type="button"
                onClick={() =>
                  setToasts((prev) => prev.filter((item) => item.id !== t.id))
                }
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </ErrorBoundary>
  );
}
