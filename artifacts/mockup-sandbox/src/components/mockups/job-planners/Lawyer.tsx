import React, { useState } from 'react';
import { 
  Scale, 
  Clock, 
  FileText, 
  Phone, 
  CalendarDays, 
  CheckCircle2, 
  AlertCircle,
  Briefcase,
  Lock,
  ChevronRight,
  MoreHorizontal,
  Plus,
  Search,
  MessageSquare,
  Gavel
} from 'lucide-react';

export function Lawyer() {
  return (
    <div className="min-h-screen bg-[#F8F9FA] text-[#1A1A1A] font-sans pb-12">
      <style dangerouslySetInnerHTML={{__html: `
        @import url('https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,400;0,500;0,600;0,700;1,400;1,600&family=Inter:wght@300;400;500;600&display=swap');
        .font-serif { font-family: 'Playfair Display', serif; }
        .font-sans { font-family: 'Inter', sans-serif; }
      `}} />
      
      {/* Top Navigation / Header */}
      <header className="bg-[#0A1628] text-white py-4 px-8 border-b-4 border-[#C2A878] shadow-md sticky top-0 z-10">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="w-10 h-10 bg-[#C2A878] rounded-sm flex items-center justify-center shadow-inner">
              <Scale className="text-[#0A1628] w-6 h-6" strokeWidth={1.5} />
            </div>
            <div>
              <h1 className="font-serif text-2xl font-semibold tracking-wide text-[#F3F0EA]">Counsel's Docket</h1>
              <p className="text-xs text-[#9BA8B8] font-medium tracking-widest uppercase mt-0.5">Eleanor Vance, Esq. • Tuesday, October 24</p>
            </div>
          </div>
          <div className="flex items-center gap-6">
            <div className="flex items-center gap-2 bg-[#12233D] px-4 py-2 rounded border border-[#1C3354]">
              <Clock className="w-4 h-4 text-[#C2A878]" />
              <span className="text-sm font-medium">Billable Today: <strong className="text-[#C2A878]">6.4 hrs</strong></span>
            </div>
            <div className="flex items-center gap-3">
              <button className="text-[#9BA8B8] hover:text-white transition-colors">
                <Search className="w-5 h-5" />
              </button>
              <div className="w-px h-5 bg-[#1C3354]"></div>
              <div className="w-8 h-8 rounded-full bg-[#1C3354] border border-[#C2A878] flex items-center justify-center text-sm font-serif font-semibold">
                EV
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto mt-8 px-8 grid grid-cols-12 gap-8">
        
        {/* Left Column: Schedule & Tasks */}
        <div className="col-span-12 lg:col-span-8 space-y-8">
          
          {/* Court & Hearing Schedule */}
          <section className="bg-white rounded-md border border-[#E5E7EB] shadow-sm overflow-hidden">
            <div className="bg-[#F3F0EA] px-6 py-4 border-b border-[#E5E7EB] flex items-center justify-between">
              <h2 className="font-serif text-lg font-semibold text-[#0A1628] flex items-center gap-2">
                <Gavel className="w-5 h-5 text-[#C2A878]" />
                Today's Appearances
              </h2>
              <button className="text-xs font-medium text-[#0A1628] hover:text-[#C2A878] transition-colors uppercase tracking-wider flex items-center gap-1">
                View Calendar <ChevronRight className="w-3 h-3" />
              </button>
            </div>
            <div className="divide-y divide-[#F1F3F5]">
              <div className="p-6 flex items-start gap-4 hover:bg-[#FAFAFA] transition-colors relative group cursor-pointer">
                <div className="absolute left-0 top-0 bottom-0 w-1 bg-[#C2A878]"></div>
                <div className="min-w-[80px] text-right mt-1">
                  <p className="text-sm font-bold text-[#0A1628]">09:00 AM</p>
                  <p className="text-xs text-[#6B7280]">Circuit Court</p>
                </div>
                <div className="w-2.5 h-2.5 rounded-full bg-[#C2A878] mt-2 ring-4 ring-white shadow-sm"></div>
                <div className="flex-1">
                  <div className="flex justify-between items-start">
                    <div>
                      <h3 className="font-serif font-semibold text-lg text-[#0A1628]">Mercer v. Holloway Industries</h3>
                      <p className="text-sm text-[#4B5563] font-medium mt-1">Case No. 2023-CV-04982</p>
                    </div>
                    <span className="inline-flex items-center px-2 py-1 rounded text-xs font-medium bg-[#FFF8E6] text-[#B8860B] border border-[#FDE68A]">
                      Motion to Compel
                    </span>
                  </div>
                  <div className="mt-3 flex gap-4 text-sm text-[#6B7280]">
                    <span className="flex items-center gap-1.5"><CalendarDays className="w-4 h-4" /> Dept. 44, Hon. J. Reyes</span>
                    <span className="flex items-center gap-1.5"><Briefcase className="w-4 h-4" /> Opposing: S. Miller</span>
                  </div>
                </div>
              </div>

              <div className="p-6 flex items-start gap-4 hover:bg-[#FAFAFA] transition-colors cursor-pointer opacity-70">
                <div className="min-w-[80px] text-right mt-1">
                  <p className="text-sm font-bold text-[#0A1628] line-through decoration-2 decoration-gray-400">11:30 AM</p>
                  <p className="text-xs text-[#6B7280]">Zoom</p>
                </div>
                <div className="w-2.5 h-2.5 rounded-full bg-[#9CA3AF] mt-2 ring-4 ring-white shadow-sm"></div>
                <div className="flex-1">
                  <div className="flex justify-between items-start">
                    <div>
                      <h3 className="font-serif font-semibold text-lg text-[#6B7280]">Estate of R. Fontaine</h3>
                      <p className="text-sm text-[#9CA3AF] font-medium mt-1">Case No. 2023-PR-01124</p>
                    </div>
                    <span className="inline-flex items-center px-2 py-1 rounded text-xs font-medium bg-[#F3F4F6] text-[#6B7280] border border-[#E5E7EB]">
                      Status Conf. — Continued
                    </span>
                  </div>
                </div>
              </div>

              <div className="p-6 flex items-start gap-4 hover:bg-[#FAFAFA] transition-colors relative group cursor-pointer">
                <div className="absolute left-0 top-0 bottom-0 w-1 bg-[#1A3A28]"></div>
                <div className="min-w-[80px] text-right mt-1">
                  <p className="text-sm font-bold text-[#0A1628]">02:00 PM</p>
                  <p className="text-xs text-[#6B7280]">Chambers</p>
                </div>
                <div className="w-2.5 h-2.5 rounded-full bg-[#1A3A28] mt-2 ring-4 ring-white shadow-sm"></div>
                <div className="flex-1">
                  <div className="flex justify-between items-start">
                    <div>
                      <h3 className="font-serif font-semibold text-lg text-[#0A1628]">TechFlow LLC v. Chen</h3>
                      <p className="text-sm text-[#4B5563] font-medium mt-1">Case No. 2024-IP-00331</p>
                    </div>
                    <span className="inline-flex items-center px-2 py-1 rounded text-xs font-medium bg-[#E6F0EB] text-[#1A3A28] border border-[#A7C7B5]">
                      Settlement Conf.
                    </span>
                  </div>
                  <div className="mt-3 flex gap-4 text-sm text-[#6B7280]">
                    <span className="flex items-center gap-1.5"><CalendarDays className="w-4 h-4" /> Dept. 12, Hon. M. Davis</span>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Priority Task List */}
          <section className="bg-white rounded-md border border-[#E5E7EB] shadow-sm overflow-hidden">
            <div className="bg-white px-6 py-4 border-b border-[#E5E7EB] flex items-center justify-between">
              <h2 className="font-serif text-lg font-semibold text-[#0A1628] flex items-center gap-2">
                <FileText className="w-5 h-5 text-[#0A1628]" />
                Action Items & Deadlines
              </h2>
              <button className="w-8 h-8 rounded-full border border-[#E5E7EB] flex items-center justify-center hover:bg-[#F3F0EA] hover:text-[#C2A878] transition-colors">
                <Plus className="w-4 h-4" />
              </button>
            </div>
            <div className="p-2">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="text-xs text-[#6B7280] uppercase tracking-wider border-b border-[#F1F3F5]">
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Task</th>
                    <th className="px-4 py-3 font-medium">Matter</th>
                    <th className="px-4 py-3 font-medium text-right">Deadline</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F3F5]">
                  <tr className="hover:bg-[#FAFAFA] transition-colors group">
                    <td className="px-4 py-4 w-12">
                      <div className="w-5 h-5 rounded border-2 border-[#D1D5DB] flex items-center justify-center group-hover:border-[#C2A878] cursor-pointer"></div>
                    </td>
                    <td className="px-4 py-4">
                      <p className="text-sm font-semibold text-[#0A1628]">File Reply Brief — Summary Judgment</p>
                    </td>
                    <td className="px-4 py-4">
                      <p className="text-xs font-medium text-[#4B5563] bg-[#F3F4F6] px-2 py-1 rounded inline-block">Mercer v. Holloway</p>
                    </td>
                    <td className="px-4 py-4 text-right">
                      <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#DC2626] bg-[#FEF2F2] px-2 py-1 rounded">
                        <AlertCircle className="w-3.5 h-3.5" /> 5:00 PM
                      </div>
                    </td>
                  </tr>
                  <tr className="hover:bg-[#FAFAFA] transition-colors group">
                    <td className="px-4 py-4">
                      <div className="w-5 h-5 rounded border-2 border-[#D1D5DB] flex items-center justify-center group-hover:border-[#C2A878] cursor-pointer"></div>
                    </td>
                    <td className="px-4 py-4">
                      <p className="text-sm font-semibold text-[#0A1628]">Draft Motion to Dismiss</p>
                    </td>
                    <td className="px-4 py-4">
                      <p className="text-xs font-medium text-[#4B5563] bg-[#F3F4F6] px-2 py-1 rounded inline-block">State v. Kensington</p>
                    </td>
                    <td className="px-4 py-4 text-right">
                      <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#B8860B]">
                        Tomorrow
                      </div>
                    </td>
                  </tr>
                  <tr className="hover:bg-[#FAFAFA] transition-colors group">
                    <td className="px-4 py-4">
                      <div className="w-5 h-5 rounded bg-[#C2A878] flex items-center justify-center cursor-pointer">
                        <CheckCircle2 className="w-4 h-4 text-white" />
                      </div>
                    </td>
                    <td className="px-4 py-4">
                      <p className="text-sm font-semibold text-[#9CA3AF] line-through">Review Opposing Counsel's Interrogatories</p>
                    </td>
                    <td className="px-4 py-4">
                      <p className="text-xs font-medium text-[#9CA3AF] bg-[#F9FAFB] px-2 py-1 rounded inline-block">TechFlow LLC</p>
                    </td>
                    <td className="px-4 py-4 text-right">
                      <div className="text-xs font-medium text-[#9CA3AF]">
                        Completed
                      </div>
                    </td>
                  </tr>
                  <tr className="hover:bg-[#FAFAFA] transition-colors group">
                    <td className="px-4 py-4">
                      <div className="w-5 h-5 rounded border-2 border-[#D1D5DB] flex items-center justify-center group-hover:border-[#C2A878] cursor-pointer"></div>
                    </td>
                    <td className="px-4 py-4">
                      <p className="text-sm font-semibold text-[#0A1628]">Prepare Deposition Outline (Dr. Aris)</p>
                    </td>
                    <td className="px-4 py-4">
                      <p className="text-xs font-medium text-[#4B5563] bg-[#F3F4F6] px-2 py-1 rounded inline-block">Estate of R. Fontaine</p>
                    </td>
                    <td className="px-4 py-4 text-right">
                      <div className="text-xs font-medium text-[#6B7280]">
                        Oct 26
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* Client Communications */}
          <section className="bg-white rounded-md border border-[#E5E7EB] shadow-sm overflow-hidden">
             <div className="bg-white px-6 py-4 border-b border-[#E5E7EB]">
              <h2 className="font-serif text-lg font-semibold text-[#0A1628] flex items-center gap-2">
                <MessageSquare className="w-5 h-5 text-[#0A1628]" />
                Client Communications Log
              </h2>
            </div>
            <div className="p-6 grid grid-cols-2 gap-4">
              <div className="border border-[#E5E7EB] rounded p-4 hover:border-[#C2A878] transition-colors cursor-pointer bg-[#FCFCFD]">
                <div className="flex justify-between items-start mb-2">
                  <div className="flex items-center gap-2">
                    <Phone className="w-4 h-4 text-[#1A3A28]" />
                    <span className="text-sm font-bold text-[#0A1628]">Incoming Call</span>
                  </div>
                  <span className="text-xs text-[#6B7280] font-medium">10:15 AM</span>
                </div>
                <h4 className="font-serif text-md font-semibold text-[#0A1628]">Arthur Holloway</h4>
                <p className="text-xs text-[#4B5563] mt-2 line-clamp-2 leading-relaxed">
                  Discussed settlement strategy prior to tomorrow's mediation. Client is firm on the $1.2M floor. Advised on potential risks of proceeding to trial.
                </p>
                <div className="mt-3 text-xs font-medium text-[#C2A878] flex items-center gap-1">
                  <Clock className="w-3 h-3" /> 0.4 hrs billed
                </div>
              </div>
              <div className="border border-[#E5E7EB] rounded p-4 hover:border-[#C2A878] transition-colors cursor-pointer bg-[#FCFCFD]">
                <div className="flex justify-between items-start mb-2">
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-[#0A1628]" />
                    <span className="text-sm font-bold text-[#0A1628]">Email Sent</span>
                  </div>
                  <span className="text-xs text-[#6B7280] font-medium">08:30 AM</span>
                </div>
                <h4 className="font-serif text-md font-semibold text-[#0A1628]">Sarah Chen (TechFlow)</h4>
                <p className="text-xs text-[#4B5563] mt-2 line-clamp-2 leading-relaxed">
                  Forwarded drafted non-disclosure agreement for review. Requested signature before the afternoon settlement conference.
                </p>
                <div className="mt-3 text-xs font-medium text-[#C2A878] flex items-center gap-1">
                  <Clock className="w-3 h-3" /> 0.2 hrs billed
                </div>
              </div>
            </div>
          </section>

        </div>

        {/* Right Column: Tracking & Notes */}
        <div className="col-span-12 lg:col-span-4 space-y-8">
          
          {/* Billable Hours Tracker */}
          <section className="bg-white rounded-md border border-[#E5E7EB] shadow-sm overflow-hidden flex flex-col">
            <div className="bg-[#0A1628] px-6 py-4 border-b-2 border-[#C2A878]">
              <h2 className="font-serif text-lg font-semibold text-white flex items-center gap-2">
                <Clock className="w-5 h-5 text-[#C2A878]" />
                Time Entry
              </h2>
            </div>
            <div className="p-6 bg-white">
              <div className="flex justify-between items-end mb-6">
                <div>
                  <p className="text-xs text-[#6B7280] uppercase tracking-wider font-semibold">Total Today</p>
                  <p className="font-serif text-4xl text-[#0A1628] mt-1">6.4 <span className="text-lg text-[#6B7280] font-sans">hrs</span></p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-[#6B7280] uppercase tracking-wider font-semibold">Target</p>
                  <p className="text-lg text-[#0A1628] font-semibold mt-1">8.0 hrs</p>
                </div>
              </div>

              {/* Progress Bar */}
              <div className="w-full bg-[#F3F4F6] rounded-full h-2 mb-8 overflow-hidden">
                <div className="bg-[#1A3A28] h-2 rounded-full" style={{ width: '80%' }}></div>
              </div>

              <div className="space-y-4">
                <div className="flex justify-between items-center text-sm border-b border-[#F1F3F5] pb-3">
                  <div>
                    <p className="font-semibold text-[#0A1628]">Mercer v. Holloway</p>
                    <p className="text-xs text-[#6B7280]">Court Appearance, Prep</p>
                  </div>
                  <span className="font-mono font-medium text-[#1A3A28]">3.5</span>
                </div>
                <div className="flex justify-between items-center text-sm border-b border-[#F1F3F5] pb-3">
                  <div>
                    <p className="font-semibold text-[#0A1628]">TechFlow LLC</p>
                    <p className="text-xs text-[#6B7280]">Document Review</p>
                  </div>
                  <span className="font-mono font-medium text-[#1A3A28]">2.1</span>
                </div>
                <div className="flex justify-between items-center text-sm border-b border-[#F1F3F5] pb-3">
                  <div>
                    <p className="font-semibold text-[#0A1628]">Estate of R. Fontaine</p>
                    <p className="text-xs text-[#6B7280]">Client Call, Admin</p>
                  </div>
                  <span className="font-mono font-medium text-[#1A3A28]">0.8</span>
                </div>
              </div>

              <button className="w-full mt-6 bg-[#F3F0EA] hover:bg-[#EAE4D5] text-[#0A1628] font-semibold py-2.5 rounded transition-colors text-sm flex items-center justify-center gap-2 border border-[#E5E7EB]">
                <Plus className="w-4 h-4" /> New Time Entry
              </button>
            </div>
          </section>

          {/* Case Milestones */}
          <section className="bg-white rounded-md border border-[#E5E7EB] shadow-sm overflow-hidden">
            <div className="bg-white px-6 py-4 border-b border-[#E5E7EB]">
              <h2 className="font-serif text-lg font-semibold text-[#0A1628] flex items-center gap-2">
                <Scale className="w-5 h-5 text-[#0A1628]" />
                Active Milestones
              </h2>
            </div>
            <div className="p-6 space-y-6">
              
              <div className="relative pl-4 border-l-2 border-[#1A3A28]">
                <div className="absolute w-2.5 h-2.5 bg-[#1A3A28] rounded-full -left-[6px] top-1.5 ring-4 ring-white"></div>
                <p className="text-xs font-semibold text-[#1A3A28] uppercase tracking-wider mb-1">In 3 Days</p>
                <h4 className="text-sm font-bold text-[#0A1628]">Discovery Cut-off</h4>
                <p className="text-xs text-[#6B7280] mt-0.5">State v. Kensington</p>
              </div>

              <div className="relative pl-4 border-l-2 border-[#C2A878]">
                <div className="absolute w-2.5 h-2.5 bg-[#C2A878] rounded-full -left-[6px] top-1.5 ring-4 ring-white"></div>
                <p className="text-xs font-semibold text-[#C2A878] uppercase tracking-wider mb-1">Nov 12</p>
                <h4 className="text-sm font-bold text-[#0A1628]">Mediation Brief Due</h4>
                <p className="text-xs text-[#6B7280] mt-0.5">Mercer v. Holloway</p>
              </div>

              <div className="relative pl-4 border-l-2 border-[#E5E7EB]">
                <div className="absolute w-2.5 h-2.5 bg-[#E5E7EB] rounded-full -left-[6px] top-1.5 ring-4 ring-white"></div>
                <p className="text-xs font-semibold text-[#9CA3AF] uppercase tracking-wider mb-1">Dec 05</p>
                <h4 className="text-sm font-bold text-[#0A1628]">Trial Commencement</h4>
                <p className="text-xs text-[#6B7280] mt-0.5">TechFlow LLC v. Chen</p>
              </div>

            </div>
          </section>

          {/* Confidential Notes */}
          <section className="bg-[#FAFAFA] rounded-md border border-[#E5E7EB] shadow-sm overflow-hidden relative">
            <div className="absolute top-0 left-0 right-0 h-1 bg-[#0A1628]"></div>
            <div className="px-6 py-4 flex items-center justify-between border-b border-[#E5E7EB]">
              <h2 className="font-serif text-lg font-semibold text-[#0A1628] flex items-center gap-2">
                <Lock className="w-4 h-4 text-[#6B7280]" />
                Counsel's Notes
              </h2>
              <MoreHorizontal className="w-5 h-5 text-[#9CA3AF] cursor-pointer" />
            </div>
            <div className="p-6">
              <textarea 
                className="w-full h-40 bg-transparent resize-none focus:outline-none text-sm text-[#4B5563] leading-relaxed placeholder:text-[#9CA3AF]"
                placeholder="Securely record case theories, strategy adjustments, or privileged observations..."
                defaultValue="TechFlow Settlement: \nOpposing counsel seemed unusually eager to settle during the morning call. Consider pushing for higher floor tomorrow. \n\nCheck local rules for Dept 12 regarding electronic evidence presentation before the 2pm."
              ></textarea>
            </div>
          </section>

        </div>

      </main>
    </div>
  );
}
