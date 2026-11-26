import { ClerkProvider, SignIn, SignUp, useAuth, useClerk, useUser } from '@clerk/react';
import { publishableKeyFromHost } from '@clerk/react/internal';
import { shadcn } from '@clerk/themes';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { Link, Redirect, Route, Router as WouterRouter, Switch, useLocation } from 'wouter';
import { ContractorPlanner } from '@/components/contractor-planner';
import { ErrorBoundary } from '@/components/error-boundary';

const clerkPubKey = publishableKeyFromHost(window.location.hostname, import.meta.env.VITE_CLERK_PUBLISHABLE_KEY);
const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;
const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');
const queryClient = new QueryClient();

function stripBase(path: string) {
  return basePath && path.startsWith(basePath) ? path.slice(basePath.length) || '/' : path;
}

const appearance = {
  theme: shadcn,
  cssLayerName: 'clerk',
  options: {
    logoPlacement: 'inside' as const,
    logoLinkUrl: basePath || '/',
    logoImageUrl: `${window.location.origin}${basePath}/county-line-logo.webp`,
  },
  variables: {
    colorPrimary: '#64743b',
    colorForeground: '#29231f',
    colorMutedForeground: '#786e66',
    colorDanger: '#a32e29',
    colorBackground: '#f4eee5',
    colorInput: '#fffdfa',
    colorInputForeground: '#29231f',
    colorNeutral: '#51463e',
    fontFamily: 'DM Sans, sans-serif',
    borderRadius: '2px',
  },
  elements: {
    rootBox: 'w-full flex justify-center',
    cardBox: 'bg-[#f4eee5] rounded-sm w-[440px] max-w-full overflow-hidden border border-[#d3cbc0]',
    card: '!shadow-none !border-0 !bg-transparent !rounded-none',
    footer: '!shadow-none !border-0 !bg-transparent !rounded-none',
    headerTitle: 'text-[#29231f] font-bold',
    headerSubtitle: 'text-[#786e66]',
    socialButtonsBlockButtonText: 'text-[#29231f]',
    formFieldLabel: 'text-[#51463e]',
    footerActionLink: 'text-[#64743b] font-bold',
    footerActionText: 'text-[#786e66]',
    dividerText: 'text-[#786e66]',
    identityPreviewEditButton: 'text-[#64743b]',
    formFieldSuccessText: 'text-[#236b4a]',
    alertText: 'text-[#a32e29]',
    logoBox: 'mb-2',
    logoImage: 'max-h-20',
    socialButtonsBlockButton: 'border-[#d3cbc0] bg-[#fffdfa]',
    formButtonPrimary: 'bg-[#64743b] hover:bg-[#4d5b2d] text-white',
    formFieldInput: 'border-[#cfc8bd] bg-[#fffdfa] text-[#29231f]',
    footerAction: 'text-[#786e66]',
    dividerLine: 'bg-[#d3cbc0]',
    alert: 'border-[#e6b9b4] bg-[#fdf0ee]',
    otpCodeFieldInput: 'border-[#cfc8bd] bg-[#fffdfa]',
    formFieldRow: 'text-[#51463e]',
    main: 'text-[#29231f]',
  },
};

function ClerkCacheBoundary() {
  const { addListener } = useClerk();
  const cache = useQueryClient();
  const previous = useRef<string | null | undefined>(undefined);
  useEffect(() => addListener(({ user }) => {
    const id = user?.id ?? null;
    if (previous.current !== undefined && previous.current !== id) cache.clear();
    previous.current = id;
  }), [addListener, cache]);
  return null;
}

function Landing() {
  const { isLoaded, isSignedIn, userId } = useAuth();
  const { user, isLoaded: userLoaded } = useUser();
  const clerk = useClerk();
  if (!isLoaded || (isSignedIn && !userLoaded)) return <div className="planner-app grid min-h-[100dvh] place-items-center text-[#786e66]" role="status">Opening the shared workbench…</div>;
  if (isSignedIn && userId && (user?.publicMetadata?.role === 'owner' || user?.publicMetadata?.role === 'staff')) return <ContractorPlanner key={userId} checklistUserId={userId} userName={user.fullName || user.primaryEmailAddress?.emailAddress || 'Staff member'} isOwner={user.publicMetadata.role === 'owner'} onSignOut={() => void clerk.signOut({ redirectUrl: basePath || '/' })} />;
  if (isSignedIn) return <main className="planner-app grid min-h-[100dvh] place-items-center px-5 py-12"><section className="workbook-page w-full max-w-xl rounded-md p-7 text-center md:p-12"><div className="label-caps text-[#a32e29]">Staff access required</div><h1 className="mt-2 font-display text-3xl font-bold text-[#29231f]">This account is not invited.</h1><p className="mt-4 text-sm leading-6 text-[#786e66]">The planner is available only to staff invited by the workspace owner. Sign out and use your staff invitation.</p><button type="button" onClick={() => void clerk.signOut({ redirectUrl: `${basePath}/sign-in` })} className="action-primary mt-6">Sign out</button></section></main>;
  return <main className="planner-app flex min-h-[100dvh] items-center justify-center px-5 py-12"><section className="workbook-page w-full max-w-3xl rounded-md p-7 md:p-12"><div className="flex flex-wrap items-center gap-5"><img src={`${basePath}/county-line-logo.webp`} alt="County Line Property and Equipment logo" className="h-auto w-48 max-w-full rounded-sm object-contain" /><h1 className="font-display text-4xl font-bold tracking-[-0.05em] md:text-6xl">The workbench.</h1></div><p className="mt-7 max-w-xl text-lg leading-8 text-[#5d5148]">Estimates, customers, and field work—kept together for the people doing the work. This workspace is for invited staff.</p><Link data-testid="link-staff-sign-in" href="/sign-in" className="action-primary mt-8 w-full sm:w-auto">Staff sign in</Link><p className="mt-4 font-mono text-[10px] uppercase tracking-wider text-[#8a7e73]">Access is by invitation only · No customer accounts</p></section></main>;
}

function SignInPage() {
  return <main className="planner-app staff-sign-in flex min-h-[100dvh] items-center justify-center px-4 py-10"><SignIn routing="path" path={`${basePath}/sign-in`} /></main>;
}

function InvitationSignUpPage() {
  const ticket = new URLSearchParams(window.location.search).get('__clerk_ticket');
  if (!ticket) return <main className="planner-app flex min-h-[100dvh] items-center justify-center px-4 py-10"><section className="workbook-page w-full max-w-xl rounded-md p-7 text-center md:p-12"><div className="label-caps text-[#64743b]">Invitation required</div><h1 className="mt-2 font-display text-3xl font-bold text-[#29231f]">Staff access is by invitation.</h1><p className="mt-4 text-sm leading-6 text-[#786e66]">Use the invitation link sent by the workspace owner to create a staff account. Customer accounts are not available.</p><Link href="/sign-in" className="action-primary mt-6">Go to staff sign in</Link></section></main>;
  return <main className="planner-app flex min-h-[100dvh] items-center justify-center px-4 py-10"><SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} /></main>;
}

function Routes() {
  return <Switch>
    <Route path="/" component={Landing} />
    <Route path="/sign-in/*?" component={SignInPage} />
    <Route path="/sign-up/*?" component={InvitationSignUpPage} />
    <Route><Redirect to="/" /></Route>
  </Switch>;
}

function ClerkRoutes() {
  const [, setLocation] = useLocation();
  return <ClerkProvider publishableKey={clerkPubKey} proxyUrl={clerkProxyUrl} appearance={appearance} signInUrl={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} localization={{ signIn: { start: { title: 'Welcome to the workbench', subtitle: 'Sign in with your County Line staff account.' } }, signUp: { start: { title: 'Accept your staff invitation', subtitle: 'Set up your access to the County Line planner.' } } }} routerPush={(to) => setLocation(stripBase(to))} routerReplace={(to) => setLocation(stripBase(to), { replace: true })}>
    <QueryClientProvider client={queryClient}>
      <ClerkCacheBoundary />
      <Routes />
    </QueryClientProvider>
  </ClerkProvider>;
}

type Session = { mode: 'clerk' | 'private'; configured: boolean; signedIn: boolean };

function PrivateLogin({ session, setSession }: { session: Session; setSession: (session: Session) => void }) {
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function changeSession(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch(session.signedIn ? '/api/session/logout' : '/api/session/login', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(session.signedIn ? {} : { password }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not update your session.');
      queryClient.clear();
      setPassword('');
      setSession({ ...session, signedIn: result.signedIn === true });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not update your session.');
    } finally {
      setBusy(false);
    }
  }

  if (session.signedIn) return <>
    {message && <p role="alert" className="p-3">{message}</p>}
    <ContractorPlanner checklistUserId="private-owner" userName="Workspace owner" isOwner onSignOut={() => void changeSession()} />
  </>;

  return <main className="planner-app grid min-h-[100dvh] place-items-center px-4">
    <section className="workbook-page w-full max-w-md rounded-md p-6">
      <h1 className="font-display text-3xl font-bold">Field Work Workdesk</h1>
      {session.configured ? <form className="mt-5 space-y-4" onSubmit={changeSession}>
        <label className="block">Owner password
          <input type="password" required maxLength={256} autoComplete="current-password" value={password}
            onChange={(event) => setPassword(event.target.value)} className="planner-input mt-1 block w-full rounded-sm p-2" />
        </label>
        <button className="action-primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form> : <p className="mt-4">Owner sign-in is waiting for the Workdesk password to be configured.</p>}
      {message && <p role="alert" className="mt-3 text-[#a32e29]">{message}</p>}
    </section>
  </main>;
}

function Workdesk() {
  const [session, setSession] = useState<Session>();
  const [unavailable, setUnavailable] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    void fetch('/api/session', { signal: controller.signal, credentials: 'same-origin' }).then(async (response) => {
      if (!response.ok) throw new Error('Session unavailable');
      const result: Session = await response.json();
      if (!['clerk', 'private'].includes(result.mode)) throw new Error('Invalid session');
      setSession(result);
    }).catch(() => { if (!controller.signal.aborted) setUnavailable(true); });
    return () => controller.abort();
  }, []);

  if (unavailable) return <main role="alert" className="p-5">Workdesk sign-in is unavailable. Refresh to try again.</main>;
  if (!session) return <main role="status" className="p-5">Opening the shared workbench…</main>;
  if (session.mode === 'private') return <QueryClientProvider client={queryClient}><PrivateLogin session={session} setSession={setSession} /></QueryClientProvider>;
  if (!clerkPubKey) throw new Error('Missing VITE_CLERK_PUBLISHABLE_KEY.');
  return <WouterRouter base={basePath}><ClerkRoutes /></WouterRouter>;
}

export default function App() {
  return <ErrorBoundary><Workdesk /></ErrorBoundary>;
}
