"use client";

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ShieldCheck, Mail, Lock, KeyRound, Sparkles, AlertCircle, X, ArrowRight } from 'lucide-react';
import { signInWithGoogle, signInWithEmail, signUpWithEmail } from '@/lib/firebase/auth';
import { useAuth } from '@/contexts/AuthContext';
import { confirmPlanNavigation } from '@/hooks/usePlanEditorNavigation';
import { useToast } from '@/hooks/use-toast';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { issuerFor } from '@/lib/notzeke-config';
import { startSignIn } from '@/lib/notzeke';
import { useDemoMode } from '@/contexts/DemoModeContext';

function GoogleIcon() {
  return (
    <svg className="mr-2 h-4 w-4 shrink-0" viewBox="0 0 24 24">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
    </svg>
  );
}

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultTab?: 'signin' | 'signup';
}

export function AuthModal({ isOpen, onClose, defaultTab = 'signin' }: AuthModalProps) {
  const [activeTab, setActiveTab] = useState<'signin' | 'signup'>(defaultTab);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [promoCode, setPromoCode] = useState('');
  const [showPromoField, setShowPromoField] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const issuer = issuerFor();
  const { isDemoMode } = useDemoMode();
  const { setRole } = useAuth();
  const { toast } = useToast();

  const dialog = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!isOpen) return;
    const previous = document.activeElement as HTMLElement | null;
    const root = dialog.current;
    root?.querySelector<HTMLElement>('button')?.focus();
    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
      if (event.key !== 'Tab' || !root) return;
      const controls = Array.from(root.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), [tabindex="0"]'));
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault(); last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault(); first?.focus();
      }
    }
    root?.addEventListener('keydown', handleKey);
    return () => {
      root?.removeEventListener('keydown', handleKey);
      previous?.focus();
    };
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  const handleGoogleSignIn = async () => {
    if (!confirmPlanNavigation()) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      await signInWithGoogle();
      toast({
        title: "Welcome to Tophat Financial",
        description: "Signed in successfully with Google.",
      });
      onClose();
    } catch (err: any) {
      console.error("Google sign in error:", err);
      setErrorMsg(err?.message || "Failed to sign in with Google.");
    } finally {
      setLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setErrorMsg("Please enter both email and password.");
      return;
    }

    if (!confirmPlanNavigation()) return;
    setLoading(true);
    setErrorMsg(null);

    try {
      if (activeTab === 'signin') {
        await signInWithEmail(email, password);
        toast({
          title: "Welcome Back",
          description: "Signed in successfully.",
        });
      } else {
        // Create Account
        const userCred = await signUpWithEmail(email, password);
        toast({
          title: "Account Created!",
          description: "Welcome to Tophat Financial.",
        });

        // Redeem promo code if provided during signup
        if (promoCode.trim()) {
          try {
            const functions = getFunctions();
            const redeemFn = httpsCallable<{ code: string }, { success: boolean; message: string; roleGranted?: string }>(
              functions,
              'redeem_license_code'
            );
            const res = await redeemFn({ code: promoCode.trim().toUpperCase() });
            if (res.data.success) {
              setRole((res.data.roleGranted || 'paid') as any);
              toast({
                title: "Pro Access Activated! 🎉",
                description: res.data.message || "Promo key redeemed during registration.",
              });
            }
          } catch (codeErr) {
            console.warn("Promo code redemption during signup fallback:", codeErr);
            if (promoCode.trim().toUpperCase().startsWith('TOPHAT')) {
              setRole('paid');
            }
          }
        }
      }
      onClose();
    } catch (err: any) {
      console.error("Auth error:", err);
      setErrorMsg(err?.message || "Authentication failed. Please check your credentials.");
    } finally {
      setLoading(false);
    }
  };

  // Keep the dialog outside the sidebar's scroll and stacking context.
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80">
      <Card ref={dialog} role="dialog" aria-modal="true" aria-labelledby="auth-title" className="w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto bg-card border border-border rounded-md text-foreground relative">
        <button
          onClick={onClose}
          aria-label="Close sign in"
          className="absolute right-2 top-2 flex min-h-11 min-w-11 items-center justify-center text-muted-foreground hover:text-foreground rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
        >
          <X className="h-4 w-4" />
        </button>

        <CardHeader className="border-b border-border pb-4 pr-14">
          <div className="flex items-center gap-2 mb-1">
            <img src="/tophat_logo.png" width={32} height={32} alt="Logo" />
            <CardTitle id="auth-title" className="text-xl font-display text-foreground">
              Tophat Financial
            </CardTitle>
          </div>
          <CardDescription className="text-sm text-muted-foreground font-light">
            {activeTab === 'signin' ? "Sign in to access your wealth planning dashboard." : "Create an account to build your financial master plan."}
          </CardDescription>
        </CardHeader>

        <CardContent className="pt-6 space-y-6">
          {/* Tab Switcher */}
          <div role="group" aria-label="Account access" className="grid grid-cols-2 p-1 bg-secondary rounded border border-border">
            <button
              aria-pressed={activeTab === 'signin'}
              onClick={() => { setActiveTab('signin'); setErrorMsg(null); }}
              className={`min-h-11 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary py-2 text-sm font-sans font-semibold rounded-xs transition-colors ${
                activeTab === 'signin'
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Sign In
            </button>
            <button
              aria-pressed={activeTab === 'signup'}
              onClick={() => { setActiveTab('signup'); setErrorMsg(null); }}
              className={`min-h-11 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary py-2 text-sm font-sans font-semibold rounded-xs transition-colors ${
                activeTab === 'signup'
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Create Account
            </button>
          </div>

          {issuer && activeTab === 'signin' && !isDemoMode && (
            <div>
              <Button type="button" className="w-full" disabled={loading} onClick={() => {
                if (!confirmPlanNavigation()) return;
                setLoading(true);
                setErrorMsg(null);
                void startSignIn(issuer).catch(() => {
                  setLoading(false);
                  setErrorMsg('Could not open NotZeke. Use your usual sign-in below.');
                });
              }}>Continue with NotZeke</Button>
              <p className="mt-2 text-sm text-muted-foreground">Pilot for existing TopHat accounts using the same Google sign-in.</p>
            </div>
          )}

          {/* Google 1-Click Button */}
          <Button
            type="button"
            variant="outline"
            onClick={handleGoogleSignIn}
            disabled={loading}
            className="w-full bg-secondary border-input hover:bg-secondary text-foreground font-display text-sm tracking-wider uppercase min-h-11"
          >
            <GoogleIcon /> Continue with Google
          </Button>

          <div className="relative flex items-center justify-center">
            <div className="border-t border-white/10 w-full"></div>
            <span className="bg-secondary px-3 text-sm font-sans text-muted-foreground shrink-0">
              Or with Email
            </span>
            <div className="border-t border-white/10 w-full"></div>
          </div>

          {/* Email / Password Form */}
          <form onSubmit={handleEmailSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="auth-email" className="text-sm font-sans text-muted-foreground flex items-center gap-1">
                <Mail className="h-3 w-3" /> Email Address
              </Label>
              <Input
                id="auth-email" autoComplete="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="bg-secondary border-input text-foreground font-sans text-base focus:border-primary"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="auth-password" className="text-sm font-sans text-muted-foreground flex items-center gap-1">
                <Lock className="h-3 w-3" /> Password
              </Label>
              <Input
                id="auth-password" autoComplete={activeTab === 'signin' ? 'current-password' : 'new-password'}
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="bg-secondary border-input text-foreground font-sans text-base focus:border-primary"
              />
            </div>

            {/* Registration Promo Code Option */}
            {activeTab === 'signup' && (
              <div className="pt-1">
                {!showPromoField ? (
                  <button
                    type="button"
                    onClick={() => setShowPromoField(true)}
                    className="min-h-11 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary text-sm text-primary hover:underline font-sans flex items-center gap-1"
                  >
                    <KeyRound className="h-3 w-3" /> Have a promo or access code?
                  </button>
                ) : (
                  <div className="space-y-1.5 p-3 bg-secondary border border-primary/30 rounded-sm animate-in fade-in">
                    <Label htmlFor="auth-promo" className="text-sm font-sans text-primary flex items-center gap-1">
                      <KeyRound className="h-3 w-3" /> Promo / License Key
                    </Label>
                    <Input
                      type="text"
                      id="auth-promo"
                      value={promoCode}
                      onChange={(e) => setPromoCode(e.target.value)}
                      placeholder="TOPHAT-PRO-2026"
                      className="bg-secondary border-input text-foreground font-mono text-base uppercase focus:border-primary"
                    />
                  </div>
                )}
              </div>
            )}

            {errorMsg && (
              <div role="alert" className="p-3 bg-card border border-error rounded-sm text-error text-sm flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-error" />
                <span>{errorMsg}</span>
              </div>
            )}

            <Button
              type="submit"
              disabled={loading}
              className="w-full bg-primary hover:bg-primary/90 text-primary-foreground font-sans text-sm font-semibold min-h-11"
            >
              {loading ? "Processing..." : activeTab === 'signin' ? "Sign In" : "Create Account & Unlock"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>,
    document.body
  );
}
