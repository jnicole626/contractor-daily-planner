import { useState, type FormEvent } from 'react';
import { AlertCircle, LockKeyhole, ShieldCheck } from 'lucide-react';
import { signIn } from '@/lib/auth-actions';

interface PrivateLoginProps {
  onSignedIn: () => void;
}

export function PrivateLogin({ onSignedIn }: PrivateLoginProps) {
  const [email, setEmail] = useState('solostoneservices@gmail.com');
  const [password, setPassword] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage('');
    setIsSubmitting(true);
    try {
      await signIn(email, password);
      setPassword('');
      onSignedIn();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not sign in.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="grid min-h-screen place-items-center bg-background px-4 py-8 text-foreground">
      <section className="w-full max-w-md rounded-3xl border border-border bg-card p-7 shadow-xl sm:p-9">
        <div className="mb-6 flex items-center gap-3">
          <div className="rounded-xl bg-primary p-3 text-primary-foreground"><LockKeyhole size={22} /></div>
          <div>
            <p className="text-xs font-black uppercase tracking-[0.18em] text-primary">Solo Stone Services</p>
            <h1 className="text-2xl font-black">Private business app</h1>
          </div>
        </div>
        <p className="mb-6 text-sm leading-6 text-muted-foreground">Sign in with the company email account. This workspace is private and has no public sign-up.</p>
        <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4">
          <label className="block text-sm font-bold">Company email
            <input type="email" required autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} className="mt-1.5 w-full rounded-xl border border-input bg-background px-4 py-3 font-normal focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring/20" />
          </label>
          <label className="block text-sm font-bold">Password
            <input type="password" required autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} className="mt-1.5 w-full rounded-xl border border-input bg-background px-4 py-3 font-normal focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring/20" placeholder="Enter the account password" />
          </label>
          {errorMessage && <p role="alert" className="flex items-center gap-2 rounded-lg bg-destructive/10 p-3 text-sm text-destructive"><AlertCircle size={17} />{errorMessage}</p>}
          <button type="submit" disabled={isSubmitting || !email || !password} className="w-full rounded-xl bg-primary px-4 py-3 font-extrabold text-primary-foreground hover:opacity-90 disabled:opacity-50">{isSubmitting ? 'Signing in…' : 'Sign in'}</button>
        </form>
        <p className="mt-5 flex items-center gap-2 text-xs leading-5 text-muted-foreground"><ShieldCheck size={15} className="shrink-0 text-primary" />Customers receive estimate documents by email for signature and reply.</p>
      </section>
    </main>
  );
}
