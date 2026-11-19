import { useEffect, useState } from 'react';
import { Plus, Trash2, Upload, GraduationCap, Search, HandHeart, BookOpen } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { Avatar, Badge, Button, EmptyState, Field, inputCls, Modal, readFileAsDataUrl, Spinner } from '../components/ui';
import { CATEGORIES, PROFICIENCY_LEVELS, UserSkill } from '../lib/types';

export default function Skills() {
  const { user, profile, refreshProfile } = useAuth();
  const [skills, setSkills] = useState<UserSkill[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState<'offer' | 'want' | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [level, setLevel] = useState(PROFICIENCY_LEVELS[0]);
  const [desc, setDesc] = useState('');
  const [editOpen, setEditOpen] = useState(false);
  const [headline, setHeadline] = useState('');
  const [bio, setBio] = useState('');
  const [location, setLocation] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data } = await supabase
        .from('user_skills')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });
      setSkills((data as UserSkill[]) ?? []);
      setLoading(false);
    })();
  }, [user]);

  useEffect(() => {
    if (profile) {
      setHeadline(profile.headline ?? '');
      setBio(profile.bio ?? '');
      setLocation(profile.location ?? '');
    }
  }, [profile]);

  async function addSkill() {
    if (!user || !name.trim() || !modal) return;
    const { data } = await supabase
      .from('user_skills')
      .insert({
        kind: modal,
        skill_name: name.trim(),
        category,
        proficiency: level,
        description: desc.trim(),
      })
      .select()
      .single();
    if (data) setSkills([data as UserSkill, ...skills]);
    setName('');
    setDesc('');
    setModal(null);
  }

  async function removeSkill(id: string) {
    await supabase.from('user_skills').delete().eq('id', id);
    setSkills((s) => s.filter((x) => x.id !== id));
  }

  async function saveProfile() {
    setSavingProfile(true);
    await supabase.from('profiles').update({ headline, bio, location }).eq('id', user!.id);
    await refreshProfile();
    setSavingProfile(false);
    setEditOpen(false);
  }

  async function onAvatar(e: React.ChangeEvent<HTMLInputElement>) {
    const dataUrl = await readFileAsDataUrl(e);
    if (!dataUrl || !user) return;
    await supabase.from('profiles').update({ avatar_url: dataUrl }).eq('id', user.id);
    await refreshProfile();
  }

  if (loading || !profile) return <Spinner label="Loading your skills…" />;

  const offers = skills.filter((s) => s.kind === 'offer');
  const wants = skills.filter((s) => s.kind === 'want');

  return (
    <div className="space-y-6">
      {/* Profile card */}
      <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
          <div className="relative">
            <Avatar name={profile.display_name} url={profile.avatar_url} size="xl" />
            <label className="absolute -bottom-1 -right-1 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-violet-600 text-white shadow hover:bg-violet-700 transition-colors">
              <Upload className="h-3.5 w-3.5" />
              <input type="file" accept="image/*" className="hidden" onChange={onAvatar} />
            </label>
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-bold text-slate-900">{profile.display_name}</h1>
            <p className="text-sm text-slate-500">{profile.headline || 'Add a headline to introduce yourself'}</p>
            <p className="mt-1 text-xs text-slate-400">{profile.location || 'Set your location'}</p>
          </div>
          <Button variant="secondary" onClick={() => setEditOpen(true)}>Edit profile</Button>
        </div>
        {profile.bio && <p className="mt-4 text-sm leading-relaxed text-slate-600">{profile.bio}</p>}
      </div>

      {/* Skills */}
      <SkillSection
        title="Skills I can teach"
        icon={<HandHeart className="h-5 w-5" />}
        items={offers}
        onAdd={() => setModal('offer')}
        onRemove={removeSkill}
      />
      <SkillSection
        title="Skills I want to learn"
        icon={<BookOpen className="h-5 w-5" />}
        items={wants}
        onAdd={() => setModal('want')}
        onRemove={removeSkill}
      />

      {/* Edit profile modal */}
      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Edit profile">
        <div className="space-y-4">
          <Field label="Headline">
            <input className={inputCls} value={headline} onChange={(e) => setHeadline(e.target.value)} placeholder="e.g. Illustrator learning Spanish" />
          </Field>
          <Field label="About me">
            <textarea className={inputCls} rows={4} value={bio} onChange={(e) => setBio(e.target.value)} placeholder="Tell the community about yourself…" />
          </Field>
          <Field label="Location">
            <input className={inputCls} value={location} onChange={(e) => setLocation(e.target.value)} placeholder="City, Country" />
          </Field>
          <Button className="w-full" onClick={saveProfile} disabled={savingProfile}>
            {savingProfile ? 'Saving…' : 'Save profile'}
          </Button>
        </div>
      </Modal>

      {/* Add skill modal */}
      <Modal
        open={modal !== null}
        onClose={() => setModal(null)}
        title={modal === 'offer' ? 'Add a skill you teach' : 'Add a skill you want to learn'}
      >
        <div className="space-y-4">
          <Field label="Skill">
            <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Public speaking" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Category">
              <select className={inputCls} value={category} onChange={(e) => setCategory(e.target.value)}>
                {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
              </select>
            </Field>
            <Field label="Your level">
              <select className={inputCls} value={level} onChange={(e) => setLevel(e.target.value)}>
                {PROFICIENCY_LEVELS.map((l) => <option key={l}>{l}</option>)}
              </select>
            </Field>
          </div>
          <Field label="Short description (optional)">
            <textarea className={inputCls} rows={3} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="What exactly can you teach or hope to learn?" />
          </Field>
          <Button className="w-full" onClick={addSkill} disabled={!name.trim()}>Add skill</Button>
        </div>
      </Modal>
    </div>
  );
}

function SkillSection({
  title,
  icon,
  items,
  onAdd,
  onRemove,
}: {
  title: string;
  icon: React.ReactNode;
  items: UserSkill[];
  onAdd: () => void;
  onRemove: (id: string) => void;
}) {
  const [q, setQ] = useState('');
  const filtered = items.filter((s) => s.skill_name.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-100 to-blue-100 text-violet-600">
          {icon}
        </div>
        <h2 className="font-semibold text-slate-900">{title}</h2>
        <div className="ml-auto flex items-center gap-2">
          {items.length > 3 && (
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Filter…"
                className="w-28 rounded-lg border border-slate-200 py-1.5 pl-8 pr-2 text-xs outline-none focus:border-violet-400"
              />
            </div>
          )}
          <Button variant="secondary" onClick={onAdd} className="!px-3 !py-1.5 text-xs">
            <Plus className="h-3.5 w-3.5" /> Add
          </Button>
        </div>
      </div>
      {filtered.length === 0 ? (
        <p className="text-sm text-slate-500 py-2">Nothing here yet — add your first skill.</p>
      ) : (
        <div className="flex flex-wrap gap-2.5">
          {filtered.map((s) => (
            <div
              key={s.id}
              className="group flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 py-2 pl-3 pr-1.5 hover:border-violet-200 transition-colors"
            >
              <div>
                <p className="text-sm font-medium text-slate-800">{s.skill_name}</p>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <Badge color="gray">{s.category}</Badge>
                  <Badge color={s.kind === 'offer' ? 'green' : 'blue'}>{s.proficiency}</Badge>
                </div>
              </div>
              <button
                onClick={() => onRemove(s.id)}
                className="ml-1 rounded-lg p-1.5 text-slate-300 hover:bg-rose-50 hover:text-rose-500 transition-colors"
                aria-label={`Remove ${s.skill_name}`}
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
