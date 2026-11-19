import { useEffect, useState } from 'react';
import { CalendarDays, CheckCircle2, XCircle, ExternalLink, Star, Plus, Video } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { Avatar, Badge, Button, EmptyState, Modal, Field, inputCls, Stars, Spinner } from '../components/ui';
import { Profile, Review, Session } from '../lib/types';
import { ScheduleModal } from './Messages';

export default function Sessions({ notify }: { notify: (m: string) => void }) {
  const { user } = useAuth();
  const [sessions, setSessions] = useState<Session[]>([]);
  const [profiles, setProfiles] = useState<Record<string, Profile>>({});
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [partners, setPartners] = useState<Profile[]>([]);
  const [reviewFor, setReviewFor] = useState<Session | null>(null);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const [s, r] = await Promise.all([
        supabase.from('sessions').select('*').or(`host_id.eq.${user.id},guest_id.eq.${user.id}`).order('scheduled_at', { ascending: true }),
        supabase.from('reviews').select('*').or(`reviewer_id.eq.${user.id},reviewee_id.eq.${user.id}`),
      ]);
      const list = (s.data as Session[]) ?? [];
      setSessions(list);
      setReviews((r.data as Review[]) ?? []);

      const otherIds = [...new Set(list.map((x) => (x.host_id === user.id ? x.guest_id : x.host_id)))];
      if (otherIds.length > 0) {
        const { data: profs } = await supabase.from('profiles').select('*').in('id', otherIds);
        const map: Record<string, Profile> = {};
        ((profs as Profile[]) ?? []).forEach((p) => (map[p.id] = p));
        setProfiles(map);
        setPartners(Object.values(map));
      }
      setLoading(false);
    })();
  }, [user]);

  async function setStatus(s: Session, status: Session['status']) {
    await supabase.from('sessions').update({ status }).eq('id', s.id);
    setSessions((list) => list.map((x) => (x.id === s.id ? { ...x, status } : x)));
  }

  if (loading) return <Spinner label="Loading sessions…" />;

  const now = Date.now();
  const upcoming = sessions.filter((s) => s.status === 'scheduled' && new Date(s.scheduled_at).getTime() >= now);
  const past = sessions.filter((s) => s.status !== 'scheduled' || new Date(s.scheduled_at).getTime() < now);
  const alreadyReviewed = (s: Session) => reviews.some((r) => r.session_id === s.id);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Sessions</h1>
          <p className="text-sm text-slate-500">Plan, join, and review your skill-swap meetings.</p>
        </div>
        {partners.length > 0 && (
          <Button onClick={() => setScheduleOpen(true)}>
            <Plus className="h-4 w-4" /> New session
          </Button>
        )}
      </div>

      {sessions.length === 0 ? (
        <EmptyState
          icon={<CalendarDays className="h-6 w-6" />}
          title="No sessions yet"
          hint="Open a conversation and tap Schedule, or connect with someone on Discover first."
        />
      ) : (
        <div className="space-y-4">
          <Section title="Upcoming" items={upcoming} profiles={profiles} user={user!}
            actions={(s) => (
              <div className="flex flex-wrap gap-2">
                {s.meeting_url && (
                  <a href={s.meeting_url} target="_blank" rel="noreferrer">
                    <Button variant="secondary" className="!px-3 !py-1.5 text-xs"><Video className="h-3.5 w-3.5" /> Join link</Button>
                  </a>
                )}
                <Button variant="secondary" className="!px-3 !py-1.5 text-xs" onClick={() => setStatus(s, 'completed')}>
                  <CheckCircle2 className="h-3.5 w-3.5" /> Mark done
                </Button>
                <Button variant="danger" className="!px-3 !py-1.5 text-xs" onClick={() => setStatus(s, 'cancelled')}>
                  <XCircle className="h-3.5 w-3.5" /> Cancel
                </Button>
              </div>
            )}
          />
          <Section title="Past & cancelled" items={past} profiles={profiles} user={user!}
            actions={(s) =>
              s.status === 'completed' && !alreadyReviewed(s) ? (
                <Button variant="secondary" className="!px-3 !py-1.5 text-xs" onClick={() => setReviewFor(s)}>
                  <Star className="h-3.5 w-3.5" /> Leave review
                </Button>
              ) : s.status === 'completed' ? (
                <Badge color="green">Reviewed</Badge>
              ) : null
            }
          />
        </div>
      )}

      {partners.length > 0 && (
        <ScheduleModal
          other={partners[0]}
          onClose={() => setScheduleOpen(false)}
          onDone={(msg) => {
            setScheduleOpen(false);
            notify(msg);
            if (user) {
              supabase
                .from('sessions')
                .select('*')
                .or(`host_id.eq.${user.id},guest_id.eq.${user.id}`)
                .order('scheduled_at', { ascending: true })
                .then(({ data }) => setSessions((data as Session[]) ?? []));
            }
          }}
        />
      )}

      {reviewFor && (
        <ReviewModal
          session={reviewFor}
          partner={profiles[reviewFor.host_id === user?.id ? reviewFor.guest_id : reviewFor.host_id]}
          onClose={() => setReviewFor(null)}
          onDone={(msg) => {
            setReviewFor(null);
            notify(msg);
          }}
        />
      )}
    </div>
  );
}

function Section({
  title,
  items,
  profiles,
  user,
  actions,
}: {
  title: string;
  items: Session[];
  profiles: Record<string, Profile>;
  user: string;
  actions: (s: Session) => React.ReactNode;
}) {
  if (items.length === 0) return null;
  return (
    <div>
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-400">{title}</h2>
      <div className="grid gap-3">
        {items.map((s) => {
          const otherId = s.host_id === user ? s.guest_id : s.host_id;
          const other = profiles[otherId];
          return (
            <div key={s.id} className="flex flex-col sm:flex-row sm:items-center gap-4 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
              {other && <Avatar name={other.display_name} url={other.avatar_url} size="lg" />}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-semibold text-slate-900">{s.title}</p>
                  <Badge color={s.status === 'scheduled' ? 'blue' : s.status === 'completed' ? 'green' : 'gray'}>
                    {s.status}
                  </Badge>
                </div>
                <p className="mt-0.5 text-sm text-slate-500">
                  with {other?.display_name ?? 'member'} · {new Date(s.scheduled_at).toLocaleString([], {
                    weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
                  })} · {s.duration_minutes} min
                </p>
                {s.skill_name && <p className="mt-1 text-xs text-violet-600 font-medium">Focus: {s.skill_name}</p>}
              </div>
              <div className="flex shrink-0">{actions(s)}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ReviewModal({
  session,
  partner,
  onClose,
  onDone,
}: {
  session: Session;
  partner?: Profile;
  onClose: () => void;
  onDone: (msg: string) => void;
}) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!partner || rating === 0) return;
    setBusy(true);
    const { error } = await supabase.from('reviews').insert({
      reviewee_id: partner.id,
      session_id: session.id,
      rating,
      comment: comment.trim(),
    });
    setBusy(false);
    onDone(error ? 'Could not save the review — try again.' : `Review for ${partner.display_name} saved. Thank you!`);
  }

  return (
    <Modal open onClose={onClose} title={`Review ${partner?.display_name ?? 'partner'}`}>
      <div className="space-y-4">
        <div className="flex justify-center gap-2">
          {[1, 2, 3, 4, 5].map((i) => (
            <button key={i} onClick={() => setRating(i)} className="transition-transform hover:scale-110" aria-label={`${i} stars`}>
              <svg className={`h-9 w-9 ${i <= rating ? 'text-amber-400' : 'text-slate-200'}`} fill="currentColor" viewBox="0 0 20 20">
                <path d="M9.05 2.93c.3-.92 1.6-.92 1.9 0l1.07 3.29a1 1 0 00.95.69h3.46c.97 0 1.37 1.24.59 1.81l-2.8 2.03a1 1 0 00-.36 1.12l1.07 3.29c.3.92-.76 1.69-1.54 1.12l-2.8-2.03a1 1 0 00-1.18 0l-2.8 2.03c-.78.57-1.84-.2-1.54-1.12l1.07-3.29a1 1 0 00-.36-1.12L2.98 8.72c-.78-.57-.38-1.81.59-1.81h3.46a1 1 0 00.95-.69l1.07-3.29z" />
              </svg>
            </button>
          ))}
        </div>
        <Field label="How did it go?">
          <textarea className={inputCls} rows={3} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Share what you learned or taught…" />
        </Field>
        <Button className="w-full" onClick={submit} disabled={rating === 0 || busy}>
          {busy ? 'Saving…' : 'Submit review'}
        </Button>
      </div>
    </Modal>
  );
}
