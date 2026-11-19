import { useEffect, useState } from 'react';
import { MessagesSquare, Plus, Search, MessageSquare, Trash2 } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { Avatar, Badge, Button, EmptyState, Field, inputCls, Modal, Spinner } from '../components/ui';
import { ForumPost, ForumReply } from '../lib/types';

const CATEGORIES = ['General', 'Find a partner', 'Success stories', 'Help & advice', 'Events'];

export default function Forum({ notify }: { notify: (m: string) => void }) {
  const { user, profile } = useAuth();
  const [posts, setPosts] = useState<ForumPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState('All');
  const [q, setQ] = useState('');
  const [modal, setModal] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [cat, setCat] = useState(CATEGORIES[0]);
  const [activePost, setActivePost] = useState<ForumPost | null>(null);
  const [replies, setReplies] = useState<ForumReply[]>([]);
  const [replyDraft, setReplyDraft] = useState('');

  async function loadPosts() {
    const { data } = await supabase
      .from('forum_posts')
      .select('*, profiles(display_name, avatar_url)')
      .order('created_at', { ascending: false });
    setPosts((data as unknown as ForumPost[]) ?? []);
    setLoading(false);
  }

  useEffect(() => {
    (async () => {
      await loadPosts();
      const channel = supabase
        .channel('forum-posts')
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'forum_posts' }, () => loadPosts())
        .subscribe();
      return () => {
        supabase.removeChannel(channel);
      };
    })();
  }, []);

  async function createPost() {
    if (!title.trim() || !user) return;
    const { error } = await supabase
      .from('forum_posts')
      .insert({ title: title.trim(), body: body.trim(), category: cat });
    if (error) {
      notify('Could not create the post — try again.');
    } else {
      setTitle('');
      setBody('');
      setModal(false);
      await loadPosts();
      notify('Your post is live in the community!');
    }
  }

  async function openPost(post: ForumPost) {
    setActivePost(post);
    const { data } = await supabase
      .from('forum_replies')
      .select('*, profiles(display_name, avatar_url)')
      .eq('post_id', post.id)
      .order('created_at', { ascending: true });
    setReplies((data as unknown as ForumReply[]) ?? []);
  }

  async function sendReply() {
    if (!replyDraft.trim() || !activePost || !user) return;
    const { error } = await supabase
      .from('forum_replies')
      .insert({ post_id: activePost.id, body: replyDraft.trim() });
    if (error) {
      notify('Reply failed — try again.');
      return;
    }
    setReplyDraft('');
    await openPost(activePost);
  }

  async function deletePost(post: ForumPost) {
    await supabase.from('forum_posts').delete().eq('id', post.id);
    setPosts((p) => p.filter((x) => x.id !== post.id));
    setActivePost(null);
  }

  async function deleteReply(reply: ForumReply) {
    await supabase.from('forum_replies').delete().eq('id', reply.id);
    if (activePost) await openPost(activePost);
  }

  const filtered = posts
    .filter((p) => category === 'All' || p.category === category)
    .filter((p) => (q ? `${p.title} ${p.body}`.toLowerCase().includes(q.toLowerCase()) : true));

  if (loading) return <Spinner label="Loading the community…" />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Community forum</h1>
          <p className="text-sm text-slate-500">Ask questions, find partners, celebrate wins.</p>
        </div>
        <Button onClick={() => setModal(true)}>
          <Plus className="h-4 w-4" /> New post
        </Button>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search discussions…"
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100 transition"
          />
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1">
          {['All', ...CATEGORIES].map((c) => (
            <button
              key={c}
              onClick={() => setCategory(c)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                category === c ? 'bg-gradient-to-r from-violet-600 to-blue-600 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon={<MessagesSquare className="h-6 w-6" />} title="No discussions here yet" hint="Be the first to start a conversation!" />
      ) : (
        <div className="grid gap-3">
          {filtered.map((p) => (
            <button
              key={p.id}
              onClick={() => openPost(p)}
              className="flex items-start gap-4 rounded-2xl bg-white p-5 text-left shadow-sm ring-1 ring-slate-100 hover:shadow-md hover:-translate-y-0.5 transition-all"
            >
              <Avatar name={p.profiles?.display_name ?? 'Member'} url={p.profiles?.avatar_url} size="md" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-semibold text-slate-900">{p.title}</p>
                  <Badge color="violet">{p.category}</Badge>
                </div>
                <p className="mt-1 line-clamp-2 text-sm text-slate-500">{p.body}</p>
                <p className="mt-2 text-xs text-slate-400">
                  {p.profiles?.display_name ?? 'Member'} · {new Date(p.created_at).toLocaleDateString()}
                </p>
              </div>
              <MessageSquare className="h-4 w-4 text-slate-300 shrink-0" />
            </button>
          ))}
        </div>
      )}

      {/* New post modal */}
      <Modal open={modal} onClose={() => setModal(false)} title="Start a discussion">
        <div className="space-y-4">
          <Field label="Title">
            <input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="What's on your mind?" />
          </Field>
          <Field label="Category">
            <select className={inputCls} value={cat} onChange={(e) => setCat(e.target.value)}>
              {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </Field>
          <Field label="Details">
            <textarea className={inputCls} rows={5} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Share context so the community can help…" />
          </Field>
          <Button className="w-full" onClick={createPost} disabled={!title.trim()}>Post to community</Button>
        </div>
      </Modal>

      {/* Post detail modal */}
      {activePost && (
        <Modal open wide onClose={() => setActivePost(null)} title={activePost.title}>
          <div className="space-y-5">
            <div className="flex items-center gap-3">
              <Avatar name={activePost.profiles?.display_name ?? 'Member'} url={activePost.profiles?.avatar_url} size="md" />
              <div>
                <p className="text-sm font-medium text-slate-800">{activePost.profiles?.display_name ?? 'Member'}</p>
                <p className="text-xs text-slate-400">{new Date(activePost.created_at).toLocaleString()}</p>
              </div>
              <div className="ml-auto flex items-center gap-2">
                <Badge color="violet">{activePost.category}</Badge>
                {activePost.user_id === user?.id && (
                  <button onClick={() => deletePost(activePost)} className="rounded-lg p-1.5 text-slate-300 hover:bg-rose-50 hover:text-rose-500" aria-label="Delete post">
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-600">{activePost.body}</p>

            <div className="border-t border-slate-100 pt-4">
              <h4 className="text-sm font-semibold text-slate-800 mb-3">{replies.length} {replies.length === 1 ? 'reply' : 'replies'}</h4>
              <div className="space-y-3">
                {replies.map((r) => (
                  <div key={r.id} className="flex items-start gap-3 rounded-xl bg-slate-50 p-3">
                    <Avatar name={r.profiles?.display_name ?? 'Member'} url={r.profiles?.avatar_url} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-slate-700">
                        {r.profiles?.display_name ?? 'Member'}
                        <span className="ml-2 font-normal text-slate-400">{new Date(r.created_at).toLocaleDateString()}</span>
                      </p>
                      <p className="text-sm text-slate-600">{r.body}</p>
                    </div>
                    {r.user_id === user?.id && (
                      <button onClick={() => deleteReply(r)} className="rounded-lg p-1 text-slate-300 hover:text-rose-500" aria-label="Delete reply">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <div className="mt-4 flex gap-2">
                <input
                  className={inputCls}
                  value={replyDraft}
                  onChange={(e) => setReplyDraft(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && sendReply()}
                  placeholder="Write a reply…"
                />
                <Button onClick={sendReply} disabled={!replyDraft.trim()}>Reply</Button>
              </div>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
