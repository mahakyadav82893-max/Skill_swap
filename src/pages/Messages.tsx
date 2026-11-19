import { useEffect, useRef, useState } from 'react';
import { MessageCircle, Send, ArrowLeft, CalendarPlus } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { Avatar, Button, EmptyState, Spinner, inputCls } from '../components/ui';
import { Conversation, Message, Profile, Session } from '../lib/types';

interface Thread {
  convo: Conversation;
  other: Profile;
  lastMessage?: string;
  lastAt?: string;
}

export default function Messages({
  notify,
  activeId,
  setActiveId,
}: {
  notify: (m: string) => void;
  activeId: string | null;
  setActiveId: (id: string | null) => void;
}) {
  const { user } = useAuth();
  const [threads, setThreads] = useState<Thread[]>([]);
  const [loading, setLoading] = useState(true);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [scheduleFor, setScheduleFor] = useState<Thread | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data: convos } = await supabase
        .from('conversations')
        .select('*')
        .or(`user1_id.eq.${user.id},user2_id.eq.${user.id}`)
        .order('created_at', { ascending: false });
      const list = (convos as Conversation[]) ?? [];
      if (list.length === 0) {
        setThreads([]);
        setLoading(false);
        return;
      }
      const otherIds = list.map((c) => (c.user1_id === user.id ? c.user2_id : c.user1_id));
      const { data: profs } = await supabase
        .from('profiles')
        .select('*')
        .in('id', otherIds);
      const profMap = new Map(((profs as Profile[]) ?? []).map((p) => [p.id, p]));
      const { data: lastMsgs } = await supabase
        .from('messages')
        .select('conversation_id, body, created_at')
        .in('conversation_id', list.map((c) => c.id))
        .order('created_at', { ascending: false });
      const lastMap = new Map<string, Message>();
      ((lastMsgs as Message[]) ?? []).forEach((m) => {
        if (!lastMap.has(m.conversation_id)) lastMap.set(m.conversation_id, m);
      });
      setThreads(
        list.map((c) => {
          const otherId = c.user1_id === user.id ? c.user2_id : c.user1_id;
          const last = lastMap.get(c.id);
          return {
            convo: c,
            other: profMap.get(otherId) ?? { id: otherId, display_name: 'Member', avatar_url: null, bio: null, headline: null, location: null, created_at: '' },
            lastMessage: last?.body,
            lastAt: last?.created_at,
          };
        }),
      );
      setLoading(false);
    })();
  }, [user]);

  // real-time messages for active thread
  useEffect(() => {
    if (!activeId || !user) return;
    setMessages([]);
    (async () => {
      const { data } = await supabase
        .from('messages')
        .select('*')
        .eq('conversation_id', activeId)
        .order('created_at', { ascending: true });
      setMessages((data as Message[]) ?? []);
    })();

    const channel = supabase
      .channel(`convo-${activeId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `conversation_id=eq.${activeId}` },
        (payload) => {
          const m = payload.new as Message;
          setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [activeId, user]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  async function send() {
    if (!draft.trim() || !user || !activeId || sending) return;
    setSending(true);
    const body = draft.trim();
    setDraft('');
    const { error } = await supabase
      .from('messages')
      .insert({ conversation_id: activeId, sender_id: user.id, body });
    if (error) {
      notify('Message failed to send — please try again.');
      setDraft(body);
    }
    setSending(false);
  }

  const active = threads.find((t) => t.convo.id === activeId) ?? null;

  if (loading) return <Spinner label="Loading conversations…" />;

  if (threads.length === 0) {
    return (
      <EmptyState
        icon={<MessageCircle className="h-6 w-6" />}
        title="No conversations yet"
        hint="Connect with a match on the Discover page to start chatting."
      />
    );
  }

  return (
    <div className="rounded-2xl bg-white shadow-sm ring-1 ring-slate-100 overflow-hidden h-[calc(100vh-13rem)] min-h-[480px]">
      <div className="flex h-full">
        {/* Thread list */}
        <div className={`w-full sm:w-72 border-r border-slate-100 flex-col ${activeId ? 'hidden sm:flex' : 'flex'}`}>
          <div className="px-4 py-3.5 border-b border-slate-100">
            <h1 className="font-semibold text-slate-900">Messages</h1>
          </div>
          <div className="flex-1 overflow-y-auto">
            {threads.map((t) => (
              <button
                key={t.convo.id}
                onClick={() => setActiveId(t.convo.id)}
                className={`flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50 transition-colors ${activeId === t.convo.id ? 'bg-violet-50' : ''}`}
              >
                <Avatar name={t.other.display_name} url={t.other.avatar_url} size="md" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-800">{t.other.display_name}</p>
                  <p className="truncate text-xs text-slate-500">
                    {t.lastMessage ?? 'Say hello to start the swap!'}
                  </p>
                </div>
                {t.lastAt && (
                  <span className="text-[10px] text-slate-400 shrink-0">
                    {new Date(t.lastAt).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Chat pane */}
        {active && (
          <div className={`flex-1 flex flex-col ${activeId ? 'flex' : 'hidden sm:flex'}`}>
            <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-3">
              <button className="sm:hidden p-1.5 rounded-lg hover:bg-slate-100" onClick={() => setActiveId(null)} aria-label="Back">
                <ArrowLeft className="h-5 w-5 text-slate-500" />
              </button>
              <Avatar name={active.other.display_name} url={active.other.avatar_url} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-slate-900">{active.other.display_name}</p>
              </div>
              <Button variant="secondary" className="!px-3 !py-1.5 text-xs" onClick={() => setScheduleFor(active)}>
                <CalendarPlus className="h-3.5 w-3.5" /> Schedule
              </Button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3 bg-slate-50/50">
              {messages.length === 0 && (
                <p className="text-center text-xs text-slate-400 pt-8">No messages yet — break the ice!</p>
              )}
              {messages.map((m) => {
                const mine = m.sender_id === user?.id;
                return (
                  <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-[75%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                        mine
                          ? 'bg-gradient-to-r from-violet-600 to-blue-600 text-white rounded-br-md'
                          : 'bg-white text-slate-700 ring-1 ring-slate-100 rounded-bl-md'
                      }`}
                    >
                      {m.body}
                      <p className={`mt-1 text-[10px] ${mine ? 'text-violet-100' : 'text-slate-400'}`}>
                        {new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </p>
                    </div>
                  </div>
                );
              })}
              <div ref={bottomRef} />
            </div>

            <div className="border-t border-slate-100 p-3 flex items-center gap-2">
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && send()}
                placeholder="Type a message…"
                className={inputCls}
              />
              <Button onClick={send} disabled={!draft.trim() || sending} className="!px-3.5">
                <Send className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </div>

      {scheduleFor && (
        <ScheduleModal
          other={scheduleFor.other}
          onClose={() => setScheduleFor(null)}
          onDone={(msg) => {
            setScheduleFor(null);
            notify(msg);
          }}
        />
      )}
    </div>
  );
}

export function ScheduleModal({
  other,
  preset,
  onClose,
  onDone,
}: {
  other: Profile;
  preset?: Partial<Session>;
  onClose: () => void;
  onDone: (msg: string) => void;
}) {
  const [title, setTitle] = useState(preset?.title ?? `Skill swap with ${other.display_name}`);
  const [skill, setSkill] = useState(preset?.skill_name ?? '');
  const [when, setWhen] = useState('');
  const [dur, setDur] = useState(60);
  const [busy, setBusy] = useState(false);

  async function create() {
    if (!when) return;
    setBusy(true);
    const { error } = await supabase.from('sessions').insert({
      title,
      skill_name: skill,
      guest_id: other.id,
      scheduled_at: new Date(when).toISOString(),
      duration_minutes: dur,
    });
    setBusy(false);
    onDone(error ? 'Could not schedule the session — try again.' : `Session with ${other.display_name} scheduled!`);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
        <h3 className="font-semibold text-slate-900">Schedule a session with {other.display_name}</h3>
        <div className="mt-4 space-y-4">
          <label className="block">
            <span className="block text-sm font-medium text-slate-700 mb-1.5">Title</span>
            <input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} />
          </label>
          <label className="block">
            <span className="block text-sm font-medium text-slate-700 mb-1.5">Skill focus</span>
            <input className={inputCls} value={skill} onChange={(e) => setSkill(e.target.value)} placeholder="e.g. Spanish conversation" />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="block text-sm font-medium text-slate-700 mb-1.5">Date & time</span>
              <input type="datetime-local" className={inputCls} value={when} onChange={(e) => setWhen(e.target.value)} />
            </label>
            <label className="block">
              <span className="block text-sm font-medium text-slate-700 mb-1.5">Minutes</span>
              <select className={inputCls} value={dur} onChange={(e) => setDur(Number(e.target.value))}>
                {[30, 45, 60, 90, 120].map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </label>
          </div>
          <Button className="w-full" onClick={create} disabled={!when || busy}>
            {busy ? 'Scheduling…' : 'Schedule session'}
          </Button>
        </div>
      </div>
    </div>
  );
}
