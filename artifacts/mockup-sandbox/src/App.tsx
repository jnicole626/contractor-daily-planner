import { useEffect, useState, type ComponentType } from "react";

import { modules as discoveredModules } from "./.generated/mockup-components";
import { DispatchBoard } from "@/components/mockups/job-planners/DispatchBoard";
import { EstimateBuilder } from "@/components/mockups/job-planners/EstimateBuilder";
import { EstimateManager } from "@/components/mockups/job-planners/EstimateManager";
import { ServicePlans } from "@/components/mockups/job-planners/ServicePlans";
import { TeamManager } from "@/components/mockups/job-planners/TeamManager";
import { JobOperations } from "@/components/mockups/job-planners/JobOperations";
import { InvoiceManager } from "@/components/mockups/job-planners/InvoiceManager";

type ModuleMap = Record<string, () => Promise<Record<string, unknown>>>;

function _resolveComponent(
  mod: Record<string, unknown>,
  name: string,
): ComponentType | undefined {
  const fns = Object.values(mod).filter(
    (v) => typeof v === "function",
  ) as ComponentType[];
  return (
    (mod.default as ComponentType) ||
    (mod.Preview as ComponentType) ||
    (mod[name] as ComponentType) ||
    fns[fns.length - 1]
  );
}

function PreviewRenderer({
  componentPath,
  modules,
}: {
  componentPath: string;
  modules: ModuleMap;
}) {
  const [Component, setComponent] = useState<ComponentType | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    setComponent(null);
    setError(null);

    async function loadComponent(): Promise<void> {
      const key = `./components/mockups/${componentPath}.tsx`;
      const loader = modules[key];
      if (!loader) {
        setError(`No component found at ${componentPath}.tsx`);
        return;
      }

      try {
        const mod = await loader();
        if (cancelled) {
          return;
        }
        const name = componentPath.split("/").pop()!;
        const comp = _resolveComponent(mod, name);
        if (!comp) {
          setError(
            `No exported React component found in ${componentPath}.tsx\n\nMake sure the file has at least one exported function component.`,
          );
          return;
        }
        setComponent(() => comp);
      } catch (e) {
        if (cancelled) {
          return;
        }

        const message = e instanceof Error ? e.message : String(e);
        setError(`Failed to load preview.\n${message}`);
      }
    }

    void loadComponent();

    return () => {
      cancelled = true;
    };
  }, [componentPath, modules]);

  if (error) {
    return (
      <pre style={{ color: "red", padding: "2rem", fontFamily: "system-ui" }}>
        {error}
      </pre>
    );
  }

  if (!Component) return null;

  return <Component />;
}

function getBasePath(): string {
  return import.meta.env.BASE_URL.replace(/\/$/, "");
}

function getPreviewExamplePath(): string {
  const basePath = getBasePath();
  return `${basePath}/preview/ComponentName`;
}

function Gallery() {
  const base = getBasePath();
  return (
    <main className="min-h-screen bg-[#f3f1eb] px-4 py-12 text-stone-900 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <p className="text-xs font-black uppercase tracking-[0.2em] text-emerald-800">SoloStone Services</p>
        <h1 className="mt-2 text-4xl font-black tracking-tight">Field operations</h1>
        <p className="mt-3 max-w-2xl text-stone-600">A private workspace for landscaping, lawn care, handyman work, and construction—centered on clearly scoped, fixed-price jobs.</p>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <a href={`${base}/estimates/new`} className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-400 hover:shadow-md">
            <h2 className="text-xl font-black">Create estimate</h2>
            <p className="mt-2 text-sm leading-6 text-stone-600">Build a job-based quote with scope, itemized pricing, deposit, and approval by email.</p>
          </a>
          <a href={`${base}/estimates`} className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-400 hover:shadow-md">
            <h2 className="text-xl font-black">Estimate inbox</h2>
            <p className="mt-2 text-sm leading-6 text-stone-600">Continue drafts, check approvals, resend estimate emails, or create a versioned revision.</p>
          </a>
          <a href={`${base}/dispatch`} className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-400 hover:shadow-md">
            <h2 className="text-xl font-black">Schedule & dispatch</h2>
            <p className="mt-2 text-sm leading-6 text-stone-600">Turn customer-approved estimates into calendar entries and assign a crew or person.</p>
          </a>
          <a href={`${base}/service-plans`} className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-400 hover:shadow-md">
            <h2 className="text-xl font-black">Recurring services</h2>
            <p className="mt-2 text-sm leading-6 text-stone-600">Manage weekly, biweekly, monthly, seasonal, and custom lawn-care or landscape visits.</p>
          </a>
          <a href={`${base}/team`} className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-400 hover:shadow-md">
            <h2 className="text-xl font-black">Team & availability</h2>
            <p className="mt-2 text-sm leading-6 text-stone-600">Maintain crew records and work hours for reliable assignment and scheduling.</p>
          </a>
          <a href={`${base}/invoices`} className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-400 hover:shadow-md">
            <h2 className="text-xl font-black">Invoices & payments</h2>
            <p className="mt-2 text-sm leading-6 text-stone-600">Issue invoices from completed jobs and manually record cash, check, or bank-transfer payments.</p>
          </a>
        </div>
      </div>
    </main>
  );
}

function getPreviewPath(): string | null {
  const basePath = getBasePath();
  const { pathname } = window.location;
  const local =
    basePath && pathname.startsWith(basePath)
      ? pathname.slice(basePath.length) || "/"
      : pathname;
  const match = local.match(/^\/preview\/(.+)$/);
  return match ? match[1] : null;
}

function App() {
  const basePath = getBasePath();
  const pathname = window.location.pathname;
  const localPath = basePath && pathname.startsWith(basePath)
    ? pathname.slice(basePath.length) || "/"
    : pathname;
  const previewPath = getPreviewPath();

  let page = <Gallery />;
  const cleanPath = localPath.replace(/\/$/, "");
  const editEstimateMatch = cleanPath.match(/^\/estimates\/([^/]+)\/edit$/);
  const jobMatch = cleanPath.match(/^\/jobs\/([^/]+)$/);

  if (cleanPath === "/dispatch") {
    page = <DispatchBoard />;
  } else if (cleanPath === "/estimates") {
    page = <EstimateManager />;
  } else if (cleanPath === "/estimates/new") {
    page = <EstimateBuilder />;
  } else if (editEstimateMatch) {
    page = <EstimateBuilder initialEstimateId={decodeURIComponent(editEstimateMatch[1])} />;
  } else if (jobMatch) {
    page = <JobOperations jobId={decodeURIComponent(jobMatch[1])} />;
  } else if (cleanPath === "/service-plans") {
    page = <ServicePlans />;
  } else if (cleanPath === "/team") {
    page = <TeamManager />;
  } else if (cleanPath === "/invoices") {
    page = <InvoiceManager />;
  } else if (previewPath) {
    page = <PreviewRenderer componentPath={previewPath} modules={discoveredModules} />;
  }

  return page;
}
export default App;
