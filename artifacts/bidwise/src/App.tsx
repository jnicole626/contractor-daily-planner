import { type ChangeEvent, type ReactNode, useEffect, useMemo, useState } from "react";
import { Switch, Route } from "wouter";
import {
  BriefcaseBusiness,
  Calculator,
  Check,
  Clock3,
  MapPin,
  RotateCcw,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { Badge } from "@workspace/studio-focus-design-system/components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@workspace/studio-focus-design-system/components/ui/card";
import { Input } from "@workspace/studio-focus-design-system/components/ui/input";
import { Textarea } from "@workspace/studio-focus-design-system/components/ui/textarea";
import { Button } from "@workspace/studio-focus-design-system/components/ui/button";

type JobInput = {
  trade: string;
  jobType: string;
  location: string;
  scope: string;
  estimatedHours: string;
  materialsCost: string;
  complexity: string;
  urgency: string;
  businessMaturity: string;
};

type Benchmark = {
  trade: string;
  jobType: string;
  rateLow: number;
  rateHigh: number;
  materialMarkup: number;
  travelFee: number;
  sampleSize: number;
  sourceLabel: string;
  updatedLabel: string;
};

type MarketProfile = {
  metro: string;
  rateFactor: number;
  travelFactor: number;
  confidence: "High" | "Moderate";
  matchedLocation: string;
};

type BidResult = {
  midpoint: number;
  low: number;
  high: number;
  labor: number;
  materials: number;
  travel: number;
  adjustment: number;
  rationale: string;
  confidence: MarketProfile["confidence"];
  benchmark: Benchmark;
  market: MarketProfile;
};

const benchmarks: Benchmark[] = [
  {
    trade: "General contracting",
    jobType: "Drywall repair",
    rateLow: 72,
    rateHigh: 105,
    materialMarkup: 0.25,
    travelFee: 45,
    sampleSize: 124,
    sourceLabel: "Bidwise field benchmark",
    updatedLabel: "Illustrative · 2024",
  },
  {
    trade: "Electrical",
    jobType: "Fixture installation",
    rateLow: 85,
    rateHigh: 130,
    materialMarkup: 0.2,
    travelFee: 55,
    sampleSize: 98,
    sourceLabel: "Bidwise field benchmark",
    updatedLabel: "Illustrative · 2024",
  },
  {
    trade: "Plumbing",
    jobType: "Faucet replacement",
    rateLow: 78,
    rateHigh: 118,
    materialMarkup: 0.22,
    travelFee: 50,
    sampleSize: 87,
    sourceLabel: "Bidwise field benchmark",
    updatedLabel: "Illustrative · 2024",
  },
  {
    trade: "Painting",
    jobType: "Interior room",
    rateLow: 55,
    rateHigh: 88,
    materialMarkup: 0.3,
    travelFee: 35,
    sampleSize: 156,
    sourceLabel: "Bidwise field benchmark",
    updatedLabel: "Illustrative · 2024",
  },
];

const marketProfiles: Array<MarketProfile & { aliases: string[] }> = [
  {
    aliases: ["austin", "atx"],
    metro: "Austin, TX",
    rateFactor: 1.04,
    travelFactor: 1,
    confidence: "High",
    matchedLocation: "Austin, TX",
  },
  {
    aliases: ["chicago", "chi"],
    metro: "Chicago, IL",
    rateFactor: 1.02,
    travelFactor: 1.05,
    confidence: "High",
    matchedLocation: "Chicago, IL",
  },
  {
    aliases: ["dallas", "fort worth", "dfw"],
    metro: "Dallas–Fort Worth, TX",
    rateFactor: 0.99,
    travelFactor: 1,
    confidence: "High",
    matchedLocation: "Dallas–Fort Worth, TX",
  },
  {
    aliases: ["denver"],
    metro: "Denver, CO",
    rateFactor: 1.07,
    travelFactor: 1.08,
    confidence: "High",
    matchedLocation: "Denver, CO",
  },
  {
    aliases: ["los angeles", "la", "socal"],
    metro: "Los Angeles, CA",
    rateFactor: 1.18,
    travelFactor: 1.16,
    confidence: "High",
    matchedLocation: "Los Angeles, CA",
  },
  {
    aliases: ["new york", "nyc", "brooklyn", "queens"],
    metro: "New York City, NY",
    rateFactor: 1.24,
    travelFactor: 1.2,
    confidence: "High",
    matchedLocation: "New York City, NY",
  },
  {
    aliases: ["seattle"],
    metro: "Seattle, WA",
    rateFactor: 1.12,
    travelFactor: 1.13,
    confidence: "High",
    matchedLocation: "Seattle, WA",
  },
];

const defaults: JobInput = {
  trade: "General contracting",
  jobType: "Drywall repair",
  location: "",
  scope: "",
  estimatedHours: "4",
  materialsCost: "150",
  complexity: "Standard",
  urgency: "Flexible",
  businessMaturity: "Established",
};

const money = (amount: number) => `$${Math.round(amount).toLocaleString()}`;

function getMarketProfile(location: string): MarketProfile {
  const normalized = location.trim().toLowerCase();
  const match = marketProfiles.find((profile) =>
    profile.aliases.some((alias) => normalized.includes(alias)),
  );

  if (match) {
    return {
      metro: match.metro,
      rateFactor: match.rateFactor,
      travelFactor: match.travelFactor,
      confidence: match.confidence,
      matchedLocation: match.matchedLocation,
    };
  }

  return {
    metro: "National baseline",
    rateFactor: 1,
    travelFactor: 1,
    confidence: "Moderate",
    matchedLocation: "National baseline",
  };
}

function Home() {
  const [form, setForm] = useState<JobInput>(defaults);
  const [result, setResult] = useState<BidResult | null>(null);
  const [recent, setRecent] = useState<BidResult[]>([]);
  const [errors, setErrors] = useState<string[]>([]);

  useEffect(() => {
    try {
      const stored = localStorage.getItem("bidwise-recent");
      if (stored) setRecent(JSON.parse(stored) as BidResult[]);
    } catch {
      setRecent([]);
    }
  }, []);

  const benchmark = useMemo(
    () =>
      benchmarks.find(
        (item) => item.trade === form.trade && item.jobType === form.jobType,
      ) ?? benchmarks[0],
    [form.trade, form.jobType],
  );

  const update =
    (key: keyof JobInput) =>
    (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
      setForm((current) => ({ ...current, [key]: event.target.value }));

  const calculate = () => {
    const nextErrors: string[] = [];
    const hours = Number(form.estimatedHours);
    const materials = Number(form.materialsCost);

    if (!form.jobType) nextErrors.push("Choose a job type.");
    if (!form.location.trim()) nextErrors.push("Add a job location.");
    if (!Number.isFinite(hours) || hours < 0.5 || hours > 500) {
      nextErrors.push("Enter hours between 0.5 and 500.");
    }
    if (!Number.isFinite(materials) || materials < 0) {
      nextErrors.push("Materials cannot be negative.");
    }

    if (nextErrors.length > 0) {
      setErrors(nextErrors);
      return;
    }

    const market = getMarketProfile(form.location);
    const regionalLow = benchmark.rateLow * market.rateFactor;
    const regionalHigh = benchmark.rateHigh * market.rateFactor;
    const regionalRate = (regionalLow + regionalHigh) / 2;
    const complexity =
      form.complexity === "Complex"
        ? 1.25
        : form.complexity === "Light"
          ? 0.85
          : 1;
    const urgency = form.urgency === "Rush" ? 1.2 : 1;
    const maturity = form.businessMaturity === "New business" ? 0.9 : 1;
    const labor = hours * regionalRate * complexity * urgency * maturity;
    const materialTotal = materials * (1 + benchmark.materialMarkup);
    const travel = benchmark.travelFee * market.travelFactor;
    const adjustment = labor - regionalRate * hours;
    const bid: BidResult = {
      midpoint: labor + materialTotal + travel,
      low: hours * regionalLow + materialTotal + travel,
      high:
        hours * regionalHigh * complexity * urgency * maturity +
        materialTotal +
        travel,
      labor,
      materials: materialTotal,
      travel,
      adjustment,
      rationale: `${hours} hours at the ${market.metro} ${money(regionalLow)}–${money(regionalHigh)} range, with a ${form.complexity.toLowerCase()}-scope adjustment and transparent materials markup.`,
      confidence: market.confidence,
      benchmark,
      market,
    };

    setErrors([]);
    setResult(bid);
    const updated = [bid, ...recent].slice(0, 4);
    setRecent(updated);
    localStorage.setItem("bidwise-recent", JSON.stringify(updated));
  };

  const reset = () => {
    setForm(defaults);
    setResult(null);
    setErrors([]);
  };

  return (
    <main className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Calculator className="h-5 w-5" />
            </div>
            <div>
              <div className="text-lg font-semibold tracking-tight">Bidwise</div>
              <div className="text-xs text-muted-foreground">The fair bid desk</div>
            </div>
          </div>
          <div className="hidden items-center gap-2 text-xs text-muted-foreground sm:flex">
            <span className="h-2 w-2 rounded-full bg-primary" />
            <span>Local workspace</span>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-5 py-8 lg:px-8 lg:py-12">
        <div className="mb-8 max-w-2xl">
          <Badge variant="secondary" className="mb-4">
            <Sparkles className="mr-1 h-3 w-3" />
            A calmer way to price work
          </Badge>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            Make the number make sense.
          </h1>
          <p className="mt-3 text-base text-muted-foreground">
            Turn a few job details into a fair, explainable estimate — built for
            the work between “too low” and “too much.”
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.12fr)_minmax(360px,.88fr)]">
          <Card className="overflow-hidden">
            <CardHeader className="border-b bg-muted/30">
              <CardTitle className="flex items-center gap-2 text-base">
                <BriefcaseBusiness className="h-4 w-4 text-primary" />
                Job details
              </CardTitle>
              <p className="text-sm text-muted-foreground">
                Start with what you know. You can refine the scope below.
              </p>
            </CardHeader>
            <CardContent className="space-y-5 p-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Trade">
                  <select
                    data-testid="select-trade"
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                    value={form.trade}
                    onChange={update("trade")}
                  >
                    <option>General contracting</option>
                    <option>Electrical</option>
                    <option>Plumbing</option>
                    <option>Painting</option>
                  </select>
                </Field>
                <Field label="Job type">
                  <select
                    data-testid="select-job-type"
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                    value={form.jobType}
                    onChange={update("jobType")}
                  >
                    <option>Drywall repair</option>
                    <option>Fixture installation</option>
                    <option>Faucet replacement</option>
                    <option>Interior room</option>
                  </select>
                </Field>
              </div>

              <Field label="Job location" hint="City or metro calibrates local rates">
                <div className="relative">
                  <MapPin className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    data-testid="input-location"
                    className="pl-9"
                    placeholder="e.g. Austin, TX"
                    value={form.location}
                    onChange={update("location")}
                  />
                </div>
              </Field>

              <Field label="Scope notes">
                <Textarea
                  data-testid="input-scope"
                  placeholder="What needs to be done? Include access, finish, or removal details."
                  value={form.scope}
                  onChange={update("scope")}
                />
              </Field>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Estimated hours">
                  <Input
                    data-testid="input-hours"
                    type="number"
                    min="0.5"
                    step="0.5"
                    value={form.estimatedHours}
                    onChange={update("estimatedHours")}
                  />
                </Field>
                <Field label="Materials cost">
                  <Input
                    data-testid="input-materials"
                    type="number"
                    min="0"
                    value={form.materialsCost}
                    onChange={update("materialsCost")}
                  />
                </Field>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Complexity">
                  <select
                    data-testid="select-complexity"
                    className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
                    value={form.complexity}
                    onChange={update("complexity")}
                  >
                    <option>Light</option>
                    <option>Standard</option>
                    <option>Complex</option>
                  </select>
                </Field>
                <Field label="Timing">
                  <select
                    data-testid="select-urgency"
                    className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
                    value={form.urgency}
                    onChange={update("urgency")}
                  >
                    <option>Flexible</option>
                    <option>Rush</option>
                  </select>
                </Field>
                <Field label="Business stage">
                  <select
                    data-testid="select-maturity"
                    className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
                    value={form.businessMaturity}
                    onChange={update("businessMaturity")}
                  >
                    <option>New business</option>
                    <option>Established</option>
                  </select>
                </Field>
              </div>

              {errors.length > 0 && (
                <div
                  data-testid="status-validation"
                  className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
                >
                  {errors.map((error) => (
                    <div key={error}>{error}</div>
                  ))}
                </div>
              )}

              <div className="flex flex-col gap-3 pt-2 sm:flex-row">
                <Button
                  data-testid="button-generate-bid"
                  className="flex-1"
                  onClick={calculate}
                >
                  <TrendingUp className="mr-2 h-4 w-4" />
                  Generate fair bid
                </Button>
                <Button
                  data-testid="button-reset-form"
                  variant="outline"
                  onClick={reset}
                >
                  <RotateCcw className="mr-2 h-4 w-4" />
                  Reset
                </Button>
              </div>
            </CardContent>
          </Card>

          <div className="space-y-6">
            <ResultCard result={result} />
            <Recent bids={recent} onSelect={setResult} />
          </div>
        </div>
      </div>
    </main>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block space-y-2">
      <span className="text-sm font-medium">{label}</span>
      {hint && <span className="ml-2 text-xs text-muted-foreground">{hint}</span>}
      {children}
    </label>
  );
}

function ResultCard({ result }: { result: BidResult | null }) {
  return (
    <Card
      data-testid="card-bid-result"
      className={result ? "border-primary/40 shadow-md" : ""}
    >
      <CardHeader className="border-b">
        <div className="flex items-center justify-between gap-3">
          <CardTitle className="text-base">Your fair-market range</CardTitle>
          {result && (
            <Badge data-testid="badge-confidence" variant="secondary">
              <Check className="mr-1 h-3 w-3 text-primary" />
              {result.confidence} confidence
            </Badge>
          )}
        </div>
      </CardHeader>
      <CardContent className="p-6">
        {!result ? (
          <div
            data-testid="empty-bid-result"
            className="flex min-h-64 flex-col items-center justify-center text-center"
          >
            <div className="mb-4 rounded-full bg-muted p-4">
              <Calculator className="h-6 w-6 text-muted-foreground" />
            </div>
            <p className="font-medium">Your estimate will land here</p>
            <p className="mt-2 max-w-xs text-sm text-muted-foreground">
              Complete the job details and generate a bid you can stand behind.
            </p>
          </div>
        ) : (
          <div
            data-testid="content-bid-result"
            className="animate-in fade-in space-y-6"
          >
            <div className="text-center">
              <p className="text-sm text-muted-foreground">Recommended bid</p>
              <p
                data-testid="text-bid-midpoint"
                className="mt-1 text-5xl font-semibold tracking-tight text-primary"
              >
                {money(result.midpoint)}
              </p>
              <p
                data-testid="text-bid-range"
                className="mt-2 text-sm text-muted-foreground"
              >
                {money(result.low)} – {money(result.high)} fair range
              </p>
            </div>

            <div className="rounded-md border bg-muted/30 p-3">
              <div className="flex items-center gap-2 text-sm font-medium">
                <MapPin className="h-4 w-4 text-primary" />
                <span data-testid="text-market-profile">{result.market.metro}</span>
              </div>
              <p
                data-testid="text-market-match"
                className="mt-1 text-xs text-muted-foreground"
              >
                Labor range calibrated to {result.market.matchedLocation}.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 border-y py-4 text-sm">
              <Line label="Labor" value={money(result.labor)} />
              <Line label="Materials + markup" value={money(result.materials)} />
              <Line label="Travel" value={money(result.travel)} />
              <Line
                label="Scope adjustment"
                value={
                  result.adjustment >= 0
                    ? `+${money(result.adjustment)}`
                    : money(result.adjustment)
                }
              />
            </div>

            <div className="rounded-md bg-muted/60 p-3">
              <p data-testid="text-bid-rationale" className="text-sm leading-relaxed">
                {result.rationale}
              </p>
            </div>
            <p
              data-testid="text-benchmark-disclosure"
              className="text-xs leading-relaxed text-muted-foreground"
            >
              Benchmarks are illustrative until Bidwise connects to a live market
              data provider. {result.benchmark.sourceLabel} ·{" "}
              {result.benchmark.sampleSize} sample jobs ·{" "}
              {result.benchmark.updatedLabel}.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-2">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium">{value}</span>
    </div>
  );
}

function Recent({
  bids,
  onSelect,
}: {
  bids: BidResult[];
  onSelect: (bid: BidResult) => void;
}) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Clock3 className="h-4 w-4 text-muted-foreground" />
          Recent estimates
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {bids.length === 0 ? (
          <p
            data-testid="empty-recent-estimates"
            className="pb-2 text-sm text-muted-foreground"
          >
            Generated estimates will be saved here in this browser.
          </p>
        ) : (
          bids.map((bid, index) => (
            <button
              data-testid={`button-recent-estimate-${index}`}
              key={`${bid.midpoint}-${index}`}
              onClick={() => onSelect(bid)}
              className="hover-elevate flex w-full items-center justify-between rounded-md border p-3 text-left text-sm"
            >
              <span>
                <span className="block font-medium">{bid.benchmark.jobType}</span>
                <span className="block text-xs text-muted-foreground">
                  {bid.market.metro}
                </span>
              </span>
              <span className="font-semibold text-primary">{money(bid.midpoint)}</span>
            </button>
          ))
        )}
      </CardContent>
    </Card>
  );
}

function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <Card>
        <CardContent className="p-8 text-center">
          <h1 className="text-xl font-semibold">Page not found</h1>
          <p className="mt-2 text-muted-foreground">
            Return to your bid workspace to continue.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

function App() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route component={NotFound} />
    </Switch>
  );
}

export default App;