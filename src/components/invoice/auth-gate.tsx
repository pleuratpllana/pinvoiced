import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import gsap from 'gsap';
import { Eye, EyeOff } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useStudio } from '@/lib/invoice/store';
import logoAsset from '@/assets/pinvoicely-logo.webp.asset.json';

const GoogleLogo = () => (
  <svg aria-hidden="true" width="18" height="18" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/><path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/></svg>
);

const showcaseFeatures = [
  { id: 'dashboard', src: '/videos/01-dashboard.mp4', poster: '/videos/01-dashboard-poster.jpg', title: 'Everything, in one place.', description: 'Create, manage, and track your invoices through one simple workspace.' },
  { id: 'management', src: '/videos/02-invoice-management.mp4', poster: '/videos/02-invoice-management-poster.jpg', title: 'Every invoice, in its place.', description: 'Manage client invoices from one simple workspace.' },
  { id: 'open-invoice', src: '/videos/03-open-invoice.mp4', poster: '/videos/03-open-invoice-poster.jpg', title: 'The details, at a glance.', description: 'Review an invoice and its current status.' },
  { id: 'preview', src: '/videos/04-invoice-preview.mp4', poster: '/videos/04-invoice-preview-poster.jpg', title: 'Professional by every detail.', description: 'Review the finished invoice before sharing it.' },
  { id: 'editor', src: '/videos/05-create-and-edit.mp4', poster: '/videos/05-create-and-edit-poster.jpg', title: 'Make every invoice count.', description: 'Create and update invoices in a focused editor.' },
];

function ApplicationShowcase() {
  const stageRef = useRef<HTMLDivElement>(null);
  const copyRef = useRef<HTMLDivElement>(null);
  const videoRefs = useRef(new Map<string, HTMLVideoElement>());
  const videoRefCallbacks = useRef(new Map<string, (node: HTMLVideoElement | null) => void>());
  const skipPlacementRef = useRef(false);
  const [failedVideos, setFailedVideos] = useState<Set<string>>(() => new Set());
  const [presentedVideoId, setPresentedVideoId] = useState<string | null>(null);
  const [postersReady, setPostersReady] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isMobile, setIsMobile] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 640px)').matches);
  const [reducedMotion, setReducedMotion] = useState(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  useEffect(() => {
    const mobileQuery = window.matchMedia('(max-width: 640px)');
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updatePreferences = () => {
      setIsMobile(mobileQuery.matches);
      setReducedMotion(motionQuery.matches);
    };
    mobileQuery.addEventListener('change', updatePreferences);
    motionQuery.addEventListener('change', updatePreferences);
    return () => {
      mobileQuery.removeEventListener('change', updatePreferences);
      motionQuery.removeEventListener('change', updatePreferences);
    };
  }, []);

  const active = showcaseFeatures[activeIndex] ?? showcaseFeatures[0]!;

  const getVideoRef = (id: string) => {
    let callback = videoRefCallbacks.current.get(id);
    if (!callback) {
      callback = node => {
        if (node) videoRefs.current.set(id, node);
        else videoRefs.current.delete(id);
      };
      videoRefCallbacks.current.set(id, callback);
    }
    return callback;
  };

  useEffect(() => {
    let cancelled = false;
    const decodePoster = (src: string) => new Promise<void>(resolve => {
      const image = new Image();
      image.onload = () => {
        if (typeof image.decode === 'function') void image.decode().catch(() => undefined).finally(resolve);
        else resolve();
      };
      image.onerror = () => resolve();
      image.src = src;
      if (image.complete && image.naturalWidth > 0 && typeof image.decode === 'function') {
        void image.decode().catch(() => undefined).finally(resolve);
      }
    });

    void Promise.all(showcaseFeatures.map(feature => decodePoster(feature.poster))).then(() => {
      if (!cancelled) setPostersReady(true);
    });
    return () => { cancelled = true; };
  }, []);

  const getPosition = (featureIndex: number) => {
    if (featureIndex === activeIndex) return 'center';
    if (featureIndex === (activeIndex + showcaseFeatures.length - 1) % showcaseFeatures.length) return 'left';
    if (featureIndex === (activeIndex + 1) % showcaseFeatures.length) return 'right';
    return 'queued';
  };

  useEffect(() => {
    for (const feature of showcaseFeatures) {
      const video = videoRefs.current.get(feature.id);
      if (!video) continue;
      const featureIndex = showcaseFeatures.findIndex(item => item.id === feature.id);
      const isWarmed = featureIndex === activeIndex
        || featureIndex === (activeIndex + 1) % showcaseFeatures.length
        || (!isMobile && featureIndex === (activeIndex + 2) % showcaseFeatures.length);
      video.preload = isWarmed ? 'auto' : 'metadata';
      if (feature.id === active.id && !reducedMotion) {
        video.playbackRate = isMobile ? 1 : 1.25;
        const element: HTMLVideoElement = video;
        void video.play().then(() => {
          if (typeof element.requestVideoFrameCallback === 'function') {
            video.requestVideoFrameCallback(() => {
              if (!video.paused && video.dataset['active'] === 'true') {
                setPresentedVideoId(feature.id);
              }
            });
          } else if (element.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
            setPresentedVideoId(feature.id);
          }
        }).catch(() => undefined);
      } else {
        video.pause();
      }
    }
  }, [active.id, activeIndex, isMobile, reducedMotion]);

  useLayoutEffect(() => {
    if (!copyRef.current) return;
    gsap.killTweensOf(copyRef.current);
    if (reducedMotion) {
      gsap.set(copyRef.current, { autoAlpha: 1, y: 0 });
    } else {
      gsap.fromTo(copyRef.current, { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, duration: 0.5, ease: 'power2.out' });
    }
  }, [activeIndex, reducedMotion]);

  useLayoutEffect(() => {
    setPresentedVideoId(null);
  }, [activeIndex]);

  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage || !postersReady) return;
    const left = stage.querySelector<HTMLElement>('[data-position="left"]');
    const center = stage.querySelector<HTMLElement>('[data-position="center"]');
    const right = stage.querySelector<HTMLElement>('[data-position="right"]');
    if (!left || !center || !right) return;

    const place = () => {
      gsap.set(left, { xPercent: -110, y: 13, z: -220, rotateY: 18, scale: 0.72, autoAlpha: 0.68, zIndex: 1, boxShadow: '0 12px 26px rgba(0,0,0,.24)' });
      gsap.set(center, { xPercent: -50, y: 0, z: 70, rotateY: 0, scale: 1, autoAlpha: 1, zIndex: 3, boxShadow: '0 26px 56px rgba(0,0,0,.48)' });
      gsap.set(right, { xPercent: 10, y: 13, z: -220, rotateY: -18, scale: 0.72, autoAlpha: 0.68, zIndex: 2, boxShadow: '0 12px 26px rgba(0,0,0,.24)' });
    };
    if (skipPlacementRef.current) {
      skipPlacementRef.current = false;
      const incomingRight = stage.querySelector<HTMLElement>('[data-position="right"]');
      if (incomingRight) gsap.set(incomingRight, { autoAlpha: 0.68 });
    } else {
      place();
    }
    if (reducedMotion || isMobile) return;

    let timeline: gsap.core.Timeline | undefined;
    const delay = window.setTimeout(() => {
      timeline = gsap.timeline({ onComplete: () => {
        const nextIndex = (activeIndex + 1) % showcaseFeatures.length;
        const nextRight = showcaseFeatures[(nextIndex + 1) % showcaseFeatures.length];
        const enteringRight = nextRight ? stage.querySelector<HTMLElement>(`[data-feature-id="${nextRight.id}"]`) : null;
        gsap.set(center, { xPercent: -110, y: 13, z: -220, rotateY: 18, scale: 0.72, autoAlpha: 0.68, zIndex: 1, boxShadow: '0 12px 26px rgba(0,0,0,.24)' });
        gsap.set(right, { xPercent: -50, y: 0, z: 70, rotateY: 0, scale: 1, autoAlpha: 1, zIndex: 3, boxShadow: '0 26px 56px rgba(0,0,0,.48)' });
        if (enteringRight) gsap.set(enteringRight, { xPercent: 10, y: 13, z: -220, rotateY: -18, scale: 0.72, autoAlpha: 0, zIndex: 2, boxShadow: '0 12px 26px rgba(0,0,0,.24)' });
        skipPlacementRef.current = true;
        setActiveIndex(nextIndex);
      } });
      timeline.to(left, { xPercent: -200, z: -440, scale: 0.55, rotateY: 26, autoAlpha: 0, duration: 0.85, ease: 'power3.inOut' }, 0);
      timeline.to(center, { xPercent: -110, y: 13, z: -220, rotateY: 18, scale: 0.72, autoAlpha: 0.68, zIndex: 1, boxShadow: '0 12px 26px rgba(0,0,0,.24)', duration: 0.85, ease: 'power3.inOut' }, 0);
      timeline.to(right, { xPercent: -50, y: 0, z: 70, rotateY: 0, scale: 1, autoAlpha: 1, zIndex: 3, boxShadow: '0 26px 56px rgba(0,0,0,.48)', duration: 0.85, ease: 'power3.inOut' }, 0);
      gsap.to(copyRef.current, { autoAlpha: 0, y: 8, duration: 0.28, ease: 'power1.in' });
    }, 6000);

    return () => {
      window.clearTimeout(delay);
      timeline?.kill();
    };
  }, [activeIndex, isMobile, postersReady, reducedMotion]);

  return (
    <div className="auth-showcase" data-posters-ready={postersReady} aria-hidden="true">
      <div className="auth-showcase-content">
        <div className="auth-showcase-stage" ref={stageRef}>
          {showcaseFeatures.map((feature, index) => {
            const position = getPosition(index);
            const isActive = feature.id === active.id;
            const isWarm = isActive
              || index === (activeIndex + 1) % showcaseFeatures.length
              || (!isMobile && index === (activeIndex + 2) % showcaseFeatures.length);
            return (
              <div className={`auth-showcase-card auth-showcase-card--${position}`} data-position={position} data-feature-id={feature.id} key={feature.id}>
              <img
                className="auth-showcase-poster"
                src={feature.poster}
                data-poster-ready={postersReady}
                data-video-presented={isActive && presentedVideoId === feature.id}
                data-video-error={failedVideos.has(feature.id)}
                alt=""
                draggable="false"
              />
              <video
                ref={getVideoRef(feature.id)}
                className="auth-showcase-video"
                src={feature.src}
                poster={feature.poster}
                data-active={isActive}
                data-frame-presented={presentedVideoId === feature.id}
                data-frame-error={failedVideos.has(feature.id)}
                loop
                muted
                playsInline
                preload={isWarm ? 'auto' : 'metadata'}
                onError={() => setFailedVideos(previous => previous.has(feature.id) ? previous : new Set(previous).add(feature.id))}
              />
              </div>
            );
          })}
        </div>
        <div className="auth-showcase-copy" ref={copyRef}>
          <h2>{active.title}</h2>
          <p>{active.description}</p>
        </div>
      </div>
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
    setBusy(true);
    setMessage('');
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo: window.location.origin },
      });
      if (error) setMessage('Sign-in did not complete. Please try again.');
    } catch {
      setMessage('Sign-in did not complete. Please try again.');
    } finally {
      setBusy(false);
    }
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
            <div className="auth-methods">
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
              <div className="auth-providers">
                <div className="auth-divider" aria-hidden="true"><span>OR</span></div>
                <Button type="button" variant="outline" className="google-button" onClick={() => { void social('google'); }}><GoogleLogo />Continue with Google</Button>
              </div>
              <div className="auth-footer"><button type="button" className="auth-switch" onClick={() => { setMode(mode === 'signin' ? 'signup' : 'signin'); setMessage(''); }}>{mode === 'signin' ? <>Don’t have an account? <strong>Sign up</strong></> : <>Already have an account? <strong>Sign in</strong></>}</button></div>
            </div>
          </section>
        </div>
      </section>
    </main>
  );
}
