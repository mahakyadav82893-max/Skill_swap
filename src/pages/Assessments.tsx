import { useEffect, useState } from 'react';
import { ClipboardCheck, Award, Download, ShieldCheck, Bot, CheckCircle2, XCircle, X } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { callGemini, parseJsonLoose } from '../lib/ai';
import { Badge, Button, EmptyState, Field, inputCls, Modal, Spinner } from '../components/ui';
import { Assessment, AssessmentQuestion, Certificate, UserSkill } from '../lib/types';

export default function Assessments({ notify }: { notify: (m: string) => void }) {
  const { user, profile } = useAuth();
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [certs, setCerts] = useState<Certificate[]>([]);
  const [offers, setOffers] = useState<UserSkill[]>([]);
  const [loading, setLoading] = useState(true);
  const [pickOpen, setPickOpen] = useState(false);
  const [skillName, setSkillName] = useState('');
  const [active, setActive] = useState<{ questions: AssessmentQuestion[]; skill: string } | null>(null);
  const [answers, setAnswers] = useState<number[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ score: number; passed: boolean } | null>(null);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const [a, c, s] = await Promise.all([
        supabase.from('assessments').select('*').eq('user_id', user.id).order('created_at', { ascending: false }),
        supabase.from('certificates').select('*').eq('user_id', user.id).order('issued_at', { ascending: false }),
        supabase.from('user_skills').select('*').eq('user_id', user.id).eq('kind', 'offer'),
      ]);
      setAssessments((a.data as Assessment[]) ?? []);
      setCerts((c.data as Certificate[]) ?? []);
      setOffers((s.data as UserSkill[]) ?? []);
      setLoading(false);
    })();
  }, [user]);

  async function startAssessment() {
    const skill = skillName.trim();
    if (!skill || !user) return;
    setPickOpen(false);

    const text = await callGemini(
      `Generate a 5-question multiple-choice quiz to verify intermediate knowledge of "${skill}". Return JSON: {"questions":[{"question":"...","options":["a","b","c","d"],"answer":0}]} where "answer" is the 0-based index of the correct option.`,
      true,
    );
    const parsed = parseJsonLoose<{ questions: AssessmentQuestion[] }>(text);
    let questions: AssessmentQuestion[] | null = parsed?.questions ?? null;
    const valid = questions?.every(
      (q) => q && Array.isArray(q.options) && q.options.length >= 2 && typeof q.answer === 'number' && q.answer < q.options.length,
    );
    if (!valid) questions = fallbackQuestions(skill);

    setActive({ questions: questions!, skill });
    setAnswers(new Array(questions!.length).fill(-1));
    setResult(null);
  }

  async function submit() {
    if (!active || !user) return;
    setSubmitting(true);
    const correct = active.questions.filter((q, i) => answers[i] === q.answer).length;
    const score = Math.round((correct / active.questions.length) * 100);
    const passed = score >= 70;
    const { data: record } = await supabase
      .from('assessments')
      .insert({ skill_name: active.skill, questions: active.questions, score, passed })
      .select()
      .single();
    if (record) setAssessments((prev) => [record as Assessment, ...prev]);
    if (passed) {
      const { data: cert } = await supabase
        .from('certificates')
        .insert({ skill_name: active.skill, score })
        .select()
        .single();
      if (cert) setCerts((prev) => [cert as Certificate, ...prev]);
    }
    setResult({ score, passed });
    setSubmitting(false);
    notify(passed ? `Congratulations! You earned a certificate in ${active.skill}.` : `You scored ${score}% — review and try again (70% to pass).`);
  }

  function downloadCert(cert: Certificate) {
    const w = window.open('', '_blank', 'width=900,height=640');
    if (!w || !profile) return;
    w.document.write(`<!doctype html><html><head><title>Certificate - ${cert.skill_name}</title>
<style>
body{font-family:Georgia,serif;margin:0;background:#f1f5f9;display:flex;align-items:center;justify-content:center;min-height:100vh}
.cert{width:760px;background:#fff;border:1px solid #e2e8f0;box-shadow:0 20px 60px rgba(0,0,0,.12);padding:60px;text-align:center;position:relative}
.cert:before{content:'';position:absolute;inset:14px;border:3px solid transparent;border-image:linear-gradient(135deg,#7c3aed,#2563eb) 1;pointer-events:none}
.eyebrow{letter-spacing:.35em;font-size:11px;color:#7c3aed;text-transform:uppercase}
h1{font-size:34px;margin:14px 0 4px;color:#0f172a}
.name{font-size:26px;color:#4338ca;margin:26px 0 6px;border-bottom:2px solid #c7d2fe;display:inline-block;padding-bottom:6px}
.skill{font-size:19px;color:#0f172a;margin:18px 0 4px}
.meta{font-size:12px;color:#64748b;margin-top:30px;line-height:1.8}
.badge{display:inline-block;margin-top:8px;padding:6px 16px;border-radius:999px;background:linear-gradient(135deg,#7c3aed,#2563eb);color:#fff;font-size:12px;letter-spacing:.08em}
</style></head><body><div class="cert">
<div class="eyebrow">SkillSwap · Digital Certificate</div>
<h1>Certificate of Skill Exchange</h1>
<p>This certifies that</p>
<div class="name">${profile.display_name}</div>
<p>has successfully verified proficiency in</p>
<div class="skill"><strong>${cert.skill_name}</strong></div>
<p>with an assessment score of <strong>${cert.score}%</strong></p>
<span class="badge">VERIFIED SKILL</span>
<p class="meta">Issued ${new Date(cert.issued_at).toLocaleDateString()}<br/>Verification code: ${cert.verification_code}</p>
</div></body></html>`);
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 400);
  }

  if (loading || !profile) return <Spinner label="Loading assessments…" />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Skill verification</h1>
          <p className="text-sm text-slate-500">Pass an AI-generated quiz (70%+) to earn a verifiable certificate.</p>
        </div>
        <Button onClick={() => { setResult(null); setPickOpen(true); }}>
          <ClipboardCheck className="h-4 w-4" /> Take assessment
        </Button>
      </div>

      {/* Certificates */}
      <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
        <div className="flex items-center gap-2.5 mb-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-100 to-blue-100 text-emerald-600">
            <Award className="h-5 w-5" />
          </div>
          <h2 className="font-semibold text-slate-900">My certificates</h2>
        </div>
        {certs.length === 0 ? (
          <p className="text-sm text-slate-500">No certificates yet — pass an assessment to earn your first one.</p>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {certs.map((c) => (
              <div key={c.id} className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-violet-600 to-blue-600 p-5 text-white shadow">
                <div className="absolute -right-6 -top-6 h-24 w-24 rounded-full bg-white/10" />
                <Award className="h-7 w-7" />
                <p className="mt-3 font-bold text-lg leading-tight">{c.skill_name}</p>
                <p className="text-xs text-violet-100 mt-0.5">Score: {c.score}% · Verified</p>
                <p className="mt-3 font-mono text-[10px] text-violet-200">ID: {c.verification_code}</p>
                <button
                  onClick={() => downloadCert(c)}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-white/15 hover:bg-white/25 px-3 py-1.5 text-xs font-semibold transition-colors"
                >
                  <Download className="h-3.5 w-3.5" /> Download
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Assessment history */}
      <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
        <h2 className="font-semibold text-slate-900 mb-4">Attempt history</h2>
        {assessments.length === 0 ? (
          <p className="text-sm text-slate-500">No attempts yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {assessments.map((a) => (
              <li key={a.id} className="flex items-center gap-3 py-3">
                {a.passed ? <CheckCircle2 className="h-5 w-5 text-emerald-500" /> : <XCircle className="h-5 w-5 text-rose-400" />}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-slate-800">{a.skill_name}</p>
                  <p className="text-xs text-slate-500">{new Date(a.created_at).toLocaleDateString()}</p>
                </div>
                <Badge color={a.passed ? 'green' : 'red'}>{a.score}%</Badge>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Pick skill modal */}
      <Modal open={pickOpen} onClose={() => setPickOpen(false)} title="Choose a skill to verify">
        <div className="space-y-4">
          <Field label="Skill">
            <input className={inputCls} value={skillName} onChange={(e) => setSkillName(e.target.value)} placeholder="e.g. JavaScript" list="my-offers" />
            <datalist id="my-offers">
              {offers.map((s) => <option key={s.id} value={s.skill_name} />)}
            </datalist>
          </Field>
          <p className="text-xs text-slate-500 flex items-start gap-1.5">
            <ShieldCheck className="h-4 w-4 shrink-0 text-violet-500" />
            Gemini generates 5 multiple-choice questions. Score 70% or higher to earn a downloadable certificate.
          </p>
          <Button className="w-full" onClick={startAssessment} disabled={!skillName.trim()}>Start assessment</Button>
        </div>
      </Modal>

      {/* Quiz modal */}
      {active && (
        <Modal open wide onClose={() => setActive(null)} title={`Assessment: ${active.skill}`}>
          {result ? (
            <div className="text-center py-4">
              <div className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full ${result.passed ? 'bg-emerald-100 text-emerald-600' : 'bg-rose-100 text-rose-500'}`}>
                {result.passed ? <Award className="h-8 w-8" /> : <XCircle className="h-8 w-8" />}
              </div>
              <h3 className="mt-4 text-xl font-bold text-slate-900">{result.score}%</h3>
              <p className="mt-1 text-sm text-slate-500">
                {result.passed
                  ? `Passed! Your certificate in ${active.skill} has been added to your collection.`
                  : 'Not quite — 70% is needed to pass. Review the material and try again.'}
              </p>
              <Button className="mt-5" onClick={() => setActive(null)}>Done</Button>
            </div>
          ) : (
            <div className="space-y-5">
              {active.questions.map((q, qi) => (
                <div key={qi}>
                  <p className="text-sm font-medium text-slate-800">{qi + 1}. {q.question}</p>
                  <div className="mt-2 grid gap-1.5">
                    {q.options.map((opt, oi) => (
                      <button
                        key={oi}
                        onClick={() => setAnswers((a) => a.map((v, i) => (i === qi ? oi : v)))}
                        className={`rounded-xl border px-3.5 py-2 text-left text-sm transition-colors ${
                          answers[qi] === oi
                            ? 'border-violet-500 bg-violet-50 text-violet-700 font-medium'
                            : 'border-slate-200 hover:border-violet-200 text-slate-600'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
              <Button className="w-full" onClick={submit} disabled={answers.includes(-1) || submitting}>
                {submitting ? 'Scoring…' : answers.includes(-1) ? 'Answer all questions' : 'Submit assessment'}
              </Button>
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}

function fallbackQuestions(skill: string): AssessmentQuestion[] {
  return [
    { question: `Which statement best describes your approach to real-world ${skill} practice?`, options: [`Consistent, deliberate practice with feedback`, `Only reading about ${skill}`, `No practice at all`, `Random cramming once a year`], answer: 0 },
    { question: `When solving a ${skill} problem, what comes first?`, options: ['Guessing wildly', 'Understanding the problem and constraints', 'Skipping to the end', 'Asking someone else to do it'], answer: 1 },
    { question: `What is the best way to deepen ${skill} knowledge?`, options: ['Teaching it to someone else', 'Avoiding challenges', 'Ignoring feedback', 'Never reviewing mistakes'], answer: 0 },
    { question: `A peer struggles with ${skill} basics. What helps most?`, options: ['Criticism without guidance', 'Step-by-step examples and encouragement', 'Telling them to quit', 'Doing it for them always'], answer: 1 },
    { question: `How should you track progress in ${skill}?`, options: ['Never reflect', 'Set measurable goals and review regularly', 'Compare only to others', 'Assume progress happens automatically'], answer: 1 },
  ];
}
