import { useEffect, useState } from 'react';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import { loadBusinessRecords } from '../data/businessRecords';

export default function BusinessRecordsProvider({ children }) {
  const { roleKey, user } = useAuth();
  const toast = useToast();
  useEffect(() => {
    const onError = event => toast.error(`Could not save shared records. Reload to refresh: ${event.detail}`);
    window.addEventListener('foodops:save-error', onError);
    return () => window.removeEventListener('foodops:save-error', onError);
  }, [toast]);
  const [state, setState] = useState({ key: '', error: '' });
  const key = user?.id || '';
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!key) return;
    let active = true;
    loadBusinessRecords(roleKey).then(() => {
      if (active) setState({ key, error: '' });
    }).catch(error => {
      if (active) setState({ key, error: error.message });
    });
    return () => { active = false; };
  }, [key, roleKey, attempt]);
  if (state.key !== key || state.error) return <div className="flex min-h-screen flex-col items-center justify-center gap-3">
    {state.error ? <><p>Could not load shared business records. {state.error}</p><button className="btn-primary" onClick={() => { setState({ key: '', error: '' }); setAttempt(n => n + 1); }}>Retry</button></> : <p>Loading business records…</p>}
  </div>;
  return children;
}
