import { useState, type FormEvent } from "react";
import { AlertCircle, LockKeyhole, ShieldCheck } from "lucide-react";
import { signIn } from "@/lib/auth-actions";

interface LoginScreenProps {
  onSignedIn: () => void;
}

export function LoginScreen({ onSignedIn }: LoginScreenProps) {
  const [email, setEmail] = useState("solostoneservices@gmail.com");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage("");
    setIsSubmitting(true);
    try {
      await signIn(email, password);
      setPassword("");
      onSignedIn();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Could not sign in.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="grid min-h-screen place-items-center bg-[#f3f1eb] px-4 py-8 text-stone-900">
      <section className="w-full max-w-md rounded-3xl border border-stone-200 bg-white p-7 shadow-xl sm:p-9">
        <div className="mb-6 flex items-center gap-3"><div className="rounded-xl bg-emerald-700 p-3 text-white"><LockKeyhole size={22} /></div><div><p className="text-xs font-black uppercase tracking-[0.18em] text-emerald-800">SoloStone Services</p><h1 className="text-2xl font-black">Private business app</h1></div></div>
        <p className="mb-6 text-sm leading-6 text-stone-600">Sign in with the company email account to manage estimates, customers, jobs, and dispatch. There is no public sign-up.</p>
        <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4">
          <label className="block text-sm font-bold">Company email
            <input type="email" required autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} className="mt-1.5 w-full rounded-xl border border-stone-300 px-4 py-3 font-normal focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-100" />
          </label>
          <label className="block text-sm font-bold">Password
            <input type="password" required autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} className="mt-1.5 w-full rounded-xl border border-stone-300 px-4 py-3 font-normal focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-100" placeholder="Enter the account password" />
          </label>
          {errorMessage && <p role="alert" className="flex items-center gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-900"><AlertCircle size={17} />{errorMessage}</p>}
          <button type="submit" disabled={isSubmitting || !email || !password} className="w-full rounded-xl bg-emerald-700 px-4 py-3 font-extrabold text-white hover:bg-emerald-800 disabled:opacity-50">{isSubmitting ? "Signing in…" : "Sign in"}</button>
        </form>
        <p className="mt-5 flex items-center gap-2 text-xs leading-5 text-stone-500"><ShieldCheck size={15} className="shrink-0 text-emerald-700" />Customers only receive an individual estimate approval page when you email them an estimate.</p>
      </section>
    </main>
  );
}

export default LoginScreen;
