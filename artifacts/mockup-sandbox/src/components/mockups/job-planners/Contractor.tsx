import React, { useState } from "react";
import {
  HardHat,
  SunMedium,
  Package,
  DollarSign,
  ClipboardCheck,
  Phone,
  Cloud,
  MapPin,
  Clock,
  CheckSquare,
  Square,
  AlertTriangle,
  Truck,
  Shield,
  FileText,
  Thermometer,
  CloudRain,
  Wind,
  Activity,
  UserCheck,
  Wrench,
  AlertCircle,
  TrendingDown,
  TrendingUp,
  FileSpreadsheet,
  Mail,
  Calendar,
  Briefcase,
  PenTool,
  CheckCircle2,
  XCircle
} from "lucide-react";

// --- Types ---
type TabId = "morning" | "site" | "materials" | "budget" | "compliance" | "clients";

// --- Shared Components ---

const SectionHeader = ({ title, icon: Icon, color = "text-[#1c1917]" }: { title: string, icon?: any, color?: string }) => (
  <div className="flex items-center gap-2 border-b-[3px] border-stone-800 pb-1 mb-4 mt-6 first:mt-0">
    {Icon && <Icon size={20} className={color} strokeWidth={2.5} />}
    <h2 className={`text-lg font-black uppercase tracking-widest ${color}`}>{title}</h2>
  </div>
);

const CheckboxItem = ({ 
  label, 
  sublabel, 
  initialState = false,
  urgent = false
}: { 
  label: string; 
  sublabel?: string; 
  initialState?: boolean;
  urgent?: boolean;
}) => {
  const [checked, setChecked] = useState(initialState);
  return (
    <div 
      className={`flex items-start gap-3 p-2 hover:bg-stone-200/50 rounded cursor-pointer transition-colors ${checked ? 'opacity-60' : ''}`}
      onClick={() => setChecked(!checked)}
    >
      <div className="mt-0.5 shrink-0 text-[#c2410c]">
        {checked ? <CheckSquare size={20} /> : <Square size={20} />}
      </div>
      <div>
        <div className={`font-medium ${checked ? 'line-through text-stone-500' : 'text-stone-900'} ${urgent && !checked ? 'text-red-700 font-bold' : ''}`}>
          {label}
        </div>
        {sublabel && (
          <div className="text-sm text-stone-600 font-mono mt-0.5">{sublabel}</div>
        )}
      </div>
    </div>
  );
};

const Tag = ({ text, colorClass }: { text: string, colorClass: string }) => (
  <span className={`text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-sm ${colorClass}`}>
    {text}
  </span>
);

const PaperBlock = ({ children, className = "" }: { children: React.ReactNode, className?: string }) => (
  <div className={`bg-white/60 border border-stone-300 shadow-sm p-4 rounded-md relative ${className}`}>
    {children}
  </div>
);

// --- Spreads ---

// SPREAD 1: Morning Start
const MorningSpreadLeft = () => (
  <div className="flex flex-col gap-6 h-full">
    <div>
      <SectionHeader title="Daily Site Schedule" icon={Clock} color="text-[#c2410c]" />
      <div className="space-y-3 font-mono text-sm">
        {[
          { time: "06:30 AM", event: "Yard Open / Loading", site: "Main HQ", crew: "Ops Team" },
          { time: "07:15 AM", event: "Framing Start", site: "1024 Riverside (Phase 2)", crew: "Martinez Crew" },
          { time: "08:00 AM", event: "Demo Kickoff", site: "Oak Street Retail", crew: "Demo Team B" },
          { time: "09:30 AM", event: "Architect Walk", site: "Westend Loft", crew: "PM Davis" },
          { time: "12:00 PM", event: "Concrete Pour", site: "1024 Riverside (Phase 2)", crew: "Apex Sub" },
        ].map((item, i) => (
          <div key={i} className="flex gap-4 items-start border-b border-stone-200 pb-2">
            <div className="font-bold text-[#c2410c] w-20 shrink-0">{item.time}</div>
            <div>
              <div className="font-sans font-bold text-stone-900">{item.event}</div>
              <div className="text-stone-500 flex items-center gap-1 text-xs mt-1">
                <MapPin size={12} /> {item.site} &bull; {item.crew}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>

    <div>
      <SectionHeader title="Weather & Impact" icon={Cloud} />
      <PaperBlock className="flex justify-between items-center bg-blue-50/50 border-blue-200">
        <div className="flex items-center gap-4">
          <CloudRain size={36} className="text-blue-600" />
          <div>
            <div className="text-2xl font-black text-stone-900">62&deg;F</div>
            <div className="text-sm font-bold text-blue-800 uppercase tracking-wide">Morning Showers</div>
          </div>
        </div>
        <div className="text-right font-mono text-xs text-stone-600 space-y-1">
          <div className="flex items-center justify-end gap-1"><Wind size={12}/> 12 mph NW</div>
          <div className="flex items-center justify-end gap-1"><Thermometer size={12}/> High 74&deg;F</div>
        </div>
      </PaperBlock>
      <div className="mt-2 bg-red-50 border-l-4 border-red-500 p-2 text-sm font-medium text-red-900 flex items-start gap-2">
        <AlertTriangle size={16} className="shrink-0 mt-0.5 text-red-600" />
        Concrete pour at Riverside may be delayed if rain continues past 10 AM. Tarp materials on site.
      </div>
    </div>

    <div className="flex-1">
      <SectionHeader title="Crew & Sub Confirmation" icon={UserCheck} />
      <div className="grid grid-cols-2 gap-4">
        <div>
          <h3 className="font-bold text-xs uppercase tracking-wider text-stone-500 mb-2">Internal Crews</h3>
          <CheckboxItem label="Martinez Framing (4)" sublabel="Riverside - 7:00 AM" initialState={true} />
          <CheckboxItem label="Demo Team B (3)" sublabel="Oak St - 7:30 AM" initialState={true} />
          <CheckboxItem label="Finishing Crew (2)" sublabel="Westend - 8:00 AM" />
        </div>
        <div>
          <h3 className="font-bold text-xs uppercase tracking-wider text-stone-500 mb-2">Subcontractors</h3>
          <CheckboxItem label="Apex Concrete" sublabel="Riverside Pour" />
          <CheckboxItem label="Valley Electric" sublabel="Oak St Rough-in" initialState={true} />
          <CheckboxItem label="City Inspector" sublabel="Westend Final" urgent />
        </div>
      </div>
    </div>
  </div>
);

const MorningSpreadRight = () => (
  <div className="flex flex-col gap-6 h-full">
    <div>
      <SectionHeader title="Material Delivery Schedule" icon={Truck} color="text-[#c2410c]" />
      <div className="space-y-3 font-mono text-sm">
        {[
          { window: "07:00 - 09:00", supplier: "ProBuild Supply", items: "Lumber pkg, Tyvek", site: "Riverside", status: "Arrived" },
          { window: "09:00 - 11:00", supplier: "City Stone", items: "12 yards 3/4\" gravel", site: "Riverside", status: "En Route" },
          { window: "13:00 - 15:00", supplier: "Sherwin Williams", items: "Exterior primer (10 gal)", site: "Oak Street", status: "Pending" },
        ].map((item, i) => (
          <div key={i} className="flex gap-3 items-start border-b border-stone-200 pb-2">
            <div className="font-bold text-stone-500 w-28 shrink-0">{item.window}</div>
            <div className="flex-1">
              <div className="font-sans font-bold text-stone-900">{item.supplier}</div>
              <div className="text-stone-600 text-xs mt-0.5">{item.items}</div>
            </div>
            <Tag 
              text={item.status} 
              colorClass={
                item.status === "Arrived" ? "bg-emerald-100 text-emerald-800" : 
                item.status === "En Route" ? "bg-blue-100 text-blue-800" : 
                "bg-stone-200 text-stone-600"
              } 
            />
          </div>
        ))}
      </div>
    </div>

    <div>
      <SectionHeader title="Safety Briefing (Toolbox Talk)" icon={Shield} />
      <PaperBlock>
        <div className="flex items-start justify-between mb-2">
          <div>
            <div className="font-bold text-stone-900">Topic: Fall Protection & Wet Surfaces</div>
            <div className="text-sm text-stone-500 font-mono mt-1">Leader: Foreperson Davis &bull; Date: Today</div>
          </div>
          <CheckboxItem label="Completed" initialState={false} />
        </div>
        <p className="text-xs text-stone-600 leading-relaxed italic border-l-2 border-stone-300 pl-3">
          "Review 3-point contact on ladders. With morning rain, mud tracking onto scaffolding is a major slip hazard. Ensure all scaffolding is brushed off before climbing."
        </p>
      </PaperBlock>
    </div>

    <div className="flex-1">
      <SectionHeader title="Permits & Inspections" icon={FileText} />
      <div className="space-y-4">
        <div className="bg-amber-50 border border-amber-200 p-3 rounded-sm">
          <div className="flex justify-between items-start">
            <div>
              <div className="font-bold text-amber-900">Rough Plumbing Inspection</div>
              <div className="text-xs text-amber-700 font-mono mt-1">1024 Riverside (Phase 2) &bull; Insp. Smith</div>
            </div>
            <div className="text-amber-800 font-bold bg-amber-200 px-2 py-1 rounded text-xs">10:00 AM</div>
          </div>
          <div className="mt-3 space-y-1 bg-white p-2 rounded">
            <CheckboxItem label="Verify pressure test holds at 60psi" />
            <CheckboxItem label="Ensure all nail plates are installed" initialState={true} />
            <CheckboxItem label="Have stamped plans on site" initialState={true} />
          </div>
        </div>
      </div>
    </div>
  </div>
);

// SPREAD 2: Job Site Management
const SiteSpreadLeft = () => (
  <div className="flex flex-col gap-6 h-full">
    <div>
      <SectionHeader title="Active Projects" icon={Briefcase} color="text-[#c2410c]" />
      <div className="space-y-3">
        {[
          { id: "P-102", name: "1024 Riverside (Phase 2)", phase: "Framing & Rough-in", status: "On Track", color: "bg-emerald-500" },
          { id: "P-105", name: "Oak Street Retail", phase: "Demolition", status: "At Risk", color: "bg-amber-500" },
          { id: "P-098", name: "Westend Loft", phase: "Finishing", status: "Delayed", color: "bg-red-500" },
        ].map(p => (
          <PaperBlock key={p.id} className="p-3 hover:border-stone-400 transition-colors cursor-pointer group">
            <div className="flex justify-between items-center mb-1">
              <div className="font-mono text-xs font-bold text-stone-500">{p.id}</div>
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-stone-700">
                <span className={`w-2 h-2 rounded-full ${p.color}`}></span>
                {p.status}
              </div>
            </div>
            <div className="font-black text-lg text-stone-900 group-hover:text-[#c2410c] transition-colors">{p.name}</div>
            <div className="text-sm text-stone-600 mt-0.5">Current Phase: {p.phase}</div>
          </PaperBlock>
        ))}
      </div>
    </div>

    <div className="flex-1">
      <SectionHeader title="Daily Progress Log" icon={Activity} />
      <div className="space-y-4">
        {[
          { 
            site: "Riverside", 
            completed: ["East wall framing complete", "Plumbing rough-in 80%"], 
            inProgress: ["Roof trusses setting"],
            delayed: ["Concrete pour (weather)"]
          },
          { 
            site: "Oak Street", 
            completed: ["Interior drywall stripped"], 
            inProgress: ["HVAC duct removal"],
            delayed: []
          }
        ].map((log, i) => (
          <div key={i} className="border border-stone-300 rounded p-3 bg-white/40">
            <h3 className="font-bold text-[#c2410c] mb-2">{log.site}</h3>
            <div className="grid grid-cols-3 gap-2 text-xs font-mono">
              <div>
                <div className="font-bold text-emerald-700 border-b border-stone-200 pb-1 mb-1">COMPLETED</div>
                <ul className="list-disc pl-3 text-stone-700 space-y-1">
                  {log.completed.map((t, j) => <li key={j}>{t}</li>)}
                </ul>
              </div>
              <div>
                <div className="font-bold text-blue-700 border-b border-stone-200 pb-1 mb-1">IN PROGRESS</div>
                <ul className="list-disc pl-3 text-stone-700 space-y-1">
                  {log.inProgress.map((t, j) => <li key={j}>{t}</li>)}
                </ul>
              </div>
              <div>
                <div className="font-bold text-red-700 border-b border-stone-200 pb-1 mb-1">DELAYED</div>
                <ul className="list-disc pl-3 text-stone-700 space-y-1">
                  {log.delayed.length > 0 ? log.delayed.map((t, j) => <li key={j}>{t}</li>) : <span className="text-stone-400 italic">None</span>}
                </ul>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  </div>
);

const SiteSpreadRight = () => (
  <div className="flex flex-col gap-6 h-full">
    <div>
      <SectionHeader title="Crew Attendance & Hours" icon={UserCheck} color="text-[#c2410c]" />
      <table className="w-full text-sm font-mono text-left whitespace-nowrap">
        <thead>
          <tr className="text-stone-500 border-b border-stone-300">
            <th className="font-bold py-2">NAME / TRADE</th>
            <th className="font-bold py-2">SITE</th>
            <th className="font-bold py-2">IN</th>
            <th className="font-bold py-2">OUT</th>
            <th className="font-bold py-2 text-right">HRS</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-stone-200">
          {[
            { name: "J. Martinez (Framer)", site: "Riverside", in: "06:45", out: "15:30", hrs: "8.25" },
            { name: "T. Vance (Framer)", site: "Riverside", in: "06:50", out: "15:30", hrs: "8.15" },
            { name: "K. Lee (Laborer)", site: "Oak St", in: "07:30", out: "--:--", hrs: "-" },
            { name: "M. Davis (PM)", site: "Multiple", in: "08:00", out: "--:--", hrs: "-" },
          ].map((r, i) => (
            <tr key={i} className="text-stone-800">
              <td className="py-2">{r.name}</td>
              <td className="py-2">{r.site}</td>
              <td className="py-2 text-emerald-700">{r.in}</td>
              <td className="py-2 text-stone-400">{r.out}</td>
              <td className="py-2 text-right font-bold">{r.hrs}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>

    <div>
      <SectionHeader title="Site Safety Checklist" icon={Shield} />
      <div className="grid grid-cols-2 gap-x-6 gap-y-2 bg-white/60 p-4 border border-stone-300 rounded-md">
        <CheckboxItem label="PPE compliance verified (Hardhats, boots)" initialState={true} />
        <CheckboxItem label="Fall protection rigged > 6ft" />
        <CheckboxItem label="Trenching > 4ft shored/sloped" />
        <CheckboxItem label="Temp power boxes grounded/GFI" initialState={true} />
        <CheckboxItem label="Fire extinguishers placed (1 per 3k sqft)" initialState={true} />
        <CheckboxItem label="First aid kit restocked & visible" initialState={true} />
      </div>
    </div>

    <div className="flex-1">
      <SectionHeader title="Equipment Status" icon={Wrench} />
      <div className="space-y-2">
        {[
          { eq: "Skid Steer (Bobcat T66)", site: "Oak St", status: "Active", issue: "Needs grease today", color: "text-emerald-600" },
          { eq: "Scissor Lift (19ft)", site: "Riverside", status: "Active", issue: "Battery at 40%", color: "text-emerald-600" },
          { eq: "Generator (Honda 7000)", site: "Westend", status: "Maintenance Flag", issue: "Oil change overdue", color: "text-amber-600" },
          { eq: "Excavator (Mini)", site: "Yard", status: "Down", issue: "Hydraulic leak on boom", color: "text-red-600" },
        ].map((item, i) => (
          <div key={i} className="flex justify-between items-center border-b border-stone-200 pb-2 bg-white/30 p-2 rounded">
            <div>
              <div className="font-bold text-stone-900 text-sm">{item.eq}</div>
              <div className="text-xs text-stone-500 font-mono">{item.site}</div>
            </div>
            <div className="text-right">
              <div className={`text-xs font-bold uppercase tracking-wider ${item.color}`}>{item.status}</div>
              {item.issue && <div className="text-[10px] text-stone-600 uppercase mt-0.5">{item.issue}</div>}
            </div>
          </div>
        ))}
      </div>
    </div>
  </div>
);

// SPREAD 3: Materials & Procurement
const MaterialsSpreadLeft = () => (
  <div className="flex flex-col gap-6 h-full">
    <div>
      <SectionHeader title="Inventory Tracker (Critical Items)" icon={Package} color="text-[#c2410c]" />
      <table className="w-full text-sm font-mono text-left whitespace-nowrap">
        <thead>
          <tr className="text-stone-500 border-b border-stone-300">
            <th className="font-bold py-2">ITEM</th>
            <th className="font-bold py-2 text-right">ON SITE</th>
            <th className="font-bold py-2 text-right">NEEDED</th>
            <th className="font-bold py-2 text-center">STATUS</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-stone-200">
          {[
            { item: "2x4x10 SPF Premium", onSite: 45, needed: 120, status: "Low", color: "text-amber-600" },
            { item: "3/4\" Advantech Subfloor", onSite: 60, needed: 60, status: "Good", color: "text-emerald-600" },
            { item: "Tyvek Homewrap (9')", onSite: 0, needed: 2, status: "Out", color: "text-red-600" },
            { item: "Simpson H2.5A Ties", onSite: 350, needed: 300, status: "Good", color: "text-emerald-600" },
          ].map((r, i) => (
            <tr key={i} className="text-stone-800">
              <td className="py-2 font-sans font-bold">{r.item}</td>
              <td className="py-2 text-right">{r.onSite}</td>
              <td className="py-2 text-right">{r.needed}</td>
              <td className={`py-2 text-center font-bold ${r.color}`}>{r.status}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>

    <div>
      <SectionHeader title="Delivery Schedule" icon={Truck} />
      <div className="space-y-3">
        {[
          { supplier: "ProBuild Supply", items: "Lumber pkg, Tyvek", eta: "Morning Window", contact: "Mike (555-0129)" },
          { supplier: "City Stone", items: "12 yards 3/4\" gravel", eta: "10:30 AM (Confirmed)", contact: "Dispatch (555-8832)" },
          { supplier: "Sherwin Williams", items: "Exterior primer (10 gal)", eta: "Afternoon", contact: "Store (555-9111)" },
        ].map((d, i) => (
          <PaperBlock key={i} className="flex gap-4 items-center">
            <div className="bg-stone-100 p-2 rounded text-stone-500">
              <Calendar size={20} />
            </div>
            <div className="flex-1">
              <div className="flex justify-between items-start">
                <div className="font-bold text-stone-900">{d.supplier}</div>
                <div className="font-mono text-xs font-bold text-[#c2410c] bg-orange-50 px-2 py-1 rounded">{d.eta}</div>
              </div>
              <div className="text-sm text-stone-600 mt-1">{d.items}</div>
              <div className="text-xs text-stone-400 font-mono mt-2 flex items-center gap-1"><Phone size={10} /> {d.contact}</div>
            </div>
          </PaperBlock>
        ))}
      </div>
    </div>

    <div className="flex-1">
      <SectionHeader title="Back-order Alerts" icon={AlertCircle} />
      <div className="bg-red-50/50 border border-red-200 p-4 rounded-md">
        <div className="flex items-start gap-3">
          <AlertTriangle className="text-red-500 mt-0.5 shrink-0" size={20} />
          <div>
            <div className="font-bold text-red-900">Custom Marvin Windows (Oak St)</div>
            <div className="text-sm text-red-700 mt-1">Delayed at manufacturer. New ETA: Oct 14th (3 weeks late).</div>
            <div className="text-xs font-mono text-red-900/60 mt-2 uppercase tracking-wide border-t border-red-200/50 pt-2">
              Impact: Drywall cannot proceed. Exterior siding held up.
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
);

const MaterialsSpreadRight = () => (
  <div className="flex flex-col gap-6 h-full">
    <div>
      <SectionHeader title="Purchase Order Log" icon={FileText} color="text-[#c2410c]" />
      <table className="w-full text-xs font-mono text-left whitespace-nowrap">
        <thead>
          <tr className="text-stone-500 border-b border-stone-300 uppercase">
            <th className="font-bold py-2">PO#</th>
            <th className="font-bold py-2">SUPPLIER</th>
            <th className="font-bold py-2 text-right">AMOUNT</th>
            <th className="font-bold py-2 text-center">STATUS</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-stone-200">
          {[
            { po: "14092", sup: "ProBuild Supply", amt: "$4,250", status: "Filled", color: "bg-emerald-100 text-emerald-800" },
            { po: "14093", sup: "City Stone", amt: "$840", status: "Partial", color: "bg-amber-100 text-amber-800" },
            { po: "14094", sup: "Sherwin Williams", amt: "$325", status: "Sent", color: "bg-blue-100 text-blue-800" },
            { po: "14095", sup: "Ferguson Plumbing", amt: "$1,890", status: "Draft", color: "bg-stone-200 text-stone-700" },
          ].map((r, i) => (
            <tr key={i} className="text-stone-800 hover:bg-stone-50 transition-colors">
              <td className="py-2.5 font-bold">{r.po}</td>
              <td className="py-2.5 font-sans font-medium text-sm">{r.sup}</td>
              <td className="py-2.5 text-right">{r.amt}</td>
              <td className="py-2.5 text-center"><Tag text={r.status} colorClass={r.color} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>

    <div>
      <SectionHeader title="Waste / Damage Log" icon={TrendingDown} />
      <div className="space-y-2">
        <div className="border border-stone-200 p-2 rounded text-sm bg-white/40 flex justify-between items-center">
          <div>
            <div className="font-bold text-stone-900">3x Sheets 1/2" Drywall</div>
            <div className="text-stone-500 text-xs">Water damage overnight (Left untarped)</div>
          </div>
          <div className="text-right text-xs font-mono text-stone-400">Riverside</div>
        </div>
        <div className="border border-stone-200 p-2 rounded text-sm bg-white/40 flex justify-between items-center">
          <div>
            <div className="font-bold text-stone-900">1x Custom Cabinet Door</div>
            <div className="text-stone-500 text-xs">Scratched during transit (RMA requested)</div>
          </div>
          <div className="text-right text-xs font-mono text-stone-400">Westend</div>
        </div>
      </div>
    </div>

    <div className="flex-1">
      <SectionHeader title="Supplier Contacts" icon={Phone} />
      <div className="grid grid-cols-2 gap-4">
        {[
          { name: "ProBuild Supply", rep: "Mike T.", phone: "(555) 012-9932", spec: "Lumber/Hardware" },
          { name: "Ferguson", rep: "Sarah J.", phone: "(555) 882-1190", spec: "Plumbing Fixtures" },
          { name: "CED Electric", rep: "Dave", phone: "(555) 441-0021", spec: "Electrical" },
          { name: "City Stone", rep: "Dispatch", phone: "(555) 773-8832", spec: "Aggregates/Concrete" },
        ].map((c, i) => (
          <div key={i} className="border border-stone-200 rounded p-3 bg-white/50">
            <div className="font-bold text-[#c2410c] text-sm">{c.name}</div>
            <div className="text-[10px] uppercase font-bold text-stone-400 tracking-wider mb-2">{c.spec}</div>
            <div className="flex items-center justify-between text-xs font-mono">
              <span className="text-stone-900">{c.rep}</span>
              <span className="text-stone-600">{c.phone}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  </div>
);

// SPREAD 4: Budget & Financials
const BudgetSpreadLeft = () => (
  <div className="flex flex-col gap-6 h-full">
    <div>
      <SectionHeader title="Job Cost Tracker" icon={TrendingUp} color="text-[#c2410c]" />
      <div className="bg-white/80 border border-stone-300 rounded-md overflow-hidden">
        <table className="w-full text-xs font-mono text-left whitespace-nowrap">
          <thead className="bg-stone-100">
            <tr className="text-stone-500 border-b border-stone-300">
              <th className="font-bold py-2 px-3">JOB</th>
              <th className="font-bold py-2 px-3 text-right">LABOR (ACT/BUD)</th>
              <th className="font-bold py-2 px-3 text-right">MATS (ACT/BUD)</th>
              <th className="font-bold py-2 px-3 text-right">MARGIN</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-200">
            {[
              { job: "Riverside", lAct: "12k", lBud: "15k", mAct: "22k", mBud: "25k", mar: "+15%", color: "text-emerald-600" },
              { job: "Oak St", lAct: "8k", lBud: "7.5k", mAct: "4k", mBud: "5k", mar: "-2%", color: "text-amber-600" },
              { job: "Westend", lAct: "45k", lBud: "40k", mAct: "38k", mBud: "35k", mar: "-12%", color: "text-red-600" },
            ].map((r, i) => (
              <tr key={i} className="text-stone-800">
                <td className="py-3 px-3 font-sans font-bold">{r.job}</td>
                <td className="py-3 px-3 text-right">{r.lAct} / <span className="text-stone-400">{r.lBud}</span></td>
                <td className="py-3 px-3 text-right">{r.mAct} / <span className="text-stone-400">{r.mBud}</span></td>
                <td className={`py-3 px-3 text-right font-bold ${r.color}`}>{r.mar}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>

    <div>
      <SectionHeader title="Daily Expense Log (Field Purchases)" icon={DollarSign} />
      <table className="w-full text-sm font-mono text-left whitespace-nowrap border-t border-stone-300 mt-2">
        <tbody className="divide-y divide-stone-200">
          {[
            { date: "10/12", desc: "Home Depot - Fasteners", amt: "$145.20", job: "Riverside" },
            { date: "10/12", desc: "Gas - Truck 2", amt: "$85.00", job: "Overhead" },
            { date: "10/11", desc: "Lunches for Crew (Pour)", amt: "$64.50", job: "Riverside" },
          ].map((r, i) => (
            <tr key={i} className="text-stone-800 group hover:bg-stone-100">
              <td className="py-2 text-stone-500">{r.date}</td>
              <td className="py-2 font-sans">{r.desc}</td>
              <td className="py-2 font-bold text-right">{r.amt}</td>
              <td className="py-2 text-right text-stone-400">{r.job}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>

    <div className="flex-1">
      <SectionHeader title="Change Orders" icon={FileSpreadsheet} />
      <div className="space-y-3">
        {[
          { co: "CO-04", job: "Westend Loft", desc: "Upgrade to Level 5 Drywall Finish", amt: "+$3,200", status: "Approved", color: "bg-emerald-100 text-emerald-800" },
          { co: "CO-05", job: "Westend Loft", desc: "Additional recessed lighting (4 cans)", amt: "+$850", status: "Pending", color: "bg-amber-100 text-amber-800" },
          { co: "CO-02", job: "Oak St", desc: "Repair hidden water damage in subfloor", amt: "+$1,450", status: "Draft", color: "bg-stone-200 text-stone-700" },
        ].map((c, i) => (
          <PaperBlock key={i} className="flex justify-between items-center">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-bold text-[#c2410c]">{c.co}</span>
                <span className="font-bold text-stone-900">{c.job}</span>
              </div>
              <div className="text-sm text-stone-600 mt-0.5">{c.desc}</div>
            </div>
            <div className="text-right flex flex-col items-end gap-1">
              <div className="font-mono font-bold text-stone-900">{c.amt}</div>
              <Tag text={c.status} colorClass={c.color} />
            </div>
          </PaperBlock>
        ))}
      </div>
    </div>
  </div>
);

const BudgetSpreadRight = () => (
  <div className="flex flex-col gap-6 h-full">
    <div>
      <SectionHeader title="Invoices & Receivables" icon={DollarSign} color="text-[#c2410c]" />
      <table className="w-full text-sm font-mono text-left whitespace-nowrap mb-4">
        <thead>
          <tr className="text-stone-500 border-b border-stone-300">
            <th className="font-bold py-2">INV#</th>
            <th className="font-bold py-2">CLIENT / JOB</th>
            <th className="font-bold py-2 text-right">AMOUNT</th>
            <th className="font-bold py-2 text-right">DUE</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-stone-200">
          {[
            { inv: "INV-1042", client: "Riverside Ph1", amt: "$45,000", due: "Net 30", status: "Paid", color: "text-emerald-600" },
            { inv: "INV-1043", client: "Oak Street", amt: "$15,200", due: "10/15", status: "Pending", color: "text-amber-600" },
            { inv: "INV-1040", client: "Smith Res.", amt: "$8,500", due: "Overdue", status: "Overdue", color: "text-red-600 font-bold" },
          ].map((r, i) => (
            <tr key={i} className="text-stone-800">
              <td className="py-2.5">{r.inv}</td>
              <td className="py-2.5 font-sans font-medium">{r.client}</td>
              <td className="py-2.5 text-right">{r.amt}</td>
              <td className={`py-2.5 text-right ${r.color}`}>{r.due}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="bg-red-50 border border-red-200 p-3 rounded-md flex gap-3 items-center">
        <Phone className="text-red-600 shrink-0" size={20} />
        <div className="text-sm">
          <span className="font-bold text-red-900">Follow up required:</span>
          <span className="text-red-700 ml-1">Call Smith regarding INV-1040 (14 days past due).</span>
        </div>
      </div>
    </div>

    <div>
      <SectionHeader title="Payroll Prep Checklist" icon={UserCheck} />
      <div className="bg-white/60 p-4 border border-stone-300 rounded-md space-y-3">
        <CheckboxItem label="Verify Foreman Martinez timesheets" sublabel="4 workers, Riverside site" />
        <CheckboxItem label="Collect Demo Team B hours" sublabel="Oak St - waiting on lead" />
        <CheckboxItem label="Approve PM Davis mileage log" initialState={true} />
        <div className="pt-2 mt-2 border-t border-stone-200">
          <button className="w-full py-2 bg-stone-200 hover:bg-stone-300 text-stone-800 font-bold uppercase tracking-wider text-sm rounded transition-colors">
            Submit Payroll to Office
          </button>
        </div>
      </div>
    </div>

    <div className="flex-1">
      <SectionHeader title="Retainage Tracker" icon={Briefcase} />
      <div className="space-y-2">
        <div className="flex justify-between items-center border-b border-stone-300 pb-2">
          <div>
            <div className="font-bold text-stone-900">Westend Loft (10%)</div>
            <div className="text-xs text-stone-500">Contract: $110,000</div>
          </div>
          <div className="text-right">
            <div className="font-mono font-bold text-[#c2410c]">$11,000</div>
            <div className="text-[10px] uppercase font-bold text-stone-500">Held to Substantial Comp.</div>
          </div>
        </div>
        <div className="flex justify-between items-center border-b border-stone-300 pb-2">
          <div>
            <div className="font-bold text-stone-900">Riverside Ph1 (5%)</div>
            <div className="text-xs text-stone-500">Contract: $240,000</div>
          </div>
          <div className="text-right">
            <div className="font-mono font-bold text-[#c2410c]">$12,000</div>
            <div className="text-[10px] uppercase font-bold text-emerald-600">Release Req. Sent</div>
          </div>
        </div>
      </div>
    </div>
  </div>
);

// SPREAD 5: Compliance & Subcontractors
const ComplianceSpreadLeft = () => (
  <div className="flex flex-col gap-6 h-full">
    <div>
      <SectionHeader title="Active Permits" icon={FileText} color="text-[#c2410c]" />
      <div className="space-y-3">
        {[
          { permit: "BLD-23-4019", job: "Riverside (Phase 2)", type: "Commercial Build", exp: "12/31/2023", status: "Active" },
          { permit: "PLM-23-1102", job: "Riverside (Phase 2)", type: "Rough Plumbing", exp: "11/15/2023", status: "Inspection pending" },
          { permit: "DEM-23-094", job: "Oak Street", type: "Demolition", exp: "10/30/2023", status: "Expiring Soon", color: "text-amber-600" },
        ].map((p, i) => (
          <PaperBlock key={i}>
            <div className="flex justify-between items-start mb-1">
              <div className="font-mono text-sm font-bold text-[#c2410c]">{p.permit}</div>
              <div className={`text-xs font-bold uppercase tracking-wider ${p.color || 'text-emerald-600'}`}>{p.status}</div>
            </div>
            <div className="font-bold text-stone-900">{p.job}</div>
            <div className="text-sm text-stone-600 flex justify-between mt-1">
              <span>{p.type}</span>
              <span className="font-mono">Exp: {p.exp}</span>
            </div>
          </PaperBlock>
        ))}
      </div>
    </div>

    <div>
      <SectionHeader title="OSHA / Safety Log" icon={Shield} />
      <table className="w-full text-sm text-left whitespace-nowrap">
        <thead>
          <tr className="text-stone-500 border-b border-stone-300 font-mono text-xs">
            <th className="font-bold py-2">DATE</th>
            <th className="font-bold py-2">INCIDENT TYPE</th>
            <th className="font-bold py-2">SITE</th>
            <th className="font-bold py-2">ACTION</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-stone-200">
          <tr className="text-stone-800">
            <td className="py-2 font-mono text-xs">09/28</td>
            <td className="py-2">Minor laceration (first aid)</td>
            <td className="py-2 text-stone-500">Westend</td>
            <td className="py-2 text-emerald-600 text-xs font-bold uppercase">Logged</td>
          </tr>
          <tr className="text-stone-800">
            <td className="py-2 font-mono text-xs">10/02</td>
            <td className="py-2">Near miss (dropped tool)</td>
            <td className="py-2 text-stone-500">Riverside</td>
            <td className="py-2 text-emerald-600 text-xs font-bold uppercase">Reviewed</td>
          </tr>
        </tbody>
      </table>
    </div>

    <div className="flex-1">
      <SectionHeader title="License & Insurance Renewals" icon={Briefcase} />
      <div className="space-y-3">
        <div className="flex justify-between items-center bg-white/40 p-3 border border-stone-200 rounded">
          <div>
            <div className="font-bold text-stone-900">General Liability ($2M)</div>
            <div className="text-xs text-stone-500">Builders Mutual</div>
          </div>
          <div className="text-right">
            <div className="font-mono font-bold text-stone-900">145 Days</div>
            <div className="text-[10px] uppercase text-stone-400 font-bold">Remaining</div>
          </div>
        </div>
        <div className="flex justify-between items-center bg-amber-50 p-3 border border-amber-200 rounded">
          <div>
            <div className="font-bold text-amber-900">State GC License</div>
            <div className="text-xs text-amber-700">Class B</div>
          </div>
          <div className="text-right">
            <div className="font-mono font-bold text-red-600">45 Days</div>
            <div className="text-[10px] uppercase text-amber-800 font-bold">Needs Renewal</div>
          </div>
        </div>
      </div>
    </div>
  </div>
);

const ComplianceSpreadRight = () => (
  <div className="flex flex-col gap-6 h-full">
    <div>
      <SectionHeader title="Subcontractor Schedule" icon={Calendar} color="text-[#c2410c]" />
      <div className="space-y-1">
        {[
          { sub: "Apex Concrete", trade: "Foundation", site: "Riverside", dates: "Oct 12-14", status: "On Site" },
          { sub: "Valley Electric", trade: "Rough-in", site: "Oak St", dates: "Oct 15-18", status: "Scheduled" },
          { sub: "Precision HVAC", trade: "Ductwork", site: "Westend", dates: "Oct 10-12", status: "Delayed" },
        ].map((s, i) => (
          <div key={i} className="flex items-center gap-3 py-2 border-b border-stone-200 last:border-0">
            <div className="w-1.5 h-8 rounded-full bg-stone-300" />
            <div className="flex-1">
              <div className="font-bold text-stone-900 flex justify-between">
                {s.sub}
                <span className="font-mono text-xs text-[#c2410c]">{s.dates}</span>
              </div>
              <div className="text-sm text-stone-600 flex justify-between mt-0.5">
                {s.trade} @ {s.site}
                <span className={`text-xs font-bold uppercase ${s.status === 'On Site' ? 'text-emerald-600' : s.status === 'Delayed' ? 'text-red-600' : 'text-stone-400'}`}>
                  {s.status}
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>

    <div>
      <SectionHeader title="Subcontractor Contracts & Insurance" icon={FileSpreadsheet} />
      <table className="w-full text-xs font-mono text-left whitespace-nowrap">
        <thead>
          <tr className="text-stone-500 border-b border-stone-300 uppercase">
            <th className="font-bold py-2">SUB</th>
            <th className="font-bold py-2 text-center">CONTRACT</th>
            <th className="font-bold py-2 text-center">W9</th>
            <th className="font-bold py-2 text-center">COI</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-stone-200">
          {[
            { sub: "Apex Concrete", c: true, w: true, i: true },
            { sub: "Valley Electric", c: true, w: true, i: true },
            { sub: "Precision HVAC", c: true, w: false, i: true },
            { sub: "Martinez Framing", c: false, w: true, i: false },
          ].map((r, i) => (
            <tr key={i} className="text-stone-800">
              <td className="py-2.5 font-sans font-bold">{r.sub}</td>
              <td className="py-2.5 text-center">{r.c ? <CheckCircle2 size={16} className="mx-auto text-emerald-600" /> : <XCircle size={16} className="mx-auto text-red-500" />}</td>
              <td className="py-2.5 text-center">{r.w ? <CheckCircle2 size={16} className="mx-auto text-emerald-600" /> : <XCircle size={16} className="mx-auto text-red-500" />}</td>
              <td className="py-2.5 text-center">{r.i ? <CheckCircle2 size={16} className="mx-auto text-emerald-600" /> : <XCircle size={16} className="mx-auto text-red-500" />}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-2 text-xs text-red-700 bg-red-50 p-2 rounded border border-red-200">
        <strong>ACTION:</strong> Martinez Framing needs updated COI before drawing next payment.
      </div>
    </div>

    <div className="flex-1">
      <SectionHeader title="Lien Waiver Collection" icon={Shield} />
      <div className="space-y-2 bg-white/60 border border-stone-300 p-4 rounded-md">
        <CheckboxItem label="Apex Concrete (Riverside Foundation)" sublabel="Conditional Progress - $18,500" initialState={true} />
        <CheckboxItem label="Valley Electric (Oak St Rough)" sublabel="Unconditional Progress - $4,200" />
        <CheckboxItem label="Elite Finishers (Westend)" sublabel="Final Unconditional - $12,000" urgent />
      </div>
    </div>
  </div>
);

// SPREAD 6: Clients & Scheduling / End of Day
const ClientsSpreadLeft = () => (
  <div className="flex flex-col gap-6 h-full">
    <div>
      <SectionHeader title="Client Communications" icon={Phone} color="text-[#c2410c]" />
      <div className="space-y-3">
        <PaperBlock>
          <div className="flex justify-between items-start">
            <div className="font-bold text-stone-900">Sarah Jenkins (Westend Loft)</div>
            <Tag text="Awaiting Reply" colorClass="bg-amber-100 text-amber-800" />
          </div>
          <div className="text-sm text-stone-600 mt-1">Emailed updated timeline regarding the custom window delay. Asked to confirm flooring color alternative.</div>
          <div className="text-xs font-mono text-stone-400 mt-2">Last contact: Yesterday, 4:30 PM (Email)</div>
        </PaperBlock>
        <PaperBlock>
          <div className="flex justify-between items-start">
            <div className="font-bold text-stone-900">Mark Thompson (Oak St)</div>
            <Tag text="Resolved" colorClass="bg-emerald-100 text-emerald-800" />
          </div>
          <div className="text-sm text-stone-600 mt-1">Phone call to discuss CO-02 (subfloor repair). He verbally approved, waiting on signature via DocuSign.</div>
          <div className="text-xs font-mono text-stone-400 mt-2">Last contact: Today, 9:15 AM (Phone)</div>
        </PaperBlock>
      </div>
    </div>

    <div>
      <SectionHeader title="Pending Decisions / RFI" icon={AlertCircle} />
      <div className="space-y-2">
        <div className="flex items-start gap-3 bg-red-50 border border-red-200 p-3 rounded">
          <AlertTriangle className="text-red-500 shrink-0 mt-0.5" size={20} />
          <div>
            <div className="font-bold text-red-900">Tile Selection - Master Bath</div>
            <div className="text-sm text-red-800 mt-0.5">Need client approval on herringbone pattern upcharge before Friday to keep schedule.</div>
          </div>
        </div>
        <div className="flex items-start gap-3 bg-white/60 border border-stone-300 p-3 rounded">
          <FileText className="text-stone-400 shrink-0 mt-0.5" size={20} />
          <div>
            <div className="font-bold text-stone-900">RFI #12 - Structural Header</div>
            <div className="text-sm text-stone-600 mt-0.5">Sent to Architect (Davis). Beam sizing needs confirmation due to revised load calc.</div>
          </div>
        </div>
      </div>
    </div>

    <div className="flex-1">
      <SectionHeader title="Punch List Tracker" icon={CheckSquare} />
      <div className="space-y-1 bg-white/60 border border-stone-300 p-3 rounded-md">
        <div className="text-xs font-bold text-stone-400 uppercase tracking-wider mb-2">Smith Garage Addition (Final)</div>
        <CheckboxItem label="Touch up paint on north fascia board" initialState={true} />
        <CheckboxItem label="Adjust man-door strike plate (catching)" />
        <CheckboxItem label="Remove temp power pole and backfill" />
      </div>
    </div>
  </div>
);

const ClientsSpreadRight = () => (
  <div className="flex flex-col h-full">
    <SectionHeader title="End of Day Closeout" icon={CheckCircle2} color="text-[#c2410c]" />
    
    <div className="flex-1 space-y-6">
      <div className="bg-stone-200/50 p-4 rounded-md border border-stone-300">
        <h3 className="font-bold uppercase tracking-wider text-sm text-stone-800 mb-3 border-b border-stone-300 pb-2">Site Security & Safety</h3>
        <div className="space-y-2">
          <CheckboxItem label="All tools and small equipment locked in job boxes" />
          <CheckboxItem label="Heavy equipment secured & keys pulled" />
          <CheckboxItem label="Temp fencing closed and chained at all sites" />
          <CheckboxItem label="Hazard areas (trenches/holes) barricaded or covered" />
        </div>
      </div>

      <div className="bg-stone-200/50 p-4 rounded-md border border-stone-300">
        <h3 className="font-bold uppercase tracking-wider text-sm text-stone-800 mb-3 border-b border-stone-300 pb-2">Admin & Reporting</h3>
        <div className="space-y-2">
          <CheckboxItem label="Daily logs completed in Procore/software" />
          <CheckboxItem label="Progress photos uploaded for all active sites" />
          <CheckboxItem label="All crew timesheets reviewed and verified" />
          <CheckboxItem label="Tomorrow's material deliveries confirmed" />
        </div>
      </div>

      <div className="space-y-2">
        <h3 className="font-bold uppercase tracking-wider text-sm text-stone-800">Incidents / Delays / Notes</h3>
        <textarea 
          className="w-full h-24 p-3 bg-white/80 border border-stone-300 rounded shadow-inner resize-none font-medium text-stone-800 focus:outline-none focus:border-[#c2410c] focus:ring-1 focus:ring-[#c2410c]"
          placeholder="Log any issues that occurred today..."
        ></textarea>
      </div>
    </div>

    <div className="pt-6 mt-auto">
      <button className="w-full py-4 bg-[#c2410c] hover:bg-[#a0350a] text-white font-black uppercase tracking-[0.2em] text-lg rounded shadow-lg transition-all active:scale-[0.99] flex items-center justify-center gap-2">
        <CheckCircle2 size={24} /> Day Complete
      </button>
    </div>
  </div>
);


const TABS: { id: TabId; label: string; icon: any }[] = [
  { id: 'morning', label: 'Morning Start', icon: SunMedium },
  { id: 'site', label: 'Job Site', icon: HardHat },
  { id: 'materials', label: 'Materials', icon: Package },
  { id: 'budget', label: 'Financials', icon: DollarSign },
  { id: 'compliance', label: 'Compliance', icon: ClipboardCheck },
  { id: 'clients', label: 'Clients & EOD', icon: Phone },
];

export function Contractor() {
  const [activeTab, setActiveTab] = useState<TabId>("morning");

  const renderLeftPage = () => {
    switch (activeTab) {
      case "morning": return <MorningSpreadLeft />;
      case "site": return <SiteSpreadLeft />;
      case "materials": return <MaterialsSpreadLeft />;
      case "budget": return <BudgetSpreadLeft />;
      case "compliance": return <ComplianceSpreadLeft />;
      case "clients": return <ClientsSpreadLeft />;
    }
  };

  const renderRightPage = () => {
    switch (activeTab) {
      case "morning": return <MorningSpreadRight />;
      case "site": return <SiteSpreadRight />;
      case "materials": return <MaterialsSpreadRight />;
      case "budget": return <BudgetSpreadRight />;
      case "compliance": return <ComplianceSpreadRight />;
      case "clients": return <ClientsSpreadRight />;
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#e6e2db] font-sans text-stone-900 selection:bg-[#c2410c] selection:text-white">
      
      {/* Top Header & Tab Bar */}
      <header className="bg-[#1c1917] text-[#f5f5f4] sticky top-0 z-20 border-b-4 border-[#c2410c] shadow-xl flex-none">
        <div className="max-w-[1600px] mx-auto px-4 md:px-8">
          <div className="py-4 flex justify-between items-center">
            <div className="flex items-center gap-3">
              <div className="bg-[#c2410c] p-2 rounded-sm">
                <HardHat size={24} className="text-white" />
              </div>
              <div>
                <h1 className="text-xl font-black uppercase tracking-widest text-white leading-none">Field Command</h1>
                <p className="text-[#a8a29e] text-xs font-mono mt-1 uppercase tracking-wider">Operations Planner &bull; Oct 12, 2023</p>
              </div>
            </div>
            <div className="text-right hidden sm:block">
              <div className="text-sm font-bold">Week 41</div>
              <div className="text-xs font-mono text-[#a8a29e]">Q4 Active</div>
            </div>
          </div>
          
          {/* Tabs */}
          <div className="flex overflow-x-auto no-scrollbar gap-1 pt-2 pb-0">
            {TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`
                    flex items-center gap-2 px-4 py-3 rounded-t-md font-bold text-sm tracking-wide whitespace-nowrap transition-colors
                    ${isActive 
                      ? 'bg-[#F5F0E8] text-[#1c1917] border-t-2 border-l-2 border-r-2 border-[#1c1917]' 
                      : 'bg-stone-800 text-stone-400 hover:bg-stone-700 hover:text-stone-200 border-t-2 border-l-2 border-r-2 border-transparent'
                    }
                  `}
                >
                  <Icon size={18} className={isActive ? 'text-[#c2410c]' : ''} />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Main Content - The Planner Spread */}
      <main className="flex-1 max-w-[1600px] w-full mx-auto p-4 md:p-8 flex justify-center pb-20">
        
        {/* Book Outer Shell */}
        <div className="flex flex-col xl:flex-row w-full bg-[#1c1917] p-2 md:p-4 rounded-xl shadow-2xl gap-2 md:gap-4 ring-1 ring-stone-900">
           
           {/* Left Page */}
           <div className="flex-1 bg-[#F5F0E8] rounded-l-lg shadow-[inset_-10px_0_20px_rgba(0,0,0,0.05),inset_0_0_10px_rgba(0,0,0,0.05)] min-h-[800px] flex flex-col relative overflow-hidden ring-1 ring-stone-300">
             {/* Center binding gradient */}
             <div className="absolute top-0 right-0 bottom-0 w-12 bg-gradient-to-l from-stone-400/40 to-transparent pointer-events-none z-10 mix-blend-multiply" />
             <div className="absolute top-0 right-0 bottom-0 w-[1px] bg-stone-300 pointer-events-none z-10" />
             
             {/* Page Content */}
             <div 
                className="p-6 md:p-10 flex-1 relative z-0" 
                style={{ 
                  backgroundImage: 'linear-gradient(transparent 96%, rgba(28, 25, 23, 0.04) 100%)', 
                  backgroundSize: '100% 28px',
                  backgroundPositionY: '8px'
                }}
             >
               {/* Page Header (Date) */}
               <div className="absolute top-4 right-8 font-mono text-xs text-stone-400 font-bold tracking-widest hidden md:block">
                 PAGE {TABS.findIndex(t => t.id === activeTab) * 2 + 1}
               </div>
               
               {renderLeftPage()}
             </div>
           </div>

           {/* Right Page */}
           <div className="flex-1 bg-[#F5F0E8] rounded-r-lg shadow-[inset_10px_0_20px_rgba(0,0,0,0.05),inset_0_0_10px_rgba(0,0,0,0.05)] min-h-[800px] flex flex-col relative overflow-hidden ring-1 ring-stone-300">
             {/* Center binding gradient */}
             <div className="absolute top-0 left-0 bottom-0 w-12 bg-gradient-to-r from-stone-400/40 to-transparent pointer-events-none z-10 mix-blend-multiply" />
             <div className="absolute top-0 left-0 bottom-0 w-[1px] bg-stone-300 pointer-events-none z-10" />
             
             {/* Page Content */}
             <div 
                className="p-6 md:p-10 flex-1 relative z-0" 
                style={{ 
                  backgroundImage: 'linear-gradient(transparent 96%, rgba(28, 25, 23, 0.04) 100%)', 
                  backgroundSize: '100% 28px',
                  backgroundPositionY: '8px'
                }}
             >
               {/* Page Header (Date) */}
               <div className="absolute top-4 left-8 font-mono text-xs text-stone-400 font-bold tracking-widest hidden md:block">
                 PAGE {TABS.findIndex(t => t.id === activeTab) * 2 + 2}
               </div>

               {renderRightPage()}
             </div>
           </div>

        </div>
      </main>

    </div>
  );
}
