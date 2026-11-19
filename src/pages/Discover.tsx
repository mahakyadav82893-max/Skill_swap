import { useEffect, useState } from 'react';
import { Sparkles, Search, UserPlus, Check, X, RefreshCw, Bot, Handshake } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { callGemini, parseJsonLoose, computeMatchScore } from '../lib/ai';
import { Avatar, Badge, Button, EmptyState, Spinner, Stars } from '../components/ui';
import { UserSkill, Profile } from '../lib/types';

interface MatchCard {
  userId: string;
  profile: Profile;
  score: number;
  theyTeach: string[];
  youTeach: string[];
  connected: boolean;
}

interface AISummary {
  headline: string;
  reason: string;
}

export default function Discover({ notify }: { notify: (m: string) => void }) {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [cards, setCards] = useState<MatchCard[]>([]);
  const [search, setSearch] = useState('');
  const [summaries, setSummaries] = useState<Record<string, string>>({});
  const [summariesBusy, setSummariesBusy] = useState(false);
  const [connecting, setConnecting] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const [mine, allSkills, profiles, myMatches] = await Promise.all([
        supabase.from('user_skills').select('*').eq('user_id', user.id),
        supabase.from('user_skills').select('*').neq('user_id', user.id),
        supabase.from('profiles').select('*').neq('id', user.id),
        supabase.from('matches').select('*').eq('user_id', user.id),
      ]);
      const mySkills = (mine.data as UserSkill[]) ?? [];
      const skillsByUser = new Map<string, UserSkill[]>();
      ((allSkills.data as UserSkill[]) ?? []).forEach((s) => {
        const list = skillsByUser.get(s.user_id) ?? [];
        list.push(s);
        skillsByUser.set(s.user_id, list);
      });
      const connectedIds = new Set(
        ((myMatches.data as { matched_user_id: string; status: string }[]) ?? [])
          .filter((m) => m.status === 'connected')
          .map((m) => m.matched_user_id),
      );

      const built: MatchCard[] = (((profiles.data as Profile[]) ?? []) as Profile[])
        .map((p) => {
          const theirSkills = skillsByUser.get(p.id) ?? [];
          const { score, theyTeach, youTeach } = computeMatchScore(mySkills, theirSkills);
          return {
            userId: p.id,
            profile: p,
            score,
            theyTeach,
            youTeach,
            connected: connectedIds.has(p.id),
          };
        })
        .sort((a, b) => b.score - a.score);

      setCards(built);
      setLoading(false);
    })();
  }, [user]);

  const visible = cards
    .filter((c) => {
      const q = search.trim().toLowerCase();
      if (!q) return true;
      const hay = [
        c.profile.display_name,
        c.profile.headline ?? '',
        ...c.theyTeach,
        ...c.youTeach,
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    })
    .slice(0, 24);

  async function aiExplain() {
    setSummariesBusy(true);
    const top = visible.filter((c) => c.score > 0).slice(0, 5);
    if (top.length === 0) {
      setSummariesBusy(false);
      return;
    }
    const text = await callGemini(
      `For each pair below, explain in one short friendly sentence why these two SkillSwap members are a good match. Return JSON: {"matches":[{"id":"<id>","reason":"<sentence>"}]}\nPairs: ${top
        .map((c) => `id=${c.userId}, teaches=${c.theyTeach.join('/') || 'nothing relevant'}, wants=${c.youTeach.join('/') || 'nothing relevant'}`)
        .join('; ')}`,
      true,
    );
    const parsed = parseJsonLoose<{ matches: { id: string; reason: string }[] }>(text);
    if (parsed?.matches) {
      const map: Record<string, string> = {};
      parsed.matches.forEach((m) => (map[m.id] = m.reason));
      setSummaries(map);
    }
    setSummariesBusy(false);
  }

  async function connect(c: MatchCard) {
    if (!user) return;
    setConnecting(c.userId);
    // upsert match row
    await supabase.from('matches').upsert(
      {
        user_id: user.id,
        matched_user_id: c.userId,
        score: c.score,
        status: 'connected',
        shared_skills: { theyTeach: c.theyTeach, youTeach: c.youTeach },
      },
      { onConflict: 'user_id,matched_user_id' },
    );
    // ensure conversation exists (either direction satisfies unique pair)
    const existing = await supabase
      .from('conversations')
      .select('id')
      .or(`and(user1_id.eq.${user.id},user2_id.eq.${c.userId}),and(user1_id.eq.${c.userId},user2_id.eq.${user.id})`)
      .maybeSingle();
    let convoId = existing.data?.id as string | undefined;
    if (!convoId) {
      const a = user.id < c.userId ? user.id : c.userId;
      const b = user.id < c.userId ? c.userId : user.id;
      const { data } = await supabase
        .from('conversations')
        .insert({ user1_id: a, user2_id: b })
        .select('id')
        .single();
      convoId = data?.id;
    }
    setConnecting(null);
    setCards((cs) => cs.map((x) => (x.userId === c.userId ? { ...x, connected: true } : x)));
    notify(convoId ? `Connected with ${c.profile.display_name}! Open Messages to say hi.` : `Connected with ${c.profile.display_name}!`);
  }

  if (loading) return <Spinner label="Finding your best matches…" />;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Discover matches</h1>
          <p className="text-sm text-slate-500">People whose skills complement yours — teach one, learn another.</p>
        </div>
        <Button variant="secondary" className="sm:ml-auto" onClick={aiExplain} disabled={summariesBusy}>
          <Bot className="h-4 w-4" />
          {summariesBusy ? 'Analyzing…' : 'AI match insights'}
        </Button>
      </div>

      <div className="relative">
        <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by name or skill…"
          className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100 transition"
        />
      </div>

      {visible.length === 0 ? (
        <EmptyState
          icon={<Sparkles className="h-6 w-6" />}
          title="No matches yet"
          hint="Add the skills you offer and want on the My Skills page — matching works best once your list is in."
        />
      ) : (
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {visible.map((c) => (
            <div
              key={c.userId}
              className="flex flex-col rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100 hover:shadow-md transition-shadow"
            >
              <div className="flex items-start gap-3">
                <Avatar name={c.profile.display_name} url={c.profile.avatar_url} size="lg" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-slate-900">{c.profile.display_name}</p>
                  <p className="truncate text-xs text-slate-500">{c.profile.headline || c.profile.location || 'SkillSwap member'}</p>
                  {c.score > 0 && (
                    <div className="mt-1.5">
                      <Badge color={c.score >= 80 ? 'green' : c.score >= 40 ? 'blue' : 'gray'}>
                        <Sparkles className="h-3 w-3" /> {c.score}% match
                      </Badge>
                    </div>
                  )}
                </div>
              </div>

              {(c.theyTeach.length > 0 || c.youTeach.length > 0) && (
                <div className="mt-4 space-y-2 text-xs">
                  {c.theyTeach.length > 0 && (
                    <p className="flex items-start gap-1.5 text-slate-600">
                      <Handshake className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                      <span><span className="font-medium">They teach:</span> {c.theyTeach.join(', ')}</span>
                    </p>
                  )}
                  {c.youTeach.length > 0 && (
                    <p className="flex items-start gap-1.5 text-slate-600">
                      <RefreshCw className="mt-0.5 h-3.5 w-3.5 shrink-0 text-violet-500" />
                      <span><span className="font-medium">You teach:</span> {c.youTeach.join(', ')}</span>
                    </p>
                  )}
                </div>
              )}

              {summaries[c.userId] && (
                <p className="mt-3 rounded-xl bg-gradient-to-br from-violet-50 to-blue-50 border border-violet-100 p-3 text-xs leading-relaxed text-slate-700">
                  <Bot className="mr-1.5 inline h-3.5 w-3.5 text-violet-500" />
                  {summaries[c.userId]}
                </p>
              )}

              <div className="mt-auto pt-4">
                {c.connected ? (
                  <div className="flex items-center justify-center gap-2 rounded-xl bg-emerald-50 py-2.5 text-sm font-semibold text-emerald-600">
                    <Check className="h-4 w-4" /> Connected
                  </div>
                ) : (
                  <Button
                    className="w-full"
                    onClick={() => connect(c)}
                    disabled={connecting === c.userId}
                  >
                    <UserPlus className="h-4 w-4" />
                    {connecting === c.userId ? 'Connecting…' : 'Connect & chat'}
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
