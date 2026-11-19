import { useEffect, useState } from 'react';
import { Link } from '../components/Link';
import {
  Sparkles,
  CalendarDays,
  Award,
  Target,
  TrendingUp,
  ArrowUpRight,
  Bot,
  MessageCircle,
  Plus,
} from 'lucide-react';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { callGemini, parseJsonLoose, localRecommendations } from '../lib/ai';
import { Badge, Button, Modal, Field, inputCls, Spinner, Stars, EmptyState } from '../components/ui';
import { UserSkill, Session, LearningGoal, Certificate } from '../lib/types';

interface Stat {
  label: string;
  value: string;
  icon: React.ReactNode;
  to: string;
  tint: string;
}

export default function Dashboard({ go }: { go: (t: string) => void }) {
  const { user, profile } = useAuth();
  const [skills, setSkills] = useState<UserSkill[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [goals, setGoals] = useState<LearningGoal[]>([]);
  const [certs, setCerts] = useState<Certificate[]>([]);
  const [rating, setRating] = useState<number | null>(null);
  const [tip, setTip] = useState<string | null>(null);
  const [tipBusy, setTipBusy] = useState(false);
  const [goalModal, setGoalModal] = useState(false);
  const [newGoal, setNewGoal] = useState('');
  const [goalTarget, setGoalTarget] = useState('Proficient');

  useEffect(() => {
    if (!user) return;
    (async () => {
      const [s, sess, g, c, r] = await Promise.all([
        supabase.from('user_skills').select('*').eq('user_id', user.id),
        supabase
          .from('sessions')
          .select('*')
          .or(`host_id.eq.${user.id},guest_id.eq.${user.id}`)
          .gte('scheduled_at', new Date().toISOString())
          .eq('status', 'scheduled')
          .order('scheduled_at', { ascending: true })
          .limit(3),
        supabase.from('learning_goals').select('*').eq('user_id', user.id).order('created_at', { ascending: false }),
        supabase.from('certificates').select('*').eq('user_id', user.id),
        supabase.from('reviews').select('rating').eq('reviewee_id', user.id),
      ]);
      setSkills((s.data as UserSkill[]) ?? []);
      setSessions((sess.data as Session[]) ?? []);
      setGoals((g.data as LearningGoal[]) ?? []);
      setCerts((c.data as Certificate[]) ?? []);
      const ratings = (r.data as { rating: number }[]) ?? [];
      setRating(
        ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : null,
      );
    })();
  }, [user]);

  if (!user || !profile) return <Spinner label="Loading your dashboard…" />;

  const teaching = skills.filter((s) => s.kind === 'offer');
  const learning = skills.filter((s) => s.kind === 'want');

  const stats: Stat[] = [
    {
      label: 'Skills offered',
      value: String(teaching.length),
      icon: <TrendingUp className="h-5 w-5" />,
      to: 'skills',
      tint: 'from-violet-500 to-violet-600',
    },
    {
      label: 'Upcoming sessions',
      value: String(sessions.length),
      icon: <CalendarDays className="h-5 w-5" />,
      to: 'sessions',
      tint: 'from-blue-500 to-blue-600',
    },
    {
      label: 'Certificates',
      value: String(certs.length),
      icon: <Award className="h-5 w-5" />,
      to: 'assessments',
      tint: 'from-emerald-500 to-emerald-600',
    },
    {
      label: 'Learning goals',
      value: String(goals.filter((g) => g.status === 'active').length),
      icon: <Target className="h-5 w-5" />,
      to: 'progress',
      tint: 'from-amber-500 to-amber-600',
    },
  ];

  async function askTip() {
    setTipBusy(true);
    const wantList = learning.map((s) => s.skill_name).join(', ') || 'new skills';
    const offerList = teaching.map((s) => s.skill_name).join(', ') || 'your skills';
    const text = await callGemini(
      `I am learning: ${wantList}. I can teach: ${offerList}. In 2 sentences, give me one concrete, encouraging tip for my next skill-exchange session on SkillSwap.`,
    );
    setTip(
      text ??
        localRecommendations(skills, skills)[0] ??
        'Schedule a session with a match this week — consistent short sessions beat rare long ones.',
    );
    setTipBusy(false);
  }

  async function addGoal() {
    if (!newGoal.trim() || !user) return;
    const { data } = await supabase
      .from('learning_goals')
      .insert({ skill_name: newGoal.trim(), target_level: goalTarget })
      .select()
      .single();
    if (data) setGoals([data as LearningGoal, ...goals]);
    setNewGoal('');
    setGoalModal(false);
  }

  return (
    <div className="space-y-6">
      {/* Greeting */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-violet-600 via-indigo-600 to-blue-600 p-6 sm:p-8 text-white">
        <div className="absolute -right-10 -top-10 h-48 w-48 rounded-full bg-white/10" />
        <div className="absolute -bottom-16 right-24 h-40 w-40 rounded-full bg-white/5" />
        <div className="relative">
          <p className="text-sm text-violet-100">Welcome back,</p>
          <h1 className="mt-0.5 text-2xl sm:text-3xl font-bold">{profile.display_name}</h1>
          <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
            {rating !== null && (
              <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1.5">
                <Stars rating={Math.round(rating)} /> {rating.toFixed(1)}
              </span>
            )}
            {profile.headline && <span className="text-violet-100">{profile.headline}</span>}
          </div>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {stats.map((s) => (
          <button
            key={s.label}
            onClick={() => go(s.to)}
            className="group rounded-2xl bg-white p-4 sm:p-5 text-left shadow-sm ring-1 ring-slate-100 hover:shadow-md hover:-translate-y-0.5 transition-all"
          >
            <div className={`mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${s.tint} text-white`}>
              {s.icon}
            </div>
            <p className="text-2xl font-bold text-slate-900">{s.value}</p>
            <p className="text-xs text-slate-500 flex items-center gap-1">
              {s.label}
              <ArrowUpRight className="h-3 w-3 opacity-0 group-hover:opacity-100 transition-opacity" />
            </p>
          </button>
        ))}
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        {/* AI tip */}
        <div className="lg:col-span-2 rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-100 to-blue-100 text-violet-600">
              <Bot className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-semibold text-slate-900">AI tip of the day</h2>
              <p className="text-xs text-slate-500">Personalized to your skills</p>
            </div>
            <Button variant="secondary" onClick={askTip} disabled={tipBusy} className="ml-auto !px-3 !py-1.5 text-xs">
              <Sparkles className="h-3.5 w-3.5" />
              {tipBusy ? 'Thinking…' : 'Get tip'}
            </Button>
          </div>
          <p className="mt-4 text-sm leading-relaxed text-slate-600">
            {tip ?? 'Tap "Get tip" and Gemini will suggest your best next move based on what you teach and want to learn.'}
          </p>
        </div>

        {/* Quick actions */}
        <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
          <h2 className="font-semibold text-slate-900 mb-4">Quick actions</h2>
          <div className="space-y-2.5">
            <Button variant="secondary" className="w-full justify-start" onClick={() => go('discover')}>
              <Sparkles className="h-4 w-4" /> Find my matches
            </Button>
            <Button variant="secondary" className="w-full justify-start" onClick={() => go('messages')}>
              <MessageCircle className="h-4 w-4" /> Open messages
            </Button>
            <Button variant="secondary" className="w-full justify-start" onClick={() => setGoalModal(true)}>
              <Plus className="h-4 w-4" /> Add a learning goal
            </Button>
          </div>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Upcoming sessions */}
        <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-slate-900">Upcoming sessions</h2>
            <Link to="sessions" onGo={go} label="View all" />
          </div>
          {sessions.length === 0 ? (
            <p className="text-sm text-slate-500 py-4">No sessions scheduled yet. Book one from a match.</p>
          ) : (
            <ul className="space-y-3">
              {sessions.map((s) => (
                <li key={s.id} className="flex items-center gap-3 rounded-xl bg-slate-50 p-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-100 text-blue-600">
                    <CalendarDays className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-800">{s.title}</p>
                    <p className="text-xs text-slate-500">
                      {new Date(s.scheduled_at).toLocaleString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                      {' · '}{s.duration_minutes} min
                    </p>
                  </div>
                  <Badge color="blue" >{s.skill_name || 'Session'}</Badge>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Goals progress */}
        <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-slate-900">Learning progress</h2>
            <Link to="progress" onGo={go} label="View all" />
          </div>
          {goals.length === 0 ? (
            <p className="text-sm text-slate-500 py-4">Add a goal to start tracking your progress.</p>
          ) : (
            <ul className="space-y-4">
              {goals.slice(0, 4).map((g) => (
                <li key={g.id}>
                  <div className="flex items-center justify-between text-sm mb-1.5">
                    <span className="font-medium text-slate-700">{g.skill_name}</span>
                    <span className="text-slate-500">{g.progress}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-violet-500 to-blue-500 transition-all duration-500"
                      style={{ width: `${g.progress}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Add goal modal */}
      <Modal open={goalModal} onClose={() => setGoalModal(false)} title="New learning goal">
        <div className="space-y-4">
          <Field label="What do you want to learn?">
            <input className={inputCls} value={newGoal} onChange={(e) => setNewGoal(e.target.value)} placeholder="e.g. Watercolor painting" />
          </Field>
          <Field label="Target level">
            <select className={inputCls} value={goalTarget} onChange={(e) => setGoalTarget(e.target.value)}>
              {['Beginner', 'Intermediate', 'Proficient', 'Advanced', 'Expert'].map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
          </Field>
          <Button className="w-full" onClick={addGoal} disabled={!newGoal.trim()}>
            Add goal
          </Button>
        </div>
      </Modal>
    </div>
  );
}
