import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { lovable } from '@/integrations/lovable/index';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useStudio } from '@/lib/invoice/store';
import logoAsset from '@/assets/pinvoicely-logo.webp.asset.json';

const GoogleLogo = () => (
  <svg aria-hidden="true" width="18" height="18" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/><path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/></svg>
);

const showcaseVideos = [
  { src: '/videos/01-dashboard.mp4', className: 'auth-showcase-dashboard' },
  { src: '/videos/02-invoice-management.mp4', className: 'auth-showcase-management' },
  { src: '/videos/04-invoice-preview.mp4', className: 'auth-showcase-preview' },
];

function ApplicationShowcase() {
  const [isMobile, setIsMobile] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 640px)').matches);

  useEffect(() => {
    const breakpoint = window.matchMedia('(max-width: 640px)');
    const updateLayout = () => setIsMobile(breakpoint.matches);
    updateLayout();
    breakpoint.addEventListener('change', updateLayout);
    return () => breakpoint.removeEventListener('change', updateLayout);
  }, []);

  return (
    <div className="auth-showcase" aria-hidden="true">
      {(isMobile ? showcaseVideos.slice(0, 1) : showcaseVideos).map(video => (
        <video
          key={video.src}
          className={`auth-showcase-video ${video.className}`}
          src={video.src}
          autoPlay
          loop
          muted
          playsInline
          preload="metadata"
          onLoadedMetadata={event => { event.currentTarget.playbackRate = 1.25; }}
        />
      ))}
    </div>
  );
}

export function AuthGate({ children }: { children: ReactNode }) {
  const { user, authReady, ready } = useStudio();
  if (!authReady || (user && !ready)) return <div className="auth-screen" aria-busy="true" />;
  if (!user) return <SignIn />;
  return <>{children}</>;
}

function SignIn() {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState(() => typeof window === 'undefined' ? '' : window.localStorage.getItem('pinvoiced-remembered-email') ?? '');
  const [password, setPassword] = useState('');
  const [rememberEmail, setRememberEmail] = useState(() => typeof window !== 'undefined' && Boolean(window.localStorage.getItem('pinvoiced-remembered-email')));
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setMessage('');
    if (mode === 'signin') {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setMessage(error.message);
      else if (rememberEmail) window.localStorage.setItem('pinvoiced-remembered-email', email);
      else window.localStorage.removeItem('pinvoiced-remembered-email');
    } else {
      const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin } });
      if (error) setMessage(error.message);
      else if (!data.session) setMessage('Check your email to confirm your account, then sign in.');
    }
    setBusy(false);
  }
  async function social(provider: 'google') {
    setMessage('');
    const result = await lovable.auth.signInWithOAuth(provider, { redirect_uri: window.location.origin });
    if (result.error) setMessage('Sign-in did not complete. Please try again.');
  }
  async function resetPassword() {
    if (!email) {
      setMessage('Enter your email address first, then choose Forgot password.');
      document.getElementById('auth-email')?.focus();
      return;
    }
    setBusy(true);
    setMessage('');
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
    setMessage(error ? error.message : 'If an account exists for this email, a password reset link is on its way.');
    setBusy(false);
  }
  return (
    <main className="auth-screen">
      <section className="auth-shell" aria-labelledby="auth-title">
        <div className="auth-frame">
          <aside className="auth-art" aria-label="Abstract spiral artwork with invoice application recordings">
            <ApplicationShowcase />
          </aside>
          <section className="auth-content" aria-labelledby="auth-title">
            <header className="auth-heading">
              <div className="brand"><img className="brand-logo" src={logoAsset.url} onError={event => { event.currentTarget.onerror = null; event.currentTarget.src = '/favicon.png'; }} alt="Pinvoiced" width="67" height="76" /><span className="brand-name">Pinvoiced</span></div>
              <span className="auth-overline">Private invoice studio</span>
              <h1 id="auth-title">{mode === 'signin' ? 'Welcome Back' : 'Create your studio account'}</h1>
              <p>Enter your email and password to access your account</p>
            </header>
            <form onSubmit={submit} className="auth-form">
              <Label htmlFor="auth-email">Email</Label>
              <Input id="auth-email" type="email" autoComplete="email" placeholder="Enter your email" required value={email} onChange={e => setEmail(e.target.value)} />
              <Label htmlFor="auth-password">Password</Label>
              <div className="auth-password-field">
                <Input id="auth-password" className="auth-password-input" type={showPassword ? 'text' : 'password'} autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} placeholder="Enter your password" minLength={6} required value={password} onChange={e => setPassword(e.target.value)} />
                <button type="button" className="auth-password-toggle" data-visible={showPassword} aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword} onPointerDown={event => event.preventDefault()} onClick={() => setShowPassword(visible => !visible)}>
                  <Eye className="auth-eye-on" size={16} aria-hidden="true" /><EyeOff className="auth-eye-off" size={16} aria-hidden="true" />
                </button>
              </div>
              {mode === 'signin' && <div className="auth-options"><label className="remember-option"><input type="checkbox" checked={rememberEmail} onChange={event => setRememberEmail(event.target.checked)} />Remember me</label><button type="button" className="forgot-link" onClick={() => { void resetPassword(); }} disabled={busy}>Forgot password?</button></div>}
              {message && <p role="status" className="auth-message">{message}</p>}
              <Button type="submit" disabled={busy}>{mode === 'signin' ? 'Sign in' : 'Create account'}</Button>
            </form>
            <div className="auth-providers"><Button type="button" variant="outline" className="google-button" onClick={() => { void social('google'); }}><GoogleLogo />Continue with Google</Button></div>
            <div className="auth-footer"><button type="button" className="auth-switch" onClick={() => { setMode(mode === 'signin' ? 'signup' : 'signin'); setMessage(''); }}>{mode === 'signin' ? <>Don’t have an account? <strong>Sign up</strong></> : <>Already have an account? <strong>Sign in</strong></>}</button></div>
          </section>
        </div>
      </section>
    </main>
  );
}
