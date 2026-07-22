import React, { useState } from "react";
import {
  HardHat,
  Clock,
  MapPin,
  Phone,
  Truck,
  Wrench,
  FileText,
  DollarSign,
  CloudSun,
  CheckCircle2,
  Circle,
  MoreVertical,
  Plus,
  AlertCircle,
  Calendar,
  PenTool,
  Hammer
} from "lucide-react";

// Mock Data
const SCHEDULE = [
  { id: 1, time: "06:30", period: "AM", title: "Material Run", location: "Pro Desk - Builders Supply", icon: Truck, highlight: true },
  { id: 2, time: "07:30", period: "AM", title: "Meet Framing Crew", location: "Riverside Office Buildout", detail: "Sub: Martinez Framing (4 workers)", icon: Hammer, highlight: false },
  { id: 3, time: "09:00", period: "AM", title: "Inspector Walk-through", location: "Riverside Office Buildout", detail: "City Inspector - Rough Plumbing", icon: FileText, highlight: true },
  { id: 4, time: "11:30", period: "AM", title: "Cabinet Delivery & Install", location: "Hernandez Kitchen", detail: "Check inventory against invoice", icon: Truck, highlight: false },
  { id: 5, time: "02:00", period: "PM", title: "Estimate Meeting", location: "Johnson Residence", detail: "Deck & Patio Extension", icon: PenTool, highlight: false },
  { id: 6, time: "04:00", period: "PM", title: "Punch List Review", location: "Smith Garage Addition", detail: "Final walk before sign-off", icon: AlertCircle, highlight: true },
];

const PROJECTS = [
  {
    id: "P-101",
    name: "Hernandez Kitchen",
    status: "Cabinets & Trim",
    budget: 45000,
    spent: 32150,
    subs: ["Perez Electric", "Apex Plumbing"],
    color: "bg-amber-600",
  },
  {
    id: "P-102",
    name: "Riverside Office Buildout",
    status: "Framing & Rough-in",
    budget: 120000,
    spent: 24000,
    subs: ["Martinez Framing", "Valley HVAC"],
    color: "bg-blue-600",
  },
  {
    id: "P-103",
    name: "Smith Garage Addition",
    status: "Final Inspection",
    budget: 65000,
    spent: 62500,
    subs: ["City Inspector", "Elite Finishers"],
    color: "bg-emerald-600",
  },
];

const FOLLOW_UPS = [
  { id: 1, type: "call", text: "Mrs. Hernandez re: countertop delay", done: false },
  { id: 2, type: "email", text: "Updated invoice to Riverside property manager", done: true },
  { id: 3, type: "file", text: "Send estimate to Johnson for deck", done: false },
  { id: 4, type: "call", text: "Electrician scheduling for next Tuesday", done: false },
];

const MATERIALS = [
  { id: 1, text: "Call city about Riverside electrical permit delay", urgent: true, done: false },
  { id: 2, text: "Order 40sq ft subway tile for Hernandez backsplash", urgent: false, done: false },
  { id: 3, text: "Pick up custom vanity from supplier for Davis bath", urgent: false, done: true },
];

export function Contractor() {
  const [tasks, setTasks] = useState(FOLLOW_UPS);
  const [materials, setMaterials] = useState(MATERIALS);

  const toggleTask = (id: number) => setTasks(tasks.map(t => t.id === id ? { ...t, done: !t.done } : t));
  const toggleMaterial = (id: number) => setMaterials(materials.map(m => m.id === id ? { ...m, done: !m.done } : m));

  const formatCurrency = (val: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(val);
  const getProgress = (spent: number, budget: number) => Math.min(100, Math.round((spent / budget) * 100));

  return (
    <div className="min-h-screen bg-[#f3f0e8] text-stone-900 font-sans selection:bg-[#c2410c] selection:text-white pb-12">
      {/* Top Navigation Bar */}
      <header className="bg-[#1c1917] text-[#f5f5f4] sticky top-0 z-10 border-b-4 border-[#c2410c] shadow-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center py-4 md:h-20 gap-4">
            <div className="flex items-center gap-4">
              <div className="bg-[#c2410c] p-2 rounded flex items-center justify-center">
                <HardHat className="text-[#f5f5f4]" size={28} strokeWidth={2.5} />
              </div>
              <div>
                <h1 className="text-2xl font-bold tracking-tight uppercase leading-none">Field Command</h1>
                <p className="text-stone-400 text-sm font-mono mt-1 tracking-wider">SUPERINTENDENT LOG</p>
              </div>
            </div>
            
            <div className="flex items-center gap-6 font-mono text-sm">
              <div className="flex items-center gap-2 bg-stone-800 px-3 py-1.5 rounded border border-stone-700">
                <Calendar size={16} className="text-[#c2410c]" />
                <span>OCT 24, 2024</span>
              </div>
              <div className="flex items-center gap-2 bg-stone-800 px-3 py-1.5 rounded border border-stone-700">
                <CloudSun size={16} className="text-amber-500" />
                <span>68° CLEAR</span>
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          
          {/* Column 1: Daily Schedule (Timeline) */}
          <div className="lg:col-span-5 space-y-6">
            <div className="flex items-center justify-between border-b-2 border-stone-300 pb-2">
              <h2 className="text-lg font-bold uppercase tracking-widest text-stone-900 flex items-center gap-2">
                <Clock size={20} className="text-[#c2410c]" />
                Daily Schedule
              </h2>
              <button className="text-[#c2410c] hover:bg-[#c2410c]/10 p-1 rounded transition-colors">
                <Plus size={20} />
              </button>
            </div>

            <div className="bg-white rounded-sm border border-stone-300 shadow-sm p-5 space-y-0">
              {SCHEDULE.map((item, index) => {
                const Icon = item.icon;
                const isLast = index === SCHEDULE.length - 1;
                return (
                  <div key={item.id} className="relative flex gap-4 group">
                    {/* Timeline line */}
                    {!isLast && (
                      <div className="absolute left-[39px] top-10 bottom-[-16px] w-[2px] bg-stone-200 group-hover:bg-[#c2410c] transition-colors" />
                    )}
                    
                    {/* Time Column */}
                    <div className="w-20 pt-1 flex flex-col items-end shrink-0">
                      <span className="font-mono text-lg font-bold leading-none text-stone-900">{item.time}</span>
                      <span className="font-mono text-xs text-stone-500">{item.period}</span>
                    </div>

                    {/* Timeline Node */}
                    <div className="relative z-10 shrink-0 pt-1.5">
                      <div className={`w-3 h-3 rounded-full border-2 bg-white ${item.highlight ? 'border-[#c2410c] shadow-[0_0_0_2px_#f5f5f4,0_0_0_4px_#c2410c]' : 'border-stone-400 group-hover:border-[#c2410c]'}`} />
                    </div>

                    {/* Content */}
                    <div className="pb-8 flex-1">
                      <div className="bg-stone-50 border border-stone-200 rounded p-3 hover:border-stone-300 transition-colors">
                        <div className="flex items-start justify-between">
                          <h3 className="font-bold text-stone-800">{item.title}</h3>
                          <Icon size={16} className="text-stone-400 shrink-0 mt-0.5" />
                        </div>
                        <div className="flex items-center gap-1.5 mt-2 text-sm text-stone-600 font-medium">
                          <MapPin size={14} className="text-[#c2410c]" />
                          {item.location}
                        </div>
                        {item.detail && (
                          <div className="mt-2 text-sm text-stone-500 border-l-2 border-stone-300 pl-2 ml-1">
                            {item.detail}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Column 2 & 3: Projects, Tasks, and Budgets */}
          <div className="lg:col-span-7 space-y-8">
            
            {/* Active Job Sites */}
            <section className="space-y-4">
              <div className="flex items-center justify-between border-b-2 border-stone-300 pb-2">
                <h2 className="text-lg font-bold uppercase tracking-widest text-stone-900 flex items-center gap-2">
                  <HardHat size={20} className="text-[#c2410c]" />
                  Active Job Sites
                </h2>
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {PROJECTS.map((project) => {
                  const progress = getProgress(project.spent, project.budget);
                  const isOverBudget = progress >= 100;
                  const isNearingBudget = progress >= 85 && progress < 100;
                  
                  return (
                    <div key={project.id} className="bg-white border border-stone-300 rounded-sm shadow-sm overflow-hidden flex flex-col">
                      <div className="p-4 border-b border-stone-100 flex-1">
                        <div className="flex justify-between items-start mb-2">
                          <span className="text-xs font-mono font-bold text-stone-500 bg-stone-100 px-2 py-0.5 rounded">{project.id}</span>
                          <button><MoreVertical size={16} className="text-stone-400" /></button>
                        </div>
                        <h3 className="font-bold text-lg text-stone-900 leading-tight mb-1">{project.name}</h3>
                        <p className="text-sm font-medium text-[#c2410c]">{project.status}</p>
                        
                        <div className="mt-4 flex flex-wrap gap-1">
                          {project.subs.map(sub => (
                            <span key={sub} className="text-[10px] uppercase font-bold tracking-wider bg-stone-100 border border-stone-200 text-stone-600 px-1.5 py-0.5 rounded-sm">
                              {sub}
                            </span>
                          ))}
                        </div>
                      </div>
                      
                      {/* Budget Bar */}
                      <div className="bg-stone-50 p-4 border-t border-stone-200">
                        <div className="flex justify-between items-end mb-2">
                          <div>
                            <p className="text-[10px] uppercase font-bold text-stone-500 tracking-wider">Spent</p>
                            <p className="font-mono font-bold text-stone-900">{formatCurrency(project.spent)}</p>
                          </div>
                          <div className="text-right">
                            <p className="text-[10px] uppercase font-bold text-stone-500 tracking-wider">Budget</p>
                            <p className="font-mono text-stone-600">{formatCurrency(project.budget)}</p>
                          </div>
                        </div>
                        <div className="h-2 w-full bg-stone-200 rounded-full overflow-hidden">
                          <div 
                            className={`h-full ${isOverBudget ? 'bg-red-600' : isNearingBudget ? 'bg-amber-500' : 'bg-emerald-600'}`} 
                            style={{ width: `${progress}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
                
                {/* Add New Project Card */}
                <button className="border-2 border-dashed border-stone-300 rounded-sm flex flex-col items-center justify-center p-6 text-stone-400 hover:text-[#c2410c] hover:border-[#c2410c] hover:bg-[#c2410c]/5 transition-all min-h-[220px]">
                  <Plus size={32} className="mb-2" />
                  <span className="font-bold uppercase tracking-widest text-sm">New Job Site</span>
                </button>
              </div>
            </section>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              
              {/* Materials & Permits */}
              <section className="space-y-4">
                <div className="flex items-center justify-between border-b-2 border-stone-300 pb-2">
                  <h2 className="text-lg font-bold uppercase tracking-widest text-stone-900 flex items-center gap-2">
                    <Wrench size={20} className="text-[#c2410c]" />
                    Materials / Permits
                  </h2>
                </div>
                <div className="bg-white border border-stone-300 rounded-sm p-2 shadow-sm">
                  {materials.map(item => (
                    <button 
                      key={item.id}
                      onClick={() => toggleMaterial(item.id)}
                      className="w-full flex items-start gap-3 p-3 text-left hover:bg-stone-50 rounded group transition-colors"
                    >
                      <div className="shrink-0 mt-0.5">
                        {item.done ? (
                          <CheckCircle2 size={18} className="text-emerald-600" />
                        ) : (
                          <Circle size={18} className="text-stone-300 group-hover:text-[#c2410c]" />
                        )}
                      </div>
                      <div className={`text-sm ${item.done ? 'text-stone-400 line-through' : 'text-stone-700 font-medium'}`}>
                        {item.text}
                        {item.urgent && !item.done && (
                          <span className="ml-2 inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-red-100 text-red-700 uppercase tracking-wider">
                            Urgent
                          </span>
                        )}
                      </div>
                    </button>
                  ))}
                  <div className="p-3 border-t border-stone-100 mt-1">
                    <button className="text-sm font-bold text-[#c2410c] hover:text-[#a0350a] flex items-center gap-1">
                      <Plus size={16} /> Add Item
                    </button>
                  </div>
                </div>
              </section>

              {/* Client Follow-ups */}
              <section className="space-y-4">
                <div className="flex items-center justify-between border-b-2 border-stone-300 pb-2">
                  <h2 className="text-lg font-bold uppercase tracking-widest text-stone-900 flex items-center gap-2">
                    <Phone size={20} className="text-[#c2410c]" />
                    Client Comms
                  </h2>
                </div>
                <div className="bg-white border border-stone-300 rounded-sm p-2 shadow-sm">
                  {tasks.map(task => (
                    <button 
                      key={task.id}
                      onClick={() => toggleTask(task.id)}
                      className="w-full flex items-start gap-3 p-3 text-left hover:bg-stone-50 rounded group transition-colors"
                    >
                      <div className="shrink-0 mt-0.5">
                        {task.done ? (
                          <CheckCircle2 size={18} className="text-emerald-600" />
                        ) : (
                          <Circle size={18} className="text-stone-300 group-hover:text-[#c2410c]" />
                        )}
                      </div>
                      <div className={`text-sm ${task.done ? 'text-stone-400 line-through' : 'text-stone-700 font-medium'}`}>
                        {task.text}
                      </div>
                    </button>
                  ))}
                  <div className="p-3 border-t border-stone-100 mt-1">
                    <button className="text-sm font-bold text-[#c2410c] hover:text-[#a0350a] flex items-center gap-1">
                      <Plus size={16} /> Add Follow-up
                    </button>
                  </div>
                </div>
              </section>
            </div>

            {/* End of Day Notes */}
            <section className="space-y-4 pt-4">
              <div className="flex items-center justify-between border-b-2 border-stone-300 pb-2">
                <h2 className="text-lg font-bold uppercase tracking-widest text-stone-900 flex items-center gap-2">
                  <FileText size={20} className="text-[#c2410c]" />
                  End of Day Notes
                </h2>
                <span className="text-xs font-mono text-stone-500">AUTOSAVED</span>
              </div>
              <textarea 
                className="w-full h-32 p-4 bg-white border border-stone-300 rounded-sm shadow-sm focus:border-[#c2410c] focus:ring-1 focus:ring-[#c2410c] outline-none resize-none font-medium text-stone-800 placeholder:text-stone-400"
                placeholder="Log delays, safety incidents, weather impacts, or notes for tomorrow..."
                defaultValue="Framing crew at Riverside needs another set of plans printed. Plumber noted a potential conflict with HVAC duct running through joists in Kitchen remodel—need to coordinate a call tomorrow AM."
              />
            </section>

          </div>
        </div>
      </main>
    </div>
  );
}
