import React from 'react';
import {
  Clock, CheckCircle2, MoreHorizontal, ArrowRight,
  MessageSquare, Briefcase, Layers, Star, Pin, Plus
} from 'lucide-react';

export function Designer() {
  return (
    <div className="min-h-screen bg-[#FDFBF7] font-sans text-[#5C5866] p-6 md:p-12 selection:bg-[#C19B5E] selection:text-white relative overflow-hidden">
      <style dangerouslySetInnerHTML={{__html: `
        @import url('https://fonts.googleapis.com/css2?family=Instrument+Sans:ital,wght@0,400..700;1,400..700&family=Playfair+Display:ital,wght@0,400..900;1,400..900&display=swap');
        .font-serif { font-family: 'Playfair Display', serif; }
        .font-sans { font-family: 'Instrument Sans', sans-serif; }
      `}} />

      {/* Background subtle noise/texture */}
      <div 
        className="fixed inset-0 pointer-events-none opacity-[0.02] mix-blend-multiply z-0" 
        style={{ backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noiseFilter'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.65' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noiseFilter)'/%3E%3C/svg%3E")` }}
      ></div>

      <div className="max-w-[1400px] mx-auto relative z-10">
        <header className="mb-16 flex flex-col md:flex-row md:justify-between md:items-end gap-6 border-b border-[#EAE6DF] pb-8">
          <div>
            <h2 className="text-[#C19B5E] font-medium tracking-[0.2em] uppercase text-xs mb-4 flex items-center gap-3">
              <span className="w-8 h-px bg-[#C19B5E]"></span> Project Planner
            </h2>
            <h1 className="font-serif text-5xl md:text-7xl text-[#1A1C29] tracking-tight leading-none">Studio Focus</h1>
          </div>
          <div className="md:text-right">
            <p className="font-serif text-3xl md:text-4xl text-[#1A1C29] italic">October 12—16</p>
            <p className="text-sm text-[#685C7B] mt-3 font-medium tracking-widest uppercase">Week 42 • Q4</p>
          </div>
        </header>

        <main className="grid grid-cols-1 md:grid-cols-12 gap-8 md:gap-12">

          {/* Left Column (3) */}
          <div className="col-span-1 md:col-span-12 lg:col-span-3 space-y-12">
            
            {/* Daily Focus */}
            <section>
              <div className="flex items-center gap-3 mb-5">
                <Star className="w-5 h-5 text-[#C19B5E]" />
                <h3 className="font-serif text-2xl text-[#1A1C29]">Today's Focus</h3>
              </div>
              <div className="bg-white p-7 rounded-2xl border border-[#EAE6DF] shadow-[0_8px_30px_-6px_rgba(26,28,41,0.04)] relative overflow-hidden group">
                <div className="absolute top-0 left-0 w-1.5 h-full bg-[#C19B5E] opacity-80 group-hover:opacity-100 transition-opacity"></div>
                <h4 className="font-serif text-2xl text-[#1A1C29] mb-3 leading-tight">Finalize Lumen Guidelines</h4>
                <p className="text-sm text-[#685C7B] leading-relaxed mb-6">Complete typography and color system sections. Export as interactive PDF for final client review tomorrow.</p>
                <div className="flex items-center justify-between text-sm font-medium text-[#C19B5E] bg-[#FCFAF7] px-4 py-3 rounded-xl border border-[#EAE6DF]/60">
                  <span className="flex items-center gap-2"><Clock className="w-4 h-4" /> 3 hours blocked</span>
                  <button className="hover:text-[#1A1C29] transition-colors"><CheckCircle2 className="w-5 h-5" /></button>
                </div>
              </div>
            </section>

            {/* Time Log */}
            <section>
              <div className="flex items-center gap-3 mb-5">
                <Clock className="w-5 h-5 text-[#685C7B]" />
                <h3 className="font-serif text-2xl text-[#1A1C29]">Time Log</h3>
              </div>
              <div className="bg-white p-7 rounded-2xl border border-[#EAE6DF] shadow-[0_8px_30px_-6px_rgba(26,28,41,0.04)]">
                <div className="space-y-6">
                  {[
                    { time: "09:00", task: "Lumen Guidelines", duration: "2h 30m", type: "Deep Work" },
                    { time: "11:30", task: "Email & Admin", duration: "30m", type: "Shallow" },
                    { time: "13:00", task: "Volta App Feedback", duration: "2h", type: "Deep Work" },
                    { time: "15:30", task: "Kinfolk Moodboard", duration: "1h 30m", type: "Creative" }
                  ].map((log, i) => (
                    <div key={i} className="flex gap-5 group">
                      <div className="text-xs font-bold tracking-wider text-[#685C7B] w-12 pt-1">{log.time}</div>
                      <div className="flex-1 relative">
                        <div className="absolute -left-7 top-1.5 w-2.5 h-2.5 rounded-full border-[2px] border-white ring-1 ring-[#EAE6DF] bg-[#F3F1EC] group-hover:bg-[#C19B5E] group-hover:ring-[#C19B5E] transition-colors" />
                        {i !== 3 && <div className="absolute -left-[23px] top-4 bottom-[-1.5rem] w-px bg-[#EAE6DF] group-hover:bg-[#C19B5E]/30 transition-colors" />}
                        <div className="bg-[#FCFAF7] p-4 rounded-xl border border-transparent group-hover:border-[#EAE6DF] group-hover:bg-white group-hover:shadow-[0_4px_12px_rgba(0,0,0,0.02)] transition-all">
                          <p className="text-sm font-medium text-[#1A1C29]">{log.task}</p>
                          <p className="text-xs font-medium tracking-wide text-[#685C7B] mt-1.5">{log.duration} • <span className="text-[#C19B5E]">{log.type}</span></p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>

          </div>

          {/* Middle Column (5) */}
          <div className="col-span-1 md:col-span-12 lg:col-span-5 space-y-12">
            
            {/* Active Projects */}
            <section>
              <div className="flex items-center justify-between mb-5">
                <div className="flex items-center gap-3">
                  <Briefcase className="w-5 h-5 text-[#1A1C29]" />
                  <h3 className="font-serif text-2xl text-[#1A1C29]">Active Projects</h3>
                </div>
                <button className="text-xs font-bold tracking-widest uppercase text-[#1A1C29] flex items-center gap-1.5 hover:text-[#C19B5E] transition-colors">
                  View All <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="space-y-5">
                {[
                  { name: "Lumen Brand Identity", client: "Lumen Health", status: "In Progress", progress: 75, color: "bg-[#1A1C29]" },
                  { name: "Volta App Redesign", client: "Volta Mobility", status: "Review", progress: 90, color: "bg-[#C19B5E]" },
                  { name: "Kinfolk Editorial Spread", client: "Kinfolk Magazine", status: "Briefing", progress: 15, color: "bg-[#685C7B]" }
                ].map((project, i) => (
                  <div key={i} className="bg-white p-6 rounded-2xl border border-[#EAE6DF] shadow-[0_8px_30px_-6px_rgba(26,28,41,0.04)] group hover:border-[#C19B5E]/40 hover:shadow-[0_12px_40px_-6px_rgba(193,155,94,0.1)] transition-all duration-300 cursor-pointer">
                    <div className="flex justify-between items-start mb-6">
                      <div>
                        <p className="text-xs font-medium tracking-widest uppercase text-[#685C7B] mb-2">{project.client}</p>
                        <h4 className="font-serif text-2xl text-[#1A1C29] group-hover:text-[#C19B5E] transition-colors">{project.name}</h4>
                      </div>
                      <span className="text-[10px] uppercase tracking-widest font-bold px-3 py-1.5 rounded-full bg-[#FCFAF7] border border-[#EAE6DF] text-[#1A1C29]">
                        {project.status}
                      </span>
                    </div>

                    <div>
                      <div className="flex justify-between text-xs font-medium mb-2.5">
                        <span className="text-[#685C7B] tracking-wide">Overall Progress</span>
                        <span className="text-[#1A1C29] font-bold">{project.progress}%</span>
                      </div>
                      <div className="h-1.5 w-full bg-[#F3F1EC] rounded-full overflow-hidden">
                        <div className={`h-full ${project.color} rounded-full transition-all duration-1000 ease-out`} style={{ width: `${project.progress}%` }} />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Client Feedback */}
            <section>
              <div className="flex items-center gap-3 mb-5">
                <MessageSquare className="w-5 h-5 text-[#685C7B]" />
                <h3 className="font-serif text-2xl text-[#1A1C29]">Feedback Loop</h3>
              </div>
              <div className="bg-white rounded-2xl border border-[#EAE6DF] shadow-[0_8px_30px_-6px_rgba(26,28,41,0.04)] overflow-hidden">
                {[
                  { project: "Volta App", comment: "Can we make the primary CTA button slightly more prominent on mobile? The rest looks absolutely perfect.", status: "Pending", user: "Sarah L.", time: "2h ago" },
                  { project: "Lumen Brand", comment: "Love the color palette! Let's proceed with Option B for all the marketing collateral moving forward.", status: "Resolved", user: "Marcus T.", time: "Yesterday" }
                ].map((feedback, i) => (
                  <div key={i} className={`p-6 ${i !== 0 ? 'border-t border-[#F3F1EC]' : ''} ${feedback.status === 'Resolved' ? 'bg-[#FCFAF7]/50 opacity-70' : 'group hover:bg-[#FCFAF7]/30 transition-colors'}`}>
                    <div className="flex justify-between items-start mb-4">
                      <span className="text-xs font-bold tracking-wider uppercase text-[#1A1C29] bg-[#EAE6DF]/50 px-2.5 py-1 rounded-md">{feedback.project}</span>
                      <span className="text-[10px] font-medium tracking-wide text-[#685C7B] uppercase">{feedback.time}</span>
                    </div>
                    <p className="text-sm text-[#5C5866] leading-relaxed mb-5 italic font-serif text-lg">"{feedback.comment}"</p>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-xs font-bold tracking-wide text-[#685C7B]">
                        <div className="w-6 h-6 rounded-full bg-[#1A1C29] flex items-center justify-center text-[10px] text-white">{feedback.user.charAt(0)}</div>
                        {feedback.user}
                      </div>
                      {feedback.status === 'Pending' ? (
                        <button className="text-[10px] font-bold tracking-widest uppercase text-[#C19B5E] hover:text-white hover:bg-[#C19B5E] transition-all border border-[#C19B5E]/30 px-4 py-2 rounded-full">Resolve</button>
                      ) : (
                        <span className="text-[10px] font-bold tracking-widest uppercase text-[#685C7B] flex items-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5" /> Resolved</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>

          </div>

          {/* Right Column (4) */}
          <div className="col-span-1 md:col-span-12 lg:col-span-4 space-y-12">
            
            {/* Deliverables */}
            <section>
              <div className="flex items-center gap-3 mb-5">
                <Layers className="w-5 h-5 text-[#1A1C29]" />
                <h3 className="font-serif text-2xl text-[#1A1C29]">Deliverables</h3>
              </div>
              <div className="bg-[#1A1C29] text-white p-7 rounded-2xl shadow-xl relative overflow-hidden">
                {/* Decorative background blur */}
                <div className="absolute -top-32 -right-32 w-80 h-80 bg-[#C19B5E]/10 rounded-full blur-3xl pointer-events-none"></div>

                <div className="space-y-6 relative z-10">
                  {[
                    { title: "Brand Guidelines PDF", project: "Lumen", day: "Wed", date: "14", type: "Document" },
                    { title: "Home Page Mockups", project: "Volta", day: "Thu", date: "15", type: "Figma" },
                    { title: "Concept Moodboard", project: "Kinfolk", day: "Fri", date: "16", type: "Presentation" }
                  ].map((item, i) => (
                    <div key={i} className="flex gap-5 items-center group cursor-pointer">
                      <div className="flex flex-col items-center justify-center w-14 h-14 bg-white/5 rounded-xl border border-white/10 group-hover:bg-[#C19B5E]/20 group-hover:border-[#C19B5E]/40 transition-all duration-300">
                        <span className="text-[10px] font-bold tracking-widest text-white/50 uppercase mb-0.5">{item.day}</span>
                        <span className="text-xl font-serif leading-none">{item.date}</span>
                      </div>
                      <div className="flex-1">
                        <h4 className="text-base font-medium text-white/90 group-hover:text-[#C19B5E] transition-colors">{item.title}</h4>
                        <p className="text-[11px] font-bold tracking-widest text-white/40 mt-1.5 uppercase">{item.project} • {item.type}</p>
                      </div>
                    </div>
                  ))}
                </div>
                <button className="w-full mt-8 py-3.5 rounded-xl border border-white/10 text-[11px] font-bold tracking-widest uppercase hover:bg-white/5 hover:border-white/20 transition-all flex items-center justify-center gap-2 text-white/80">
                  <Plus className="w-4 h-4" /> Add Deliverable
                </button>
              </div>
            </section>

            {/* Inspiration Pinboard */}
            <section>
              <div className="flex items-center justify-between mb-5">
                <div className="flex items-center gap-3">
                  <Pin className="w-5 h-5 text-[#685C7B]" />
                  <h3 className="font-serif text-2xl text-[#1A1C29]">Pinboard</h3>
                </div>
                <button className="text-[#685C7B] hover:text-[#1A1C29] transition-colors"><MoreHorizontal className="w-5 h-5" /></button>
              </div>

              <div className="grid grid-cols-2 gap-4">
                {/* Box 1 */}
                <div className="col-span-2 aspect-[2/1] rounded-2xl relative overflow-hidden group border border-[#EAE6DF] cursor-pointer">
                  <div className="absolute inset-0 bg-[#E8E6E1]"></div>
                  <div className="absolute inset-0 opacity-[0.15] bg-[radial-gradient(circle_at_2px_2px,#1A1C29_1px,transparent_0)] bg-[length:12px_12px]"></div>
                  <div className="absolute inset-0 p-5 flex flex-col justify-end bg-gradient-to-t from-[#1A1C29]/70 via-[#1A1C29]/20 to-transparent opacity-0 group-hover:opacity-100 transition-all duration-300">
                    <span className="text-white text-sm font-medium tracking-wide">Typography references</span>
                  </div>
                </div>

                {/* Box 2 */}
                <div className="aspect-square rounded-2xl relative overflow-hidden group border border-[#EAE6DF] cursor-pointer">
                  <div className="absolute inset-0 bg-[#1A1C29]"></div>
                  <div className="absolute inset-0 opacity-40 mix-blend-overlay bg-[linear-gradient(45deg,transparent_25%,rgba(255,255,255,.3)_50%,transparent_75%,transparent_100%)] bg-[length:16px_16px]"></div>
                  <div className="absolute inset-0 p-4 flex flex-col justify-end bg-gradient-to-t from-black/60 to-transparent opacity-0 group-hover:opacity-100 transition-all duration-300">
                    <span className="text-white text-xs font-medium tracking-wide">Volta UI Concepts</span>
                  </div>
                </div>

                {/* Box 3 */}
                <div className="aspect-square rounded-2xl relative overflow-hidden group bg-[#C19B5E] cursor-pointer hover:shadow-[0_12px_30px_-6px_rgba(193,155,94,0.3)] transition-all duration-300 hover:-translate-y-1">
                  <div className="absolute inset-0 opacity-20 bg-[url('data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI4IiBoZWlnaHQ9IjgiPgo8cmVjdCB3aWR0aD0iOCIgaGVpZ2h0PSI4IiBmaWxsPSIjZmZmIj48L3JlY3Q+CjxwYXRoIGQ9Ik0wIDBMODggWk04IDBMMCA4IFoiIHN0cm9rZT0iIzAwMCIgc3Ryb2tlLXdpZHRoPSIxIj48L3BhdGg+Cjwvc3ZnPg==')]"></div>
                  <div className="absolute inset-0 flex items-center justify-center">
                    <div className="w-12 h-12 rounded-full bg-white/20 backdrop-blur-md flex items-center justify-center text-white border border-white/30 group-hover:bg-white/30 group-hover:scale-110 transition-all duration-300">
                      <Plus className="w-6 h-6" />
                    </div>
                  </div>
                </div>
              </div>
            </section>

          </div>

        </main>
      </div>

      {/* Floating Action Button */}
      <button className="fixed bottom-8 right-8 w-14 h-14 bg-[#1A1C29] text-white rounded-full shadow-[0_12px_30px_-6px_rgba(26,28,41,0.3)] flex items-center justify-center hover:bg-[#C19B5E] hover:-translate-y-1 hover:shadow-[0_16px_40px_-6px_rgba(193,155,94,0.4)] transition-all duration-300 z-50 group">
        <Plus className="w-6 h-6 group-hover:rotate-90 transition-transform duration-300" />
      </button>
    </div>
  );
}
