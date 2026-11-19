import { useEffect, useState } from 'react';
import { Target, Plus, Trash2, PauseCircle, PlayCircle, CheckCircle2, Bot, Sparkles, Route } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { callGemini, parseJsonLoose, localRecommendations } from '../lib/ai';
import { Badge, Button, EmptyState, Field, inputCls, Modal, Spinner } from '../components/ui';
import { LearningGoal, RoadmapStep, UserSkill } from '../lib/types';

export default function Progress({ notify }: { notify: (m: string) => void }) {
  const { user, profile } = useAuth();
  const [goals, setGoals] = useState<LearningGoal[]>([]);
  const [skills, setSkills] = useState<UserSkill[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [name, setName] = useState('');
  const [target, setTarget] = useState('Proficient');
  const [roadmap, setRoadmap] = useState<Record<string, RoadmapStep[]>>({});
  const [roadmapBusy, setRoadmapBusy] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const [g, s] = await Promise.all([
        supabase.from('learning_goals').select('*').eq('user_id', user.id).order('created_at', { ascending: false }),
        supabase.from('user_skills').select('*').eq('user_id', user.id).eq('kind', 'want'),
      ]);
      setGoals((g.data as LearningGoal[]) ?? []);
      setSkills((s.data as UserSkill[]) ?? []);
      setLoading(false);
    })();
  }, [user]);

  async function updateProgress(goal: LearningGoal, progress: number) {
    const status = progress >= 100 ? 'completed' : goal.status === 'completed' ? 'active' : goal.status;
    await supabase.from('learning_goals').update({ progress, status }).eq('id', goal.id);
    setGoals((gs) => gs.map((g) => (g.id === goal.id ? { ...g, progress, status } : g)));
    if (progress >= 100) notify(`You completed your goal: ${goal.skill_name}!`);
  }

  async function togglePause(goal: LearningGoal) {
    const status = goal.status === 'paused' ? 'active' : 'paused';
    await supabase.from('learning_goals').update({ status }).eq('id', goal.id);
    setGoals((gs) => gs.map((g) => (g.id === goal.id ? { ...g, status } : g)));
  }

  async function removeGoal(id: string) {
    await supabase.from('learning_goals').delete().eq('id', id);
    setGoals((gs) => gs.filter((g) => g.id !== id));
  }

  async function addGoal() {
    if (!name.trim() || !user) return;
    const { data } = await supabase
      .from('learning_goals')
      .insert({ skill_name: name.trim(), target_level: target })
      .select()
      .single();
    if (data) setGoals([data as LearningGoal, ...goals]);
    setName('');
    setModal(false);
  }

  async function generateRoadmap(goal: LearningGoal) {
    setRoadmapBusy(goal.id);
    const offerList = skills.filter((s) => s.kind === 'offer').map((s) => s.skill_name).join(', ');
    const text = await callGemini(
      `Create a personalized step-by-step learning roadmap for "${goal.skill_name}" targeting level "${goal.target_level}". The learner already teaches: ${offerList || 'nothing listed yet'}. Return JSON: {"steps":[{"title":"...","description":"...","duration":"e.g. 2 weeks"}]} with 4-6 practical steps.`,
      true,
    );
    const parsed = parseJsonLoose<{ steps: RoadmapStep[] }>(text);
    if (parsed?.steps?.length) {
      setRoadmap((r) => ({ ...r, [goal.id]: parsed.steps }));
    } else {
      setRoadmap((r) => ({
        ...r,
        [goal.id]: fallbackRoadmap(goal.skill_name),
      }));
    }
    setRoadmapBusy(null);
  }

  if (loading || !profile) return <Spinner label="Loading your progress…" />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Learning progress</h1>
          <p className="text-sm text-slate-500">Track goals and let AI chart the path.</p>
        </div>
        <Button onClick={() => setModal(true)}>
          <Plus className="h-4 w-4" /> New goal
        </Button>
      </div>

      {goals.length === 0 ? (
        <EmptyState
          icon={<Target className="h-6 w-6" />}
          title="No learning goals yet"
          hint="Add a skill you want to master, then generate an AI roadmap for it."
          action={<Button onClick={() => setModal(true)}><Plus className="h-4 w-4" /> Add your first goal</Button>}
        />
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {goals.map((g) => (
            <div key={g.id} className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-slate-900">{g.skill_name}</p>
                  <div className="mt-1 flex items-center gap-2">
                    <Badge color="gray">Target: {g.target_level}</Badge>
                    {g.status === 'completed' && <Badge color="green"><CheckCircle2 className="h-3 w-3" /> Done</Badge>}
                    {g.status === 'paused' && <Badge color="amber">Paused</Badge>}
                  </div>
                </div>
                <div className="flex gap-1">
                  <button onClick={() => togglePause(g)} className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-100 hover:text-slate-500 transition-colors" aria-label="Pause/resume">
                    {g.status === 'paused' ? <PlayCircle className="h-4 w-4" /> : <PauseCircle className="h-4 w-4" />}
                  </button>
                  <button onClick={() => removeGoal(g.id)} className="rounded-lg p-1.5 text-slate-300 hover:bg-rose-50 hover:text-rose-500 transition-colors" aria-label="Delete goal">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="mt-4">
                <div className="flex justify-between text-xs text-slate-500 mb-1.5">
                  <span>Progress</span>
                  <span>{g.progress}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={g.progress}
                  onChange={(e) => updateProgress(g, Number(e.target.value))}
                  className="w-full accent-violet-600"
                />
                <div className="mt-2 h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div className="h-full rounded-full bg-gradient-to-r from-violet-500 to-blue-500 transition-all duration-500" style={{ width: `${g.progress}%` }} />
                </div>
              </div>

              <Button variant="secondary" className="mt-4 w-full" onClick={() => generateRoadmap(g)} disabled={roadmapBusy === g.id}>
                {roadmapBusy === g.id ? (
                  <><Bot className="h-4 w-4" /> Designing roadmap…</>
                ) : (
                  <><Route className="h-4 w-4" /> {roadmap[g.id] ? 'Regenerate AI roadmap' : 'Generate AI roadmap'}</>
                )}
              </Button>

              {roadmap[g.id] && (
                <ol className="mt-4 space-y-3 border-l-2 border-violet-100 pl-4">
                  {roadmap[g.id].map((step, i) => (
                    <li key={i} className="relative">
                      <span className="absolute -left-[22px] flex h-4 w-4 items-center justify-center rounded-full bg-violet-600 text-[9px] font-bold text-white">
                        {i + 1}
                      </span>
                      <p className="text-sm font-medium text-slate-800">{step.title}</p>
                      <p className="text-xs text-slate-500 leading-relaxed">{step.description}</p>
                      {step.duration && <Badge color="blue">{step.duration}</Badge>}
                    </li>
                  ))}
                </ol>
              )}
            </div>
          ))}
        </div>
      )}

      <Modal open={modal} onClose={() => setModal(false)} title="New learning goal">
        <div className="space-y-4">
          <Field label="Skill to learn">
            <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Guitar basics" />
          </Field>
          <Field label="Target level">
            <select className={inputCls} value={target} onChange={(e) => setTarget(e.target.value)}>
              {['Beginner', 'Intermediate', 'Proficient', 'Advanced', 'Expert'].map((l) => <option key={l}>{l}</option>)}
            </select>
          </Field>
          <Button className="w-full" onClick={addGoal} disabled={!name.trim()}>Add goal</Button>
        </div>
      </Modal>
    </div>
  );
}

function fallbackRoadmap(skill: string): RoadmapStep[] {
  return [
    { title: `Foundations of ${skill}`, description: 'Learn the core vocabulary and concepts with a matched partner.', duration: '2 weeks' },
    { title: 'Guided practice', description: 'Book weekly swap sessions and practice with feedback.', duration: '3 weeks' },
    { title: 'Mini project', description: 'Apply the skill in a small real project and share it in the forum.', duration: '2 weeks' },
    { title: 'Verification assessment', description: 'Take the skill assessment to verify and earn your certificate.', duration: '1 week' },
  ];
}
