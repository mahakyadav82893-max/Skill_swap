import { useState } from 'react';
import { GraduationCap, ArrowRight, Sparkles, MessageCircle, Award } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { Button } from '../components/ui';

export default function Landing() {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { signIn, signUp } = useAuth();

  async function submit() {
    setError(null);
    setBusy(true);
    const err =
      mode === 'login'
        ? await signIn(email.trim(), password)
        : await signUp(email.trim(), password, displayName.trim() || 'New Member');
    setBusy(false);
    if (err) setError(prettyError(err));
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-violet-700 via-indigo-700 to-blue-700 flex items-center justify-center p-4">
      <div className="w-full max-w-4xl grid md:grid-cols-2 gap-0 bg-white rounded-3xl shadow-2xl overflow-hidden">
        {/* Brand panel */}
        <div className="hidden md:flex flex-col justify-between bg-gradient-to-br from-violet-600 via-indigo-600 to-blue-600 p-10 text-white">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15">
              <GraduationCap className="h-6 w-6" />
            </div>
            <span className="text-xl font-bold tracking-tight">SkillSwap</span>
          </div>
          <div>
            <h1 className="text-3xl font-bold leading-tight">
              Trade what you know.
              <br />
              Learn what you love.
            </h1>
            <p className="mt-4 text-violet-100 text-sm leading-relaxed">
              No money, no fees. Exchange your skills with people who want exactly what you can
              teach — and teach what you want to learn.
            </p>
            <ul className="mt-6 space-y-3 text-sm">
              {[
                { icon: <Sparkles className="h-4 w-4" />, text: 'Smart matching + AI learning roadmaps' },
                { icon: <MessageCircle className="h-4 w-4" />, text: 'Real-time messaging & session scheduling' },
                { icon: <Award className="h-4 w-4" />, text: 'Verified skills & digital certificates' },
              ].map((f) => (
                <li key={f.text} className="flex items-center gap-3 text-violet-50">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10">
                    {f.icon}
                  </span>
                  {f.text}
                </li>
              ))}
            </ul>
          </div>
          <p className="text-xs text-violet-200">10,000+ learners swapping skills every day</p>
        </div>

        {/* Form panel */}
        <div className="p-8 sm:p-10 flex flex-col justify-center">
          <div className="md:hidden flex items-center gap-2 mb-6">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-blue-600 text-white">
              <GraduationCap className="h-5 w-5" />
            </div>
            <span className="text-lg font-bold text-slate-900">SkillSwap</span>
          </div>

          <h2 className="text-2xl font-bold text-slate-900">
            {mode === 'login' ? 'Welcome back' : 'Create your account'}
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {mode === 'login'
              ? 'Sign in to continue swapping skills.'
              : 'Join free — start learning and teaching today.'}
          </p>

          <div className="mt-6 space-y-4">
            {mode === 'signup' && (
              <label className="block">
                <span className="block text-sm font-medium text-slate-700 mb-1.5">Your name</span>
                <input
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Alex Rivera"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100 transition"
                />
              </label>
            )}
            <label className="block">
              <span className="block text-sm font-medium text-slate-700 mb-1.5">Email</span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100 transition"
              />
            </label>
            <label className="block">
              <span className="block text-sm font-medium text-slate-700 mb-1.5">Password</span>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100 transition"
              />
            </label>
          </div>

          {error && (
            <p className="mt-4 rounded-xl bg-rose-50 border border-rose-100 px-3.5 py-2.5 text-sm text-rose-600">
              {error}
            </p>
          )}

          <Button onClick={submit} disabled={busy || !email || !password || (mode === 'signup' && !displayName.trim())} className="mt-6 w-full">
            {busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}
            {!busy && <ArrowRight className="h-4 w-4" />}
          </Button>

          <p className="mt-5 text-center text-sm text-slate-500">
            {mode === 'login' ? "Don't have an account?" : 'Already a member?'}{' '}
            <button
              onClick={() => {
                setMode(mode === 'login' ? 'signup' : 'login');
                setError(null);
              }}
              className="font-semibold text-violet-600 hover:text-violet-700"
            >
              {mode === 'login' ? 'Sign up free' : 'Sign in'}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}

function prettyError(msg: string) {
  if (msg.includes('Invalid login credentials')) return 'Wrong email or password. Try again.';
  if (msg.includes('already registered')) return 'That email already has an account — sign in instead.';
  if (msg.toLowerCase().includes('password')) return 'Password must be at least 6 characters.';
  return msg;
}
