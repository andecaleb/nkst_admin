'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { KeyRound, ArrowLeft, Sparkles } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { api, ApiError } from '@/lib/api-client';
import { Button, FieldLabel, Input, Select } from '@/components/ui/primitives';
import { useToast } from '@/components/ui/toast';

type Mode = 'login' | 'recover_request' | 'recover_reset';

interface SocialProvidersResponse {
  google?: { enabled: boolean; clientId: string | null };
  facebook?: { enabled: boolean; appId: string | null };
}

function loadExternalScript(src: string, id: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (document.getElementById(id)) {
      resolve();
      return;
    }
    const script = document.createElement('script');
    script.id = id;
    script.src = src;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`Failed to load ${src}`));
    document.head.appendChild(script);
  });
}

export default function LoginPage() {
  const { login, socialLogin, isAuthenticated, hasAdminAccess, loading } = useAuth();
  const router = useRouter();
  const toast = useToast();

  const [mode, setMode] = useState<Mode>('login');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [channel, setChannel] = useState<'email' | 'phone'>('email');
  const [otpCode, setOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [socialLoading, setSocialLoading] = useState<'google' | 'facebook' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [providers, setProviders] = useState<SocialProvidersResponse>({
    google: {
      enabled: Boolean(process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID),
      clientId: process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || null,
    },
    facebook: {
      enabled: Boolean(process.env.NEXT_PUBLIC_FACEBOOK_APP_ID),
      appId: process.env.NEXT_PUBLIC_FACEBOOK_APP_ID || null,
    },
  });

  useEffect(() => {
    api
      .get<SocialProvidersResponse>('/auth/social-providers', undefined, true)
      .then((res) => {
        if (res.data) {
          setProviders((prev) => ({
            google: {
              enabled: Boolean(
                process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || res.data.google?.clientId,
              ),
              clientId:
                process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || res.data.google?.clientId || prev.google?.clientId || null,
            },
            facebook: {
              enabled: Boolean(
                process.env.NEXT_PUBLIC_FACEBOOK_APP_ID || res.data.facebook?.appId,
              ),
              appId:
                process.env.NEXT_PUBLIC_FACEBOOK_APP_ID || res.data.facebook?.appId || prev.facebook?.appId || null,
            },
          }));
        }
      })
      .catch(() => {
        // Ignore if offline or endpoint unreachable
      });
  }, []);

  useEffect(() => {
    if (!loading && isAuthenticated && hasAdminAccess) {
      router.replace('/');
    }
  }, [loading, isAuthenticated, hasAdminAccess, router]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await login(identifier, password);
      toast.success('Signed in to NKST Admin Console');
      router.replace('/');
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Unable to sign in. Check credentials.';
      setErrorMsg(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await api.post<{ message?: string; devOtp?: string }>(
        '/auth/password-recovery/request',
        { identifier: identifier.trim(), channel },
        true,
      );
      setDevOtpHint(res.data?.devOtp || null);
      toast.success('Recovery OTP sent', res.data?.message);
      setMode('recover_reset');
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Failed to request recovery OTP.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await api.post(
        '/auth/password-recovery/reset',
        {
          identifier: identifier.trim(),
          channel,
          code: otpCode.trim(),
          newPassword,
        },
        true,
      );
      toast.success('Password updated', 'You can now sign in with your new password.');
      setMode('login');
      setPassword('');
      setOtpCode('');
      setNewPassword('');
      setDevOtpHint(null);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Failed to reset password.');
    } finally {
      setSubmitting(false);
    }
  };

  const fillDevCredentials = () => {
    setIdentifier('admin@nkst.org.ng');
    setPassword('ChangeMe@123!');
    setErrorMsg(null);
  };

  const handleGoogleLogin = async () => {
    const clientId = providers.google?.clientId;
    if (!clientId) {
      setErrorMsg(
        'Google Sign-In is not configured yet. Set GOOGLE_CLIENT_ID (backend) and NEXT_PUBLIC_GOOGLE_CLIENT_ID (admin).',
      );
      return;
    }

    setErrorMsg(null);
    setSocialLoading('google');
    try {
      await loadExternalScript('https://accounts.google.com/gsi/client', 'google-gsi-sdk');
      const g = (window as any).google;
      if (!g?.accounts?.oauth2) {
        throw new Error('Google Identity Services failed to initialize.');
      }

      const tokenResponse = await new Promise<{ access_token?: string; error?: string }>(
        (resolve, reject) => {
          const client = g.accounts.oauth2.initTokenClient({
            client_id: clientId,
            scope: 'openid email profile',
            callback: (resp: { access_token?: string; error?: string }) => {
              if (resp.error) reject(new Error(resp.error));
              else resolve(resp);
            },
          });
          client.requestAccessToken();
        },
      );

      if (!tokenResponse.access_token) {
        throw new Error('Google did not return an access token.');
      }

      await socialLogin('google', { accessToken: tokenResponse.access_token });
      toast.success('Signed in with Google');
      router.replace('/');
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Google Sign-In failed.';
      setErrorMsg(msg);
    } finally {
      setSocialLoading(null);
    }
  };

  const handleFacebookLogin = async () => {
    const appId = providers.facebook?.appId;
    if (!appId) {
      setErrorMsg(
        'Facebook Login is not configured yet. Set FACEBOOK_APP_ID (backend) and NEXT_PUBLIC_FACEBOOK_APP_ID (admin).',
      );
      return;
    }

    setErrorMsg(null);
    setSocialLoading('facebook');
    try {
      await loadExternalScript('https://connect.facebook.net/en_US/sdk.js', 'facebook-jssdk');
      const fb = (window as any).FB;
      if (!fb) {
        throw new Error('Facebook SDK failed to initialize.');
      }
      fb.init({ appId, cookie: false, xfbml: false, version: 'v19.0' });

      const authResp = await new Promise<{ accessToken?: string }>((resolve, reject) => {
        fb.login(
          (resp: { authResponse?: { accessToken?: string } }) => {
            if (resp.authResponse?.accessToken) {
              resolve(resp.authResponse);
            } else {
              reject(new Error('Facebook login was cancelled or did not authorize email access.'));
            }
          },
          { scope: 'email,public_profile' },
        );
      });

      await socialLogin('facebook', { accessToken: authResp.accessToken });
      toast.success('Signed in with Facebook');
      router.replace('/');
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Facebook Login failed.';
      setErrorMsg(msg);
    } finally {
      setSocialLoading(null);
    }
  };

  return (
    <div
      className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#063b20] bg-cover bg-center bg-no-repeat px-4 py-10"
      style={{ backgroundImage: "url('/login-bg.jpg')" }}
    >
      {/* Atmospheric sanctuary green & warm sunrise overlay for readability */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(135deg, rgba(6,59,32,0.72) 0%, rgba(16,36,27,0.48) 50%, rgba(6,59,32,0.76) 100%)',
        }}
      />

      {/* Top sunrise gold & sanctuary green ribbon */}
      <div className="fixed inset-x-0 top-0 z-20 h-1.5 bg-gradient-to-r from-[#063b20] via-[#d48a1f] to-[#f5c76b]" />

      <div className="relative z-10 w-full max-w-md">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3.5 flex h-22 w-22 items-center justify-center rounded-full bg-white/95 p-1.5 shadow-xl ring-2 ring-[#f5c76b]/80">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/nkst-logo.png"
              alt="NKST — Nongo u Kristu u i Ser u sha Tar"
              className="h-full w-full object-contain"
            />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-white drop-shadow-sm">
            NKST Admin Console
          </h1>
          <p className="mt-1 text-xs font-semibold text-[#f5c76b] drop-shadow-xs">
            Nongo u Kristu u i Ser u sha Tar · Est. 1957
          </p>
          <p className="mt-1 text-xs text-white/85">
            Congregation governance, verification &amp; community moderation
          </p>
        </div>

        <div className="rounded-2xl border border-[#f5c76b]/35 bg-[#faf7f0]/95 p-7 shadow-2xl backdrop-blur-md">
          {errorMsg && (
            <div className="mb-5 rounded-xl border border-[#b83227]/30 bg-[#fdeceb] px-4 py-3 text-xs font-medium text-[#9c261d] leading-relaxed">
              {errorMsg}
            </div>
          )}

          {mode === 'login' && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <FieldLabel required>Email or Phone</FieldLabel>
                <Input
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="admin@nkst.org.ng or +234..."
                  autoComplete="username"
                  required
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-semibold uppercase tracking-wider text-[#3e4c42]">
                    Password <span className="text-[#b83227]">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('recover_request');
                      setErrorMsg(null);
                    }}
                    className="text-xs font-semibold text-[#a96910] hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
                <Input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  required
                />
              </div>

              <Button type="submit" variant="primary" loading={submitting} className="w-full py-2.5">
                Sign In to Console
              </Button>

              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-[#e4dfd3]" />
                <span className="mx-3 shrink-0 text-[11px] font-semibold uppercase tracking-wider text-[#6e7b72]">
                  Or continue with
                </span>
                <div className="flex-grow border-t border-[#e4dfd3]" />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleGoogleLogin}
                  disabled={submitting || socialLoading !== null}
                  className="flex items-center justify-center gap-2 rounded-lg border border-[#d6cfc0] bg-white px-3 py-2 text-xs font-semibold text-[#16241b] hover:bg-[#f4efe4] transition-colors cursor-pointer disabled:opacity-60"
                >
                  <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                    />
                  </svg>
                  {socialLoading === 'google' ? 'Connecting...' : 'Google'}
                </button>

                <button
                  type="button"
                  onClick={handleFacebookLogin}
                  disabled={submitting || socialLoading !== null}
                  className="flex items-center justify-center gap-2 rounded-lg border border-[#1877F2]/30 bg-[#1877F2] px-3 py-2 text-xs font-semibold text-white hover:bg-[#166fe5] transition-colors cursor-pointer disabled:opacity-60"
                >
                  <svg className="h-4 w-4 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M24 12.073C24 5.405 18.627 0 12 0S0 5.405 0 12.073C0 18.1 4.388 23.094 10.125 24v-8.437H7.078v-3.49h3.047V9.41c0-3.025 1.792-4.697 4.533-4.697 1.312 0 2.686.235 2.686.235v2.97h-1.514c-1.491 0-1.956.93-1.956 1.886v2.269h3.328l-.532 3.49h-2.796V24C19.612 23.094 24 18.1 24 12.073Z" />
                  </svg>
                  {socialLoading === 'facebook' ? 'Connecting...' : 'Facebook'}
                </button>
              </div>

              <div className="pt-3 border-t border-[#e4dfd3]">
                <button
                  type="button"
                  onClick={fillDevCredentials}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#d48a1f]/35 bg-[#fef6e6] px-3 py-2 text-xs font-semibold text-[#9b5f0d] hover:bg-[#fdecc8] transition-colors cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[#d48a1f]" />
                  Fill Dev Platform Admin (admin@nkst.org.ng)
                </button>
              </div>
            </form>
          )}

          {mode === 'recover_request' && (
            <form onSubmit={handleRequestRecovery} className="space-y-4">
              <div className="flex items-center gap-2 text-sm font-bold text-[#063b20]">
                <KeyRound className="h-4 w-4 text-[#d48a1f]" />
                Password Recovery
              </div>
              <p className="text-xs text-[#56635a]">
                Request a one-time verification code via your registered email or phone number.
              </p>

              <div>
                <FieldLabel required>Email or Phone</FieldLabel>
                <Input
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="admin@nkst.org.ng"
                  required
                />
              </div>

              <div>
                <FieldLabel required>Delivery Channel</FieldLabel>
                <Select
                  value={channel}
                  onChange={(e) => setChannel(e.target.value as 'email' | 'phone')}
                >
                  <option value="email">Email</option>
                  <option value="phone">Phone (SMS)</option>
                </Select>
              </div>

              <div className="flex items-center gap-2.5 pt-1">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setMode('login');
                    setErrorMsg(null);
                  }}
                >
                  <ArrowLeft className="h-4 w-4" />
                  Back
                </Button>
                <Button type="submit" variant="primary" loading={submitting} className="flex-1">
                  Send Recovery Code
                </Button>
              </div>
            </form>
          )}

          {mode === 'recover_reset' && (
            <form onSubmit={handleResetPassword} className="space-y-4">
              <div className="flex items-center gap-2 text-sm font-bold text-[#063b20]">
                <KeyRound className="h-4 w-4 text-[#d48a1f]" />
                Enter Recovery Code
              </div>

              {devOtpHint && (
                <div className="rounded-lg border border-[#1e7e45]/35 bg-[#eaf6ee] px-3.5 py-2 text-xs text-[#0a542d]">
                  Dev OTP: <strong className="font-mono">{devOtpHint}</strong>
                </div>
              )}

              <div>
                <FieldLabel required>OTP Code</FieldLabel>
                <Input
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  placeholder="6-digit OTP code"
                  required
                />
              </div>

              <div>
                <FieldLabel required>New Password</FieldLabel>
                <Input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Enter new password"
                  required
                />
              </div>

              <div className="flex items-center gap-2.5 pt-1">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setMode('recover_request')}
                >
                  <ArrowLeft className="h-4 w-4" />
                  Back
                </Button>
                <Button type="submit" variant="primary" loading={submitting} className="flex-1">
                  Reset Password
                </Button>
              </div>
            </form>
          )}
        </div>

        <p className="mt-5 text-center text-[11px] text-white/80 drop-shadow-xs">
          NKST National Headquarters, Mkar · API: <span className="font-mono">{api.baseUrl}</span>
        </p>
      </div>
    </div>
  );
}
