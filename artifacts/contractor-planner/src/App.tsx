import { ClerkProvider, SignIn, SignUp, useAuth, useClerk, useUser } from '@clerk/react';
import { publishableKeyFromHost } from '@clerk/react/internal';
import { shadcn } from '@clerk/themes';
import { useEffect, useRef } from 'react';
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
    logoImageUrl: `${window.location.origin}${basePath}/logo.svg`,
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
  if (isSignedIn && userId && (user?.publicMetadata?.role === 'owner' || user?.publicMetadata?.role === 'staff')) return <ContractorPlanner key={userId} userName={user.fullName || user.primaryEmailAddress?.emailAddress || 'Staff member'} isOwner={user.publicMetadata.role === 'owner'} onSignOut={() => void clerk.signOut({ redirectUrl: basePath || '/' })} />;
  if (isSignedIn) return <main className="planner-app grid min-h-[100dvh] place-items-center px-5 py-12"><section className="workbook-page w-full max-w-xl rounded-md p-7 text-center md:p-12"><div className="label-caps text-[#a32e29]">Staff access required</div><h1 className="mt-2 font-display text-3xl font-bold text-[#29231f]">This account is not invited.</h1><p className="mt-4 text-sm leading-6 text-[#786e66]">The planner is available only to staff invited by the workspace owner. Sign out and use your staff invitation.</p><button type="button" onClick={() => void clerk.signOut({ redirectUrl: `${basePath}/sign-in` })} className="action-primary mt-6">Sign out</button></section></main>;
  return <main className="planner-app flex min-h-[100dvh] items-center justify-center px-5 py-12"><section className="workbook-page w-full max-w-3xl rounded-md p-7 md:p-12"><div className="flex items-center gap-5"><img src={`${basePath}/solo-stone-services-logo.png`} alt="Solo Stone Services" className="h-24 w-24 object-contain" /><div><p className="label-caps text-[#64743b]">Solo Stone Services · working planner</p><h1 className="mt-2 font-display text-4xl font-bold tracking-[-0.05em] md:text-6xl">The workbench.</h1></div></div><p className="mt-7 max-w-xl text-lg leading-8 text-[#5d5148]">Estimates, customers, and field work—kept together for the people doing the work. This workspace is for invited staff.</p><Link data-testid="link-staff-sign-in" href="/sign-in" className="action-primary mt-8 w-full sm:w-auto">Staff sign in</Link><p className="mt-4 font-mono text-[10px] uppercase tracking-wider text-[#8a7e73]">Access is by invitation only · No customer accounts</p></section></main>;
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
  return <ClerkProvider publishableKey={clerkPubKey} proxyUrl={clerkProxyUrl} appearance={appearance} signInUrl={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} localization={{ signIn: { start: { title: 'Welcome to the workbench', subtitle: 'Sign in with your Solo Stone staff account.' } }, signUp: { start: { title: 'Accept your staff invitation', subtitle: 'Set up your access to the Solo Stone planner.' } } }} routerPush={(to) => setLocation(stripBase(to))} routerReplace={(to) => setLocation(stripBase(to), { replace: true })}>
    <QueryClientProvider client={queryClient}>
      <ClerkCacheBoundary />
      <Routes />
    </QueryClientProvider>
  </ClerkProvider>;
}

export default function App() {
  if (!clerkPubKey) throw new Error('Missing VITE_CLERK_PUBLISHABLE_KEY.');
  return <ErrorBoundary><WouterRouter base={basePath}><ClerkRoutes /></WouterRouter></ErrorBoundary>;
}
