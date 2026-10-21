import { useEffect, useState } from 'react';
import { ContractorPlanner } from '@/components/contractor-planner';
import { EstimateApproval } from '@/components/estimate-approval';
import { PrivateLogin } from '@/components/private-login';
import { checkPrivateSession, signOut } from '@/lib/auth-actions';

type AuthState = 'checking' | 'signed-in' | 'signed-out' | 'unavailable';

function App() {
  const approvalMatch = window.location.pathname.match(/^\/approval\/([^/]+)\/?$/);
  const approvalToken = approvalMatch ? decodeURIComponent(approvalMatch[1]) : '';
  const [authState, setAuthState] = useState<AuthState>('checking');
  const [authError, setAuthError] = useState('');

  useEffect(() => {
    if (approvalToken) return;
    let active = true;
    checkPrivateSession()
      .then((authenticated) => {
        if (active) setAuthState(authenticated ? 'signed-in' : 'signed-out');
      })
      .catch((error: unknown) => {
        if (!active) return;
        setAuthState('unavailable');
        setAuthError(error instanceof Error ? error.message : 'The app server could not be reached.');
      });
    return () => { active = false; };
  }, [approvalToken]);

  if (approvalToken) {
    return <EstimateApproval token={approvalToken} />;
  }

  if (authState === 'checking') {
    return <main className="grid min-h-screen place-items-center bg-background text-muted-foreground">Checking private session…</main>;
  }
  if (authState === 'unavailable') {
    return (
      <main className="grid min-h-screen place-items-center bg-background p-6 text-center">
        <div>
          <h1 className="text-xl font-black">App server unavailable</h1>
          <p className="mt-2 text-sm text-muted-foreground">{authError}</p>
          <button type="button" onClick={() => window.location.reload()} className="mt-4 rounded-lg bg-primary px-4 py-2 font-bold text-primary-foreground">Retry</button>
        </div>
      </main>
    );
  }
  if (authState === 'signed-out') {
    return <PrivateLogin onSignedIn={() => setAuthState('signed-in')} />;
  }

  const handleSignOut = async () => {
    try {
      await signOut();
    } finally {
      setAuthState('signed-out');
    }
  };

  return (
    <>
      <button type="button" onClick={() => void handleSignOut()} className="fixed right-4 top-4 z-50 rounded-lg border border-border bg-card/95 px-3 py-2 text-sm font-bold text-foreground shadow-sm hover:bg-card">Sign out</button>
      <ContractorPlanner />
    </>
  );
}

export default App;
