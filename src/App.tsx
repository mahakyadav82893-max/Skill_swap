import { useEffect, useState } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import { AuthProvider, useAuth } from './lib/auth';
import Landing from './pages/Landing';
import Dashboard from './pages/Dashboard';
import Discover from './pages/Discover';
import Skills from './pages/Skills';
import Sessions from './pages/Sessions';
import Messages from './pages/Messages';
import Progress from './pages/Progress';
import Assessments from './pages/Assessments';
import Forum from './pages/Forum';
import { Navbar } from './components/Navbar';
import { supabase } from './lib/supabase';

function Toast({ message, onClose }: { message: string; onClose: () => void }) {
  return (
    <div className="fixed bottom-5 left-1/2 z-[60] w-[calc(100%-2rem)] max-w-sm -translate-x-1/2">
      <div className="flex items-start gap-3 rounded-2xl bg-slate-900 px-4 py-3.5 text-sm text-white shadow-2xl animate-toast">
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
        <p className="flex-1 leading-relaxed">{message}</p>
        <button onClick={onClose} className="text-slate-400 hover:text-white" aria-label="Dismiss">
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

function Shell() {
  const { session, loading } = useAuth();
  const [tab, setTab] = useState('dashboard');
  const [toast, setToast] = useState<string | null>(null);
  const [messagesTab, setMessagesTab] = useState<{ id: string | null }>({ id: null });

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') setTab('dashboard');
    });
    return () => data.subscription.unsubscribe();
  }, []);

  function go(t: string) {
    setTab(t);
    if (t !== 'messages') setMessagesTab({ id: null });
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-violet-500 border-t-transparent" />
      </div>
    );
  }

  if (!session) return <Landing />;

  const notify = (m: string) => setToast(m);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Navbar active={tab} go={go} />
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
        {tab === 'dashboard' && <Dashboard go={go} />}
        {tab === 'discover' && <Discover notify={notify} />}
        {tab === 'skills' && <Skills />}
        {tab === 'sessions' && <Sessions notify={notify} />}
        {tab === 'messages' && (
          <Messages
            notify={notify}
            activeId={messagesTab.id}
            setActiveId={(id) => setMessagesTab({ id })}
          />
        )}
        {tab === 'progress' && <Progress notify={notify} />}
        {tab === 'assessments' && <Assessments notify={notify} />}
        {tab === 'forum' && <Forum notify={notify} />}
      </main>
      {toast && <Toast message={toast} onClose={() => setToast(null)} />}
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <Shell />
    </AuthProvider>
  );
}
