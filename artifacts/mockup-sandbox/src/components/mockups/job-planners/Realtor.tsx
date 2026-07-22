import React, { useState } from "react";
import { 
  Calendar, 
  MapPin, 
  Clock, 
  Phone, 
  Mail, 
  CheckCircle2, 
  Circle,
  Home,
  TrendingUp,
  DollarSign,
  Users,
  Search,
  Bell,
  MoreHorizontal,
  ChevronRight,
  Plus
} from "lucide-react";

export function Realtor() {
  const [activeTab, setActiveTab] = useState("overview");

  return (
    <div className="min-h-screen bg-[#FDFBF5] text-[#3E3129] font-sans selection:bg-[#E27D60] selection:text-white">
      {/* Navigation */}
      <nav className="border-b border-[#EBE3D5] bg-[#FDFBF5]/80 backdrop-blur-md sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded bg-[#E27D60] flex items-center justify-center">
              <Home className="w-4 h-4 text-white" />
            </div>
            <span className="font-semibold text-lg tracking-tight">Atelier Realty</span>
          </div>
          <div className="hidden md:flex space-x-8 text-sm font-medium text-[#7A6B63]">
            <button className="text-[#E27D60] border-b-2 border-[#E27D60] h-16">Dashboard</button>
            <button className="hover:text-[#3E3129] transition-colors h-16">Pipeline</button>
            <button className="hover:text-[#3E3129] transition-colors h-16">Clients</button>
            <button className="hover:text-[#3E3129] transition-colors h-16">Properties</button>
          </div>
          <div className="flex items-center gap-4">
            <button className="p-2 rounded-full hover:bg-[#F2EAE0] text-[#7A6B63] transition-colors">
              <Search className="w-5 h-5" />
            </button>
            <button className="p-2 rounded-full hover:bg-[#F2EAE0] text-[#7A6B63] relative transition-colors">
              <Bell className="w-5 h-5" />
              <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-[#E27D60] rounded-full border border-[#FDFBF5]"></span>
            </button>
            <div className="w-9 h-9 rounded-full bg-[#D4C3B3] border border-[#EBE3D5] overflow-hidden">
              <img src="https://i.pravatar.cc/150?u=a042581f4e29026704d" alt="Agent avatar" className="w-full h-full object-cover" />
            </div>
          </div>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto px-6 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
        
        {/* Header & Stats */}
        <div className="lg:col-span-12 flex flex-col md:flex-row justify-between items-start md:items-end gap-6 mb-4">
          <div>
            <p className="text-[#E27D60] font-medium tracking-wide text-sm mb-1 uppercase">Tuesday, October 24</p>
            <h1 className="text-3xl md:text-4xl font-semibold tracking-tight text-[#2D231D]">Good morning, Elena.</h1>
            <p className="text-[#7A6B63] mt-2 text-lg">You have 3 showings and 2 pending offers today.</p>
          </div>
          <div className="flex gap-3">
            <button className="bg-white border border-[#EBE3D5] hover:bg-[#F9F6F0] text-[#3E3129] px-4 py-2 rounded-lg font-medium text-sm transition-all shadow-sm">
              Add Client
            </button>
            <button className="bg-[#E27D60] hover:bg-[#C86F5E] text-white px-4 py-2 rounded-lg font-medium text-sm transition-all shadow-sm flex items-center gap-2">
              <Plus className="w-4 h-4" /> New Showing
            </button>
          </div>
        </div>

        <div className="lg:col-span-12 grid grid-cols-1 md:grid-cols-4 gap-4 mb-2">
          {/* Stats Cards */}
          {[
            { label: "Projected GCI", value: "$84,500", trend: "+12%", icon: DollarSign, color: "text-[#E27D60]", bg: "bg-[#E27D60]/10" },
            { label: "Active Deals", value: "8", trend: "+2", icon: Home, color: "text-[#D4AF37]", bg: "bg-[#D4AF37]/10" },
            { label: "New Leads", value: "14", trend: "This week", icon: Users, color: "text-[#8A9A5B]", bg: "bg-[#8A9A5B]/10" },
            { label: "Closing Volume", value: "$3.2M", trend: "Q4 Target: $5M", icon: TrendingUp, color: "text-[#3E3129]", bg: "bg-[#EBE3D5]" },
          ].map((stat, i) => (
            <div key={i} className="bg-white p-5 rounded-xl border border-[#EBE3D5] shadow-sm flex items-start justify-between">
              <div>
                <p className="text-[#7A6B63] text-sm font-medium mb-1">{stat.label}</p>
                <h3 className="text-2xl font-semibold text-[#2D231D]">{stat.value}</h3>
                <p className="text-[#A39184] text-xs mt-2 font-medium">{stat.trend}</p>
              </div>
              <div className={`w-10 h-10 rounded-full flex items-center justify-center ${stat.bg}`}>
                <stat.icon className={`w-5 h-5 ${stat.color}`} />
              </div>
            </div>
          ))}
        </div>

        {/* Left Column: Schedule & Pipeline */}
        <div className="lg:col-span-8 space-y-8">
          
          {/* Today's Schedule */}
          <section className="bg-white rounded-xl border border-[#EBE3D5] shadow-sm overflow-hidden">
            <div className="p-5 border-b border-[#EBE3D5] flex justify-between items-center bg-[#FAFAF7]">
              <h2 className="text-lg font-semibold text-[#2D231D] flex items-center gap-2">
                <Calendar className="w-5 h-5 text-[#E27D60]" /> Today's Schedule
              </h2>
              <button className="text-sm text-[#E27D60] font-medium hover:text-[#C86F5E]">View All</button>
            </div>
            <div className="p-2">
              {[
                { time: "09:30 AM", type: "Showing", client: "The Harrison Family", address: "4821 Maplewood Dr", status: "confirmed", duration: "1h" },
                { time: "11:00 AM", type: "Inspection", client: "David Chen", address: "1904 Victoria Ave", status: "pending", duration: "2h" },
                { time: "01:30 PM", type: "Coffee Sync", client: "Sarah Jenkins", address: "Bluebird Cafe", status: "confirmed", duration: "45m" },
                { time: "04:00 PM", type: "Showing", client: "Marcus & Lisa", address: "880 Highland Terrace", status: "confirmed", duration: "1h" },
              ].map((event, i) => (
                <div key={i} className="flex group hover:bg-[#FAFAF7] p-3 rounded-lg transition-colors cursor-pointer border border-transparent hover:border-[#EBE3D5] mb-1">
                  <div className="w-24 flex-shrink-0 pt-1 text-right pr-4 border-r border-[#EBE3D5]">
                    <div className="text-sm font-semibold text-[#3E3129]">{event.time.split(" ")[0]}</div>
                    <div className="text-xs font-medium text-[#A39184]">{event.time.split(" ")[1]}</div>
                    <div className="text-[10px] text-[#A39184] mt-1">{event.duration}</div>
                  </div>
                  <div className="pl-4 flex-1">
                    <div className="flex justify-between items-start">
                      <div>
                        <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider mb-1
                          ${event.type === 'Showing' ? 'bg-[#E27D60]/10 text-[#E27D60]' : 
                            event.type === 'Inspection' ? 'bg-[#D4AF37]/10 text-[#B8942A]' : 
                            'bg-[#EBE3D5] text-[#7A6B63]'}`}>
                          {event.type}
                        </span>
                        <h4 className="font-semibold text-[#2D231D]">{event.client}</h4>
                        <div className="flex items-center text-sm text-[#7A6B63] mt-1 gap-1">
                          <MapPin className="w-3 h-3" /> {event.address}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {event.status === 'confirmed' ? (
                          <CheckCircle2 className="w-4 h-4 text-[#8A9A5B]" />
                        ) : (
                          <Circle className="w-4 h-4 text-[#D4C3B3]" />
                        )}
                        <MoreHorizontal className="w-4 h-4 text-[#A39184] opacity-0 group-hover:opacity-100 transition-opacity" />
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Active Deals */}
          <section className="bg-white rounded-xl border border-[#EBE3D5] shadow-sm overflow-hidden">
             <div className="p-5 border-b border-[#EBE3D5] flex justify-between items-center bg-[#FAFAF7]">
              <h2 className="text-lg font-semibold text-[#2D231D] flex items-center gap-2">
                <Home className="w-5 h-5 text-[#E27D60]" /> Active Pipeline
              </h2>
              <div className="flex gap-2">
                <button className="p-1.5 rounded bg-white border border-[#EBE3D5] text-[#7A6B63] hover:text-[#3E3129]"><ChevronRight className="w-4 h-4 rotate-180" /></button>
                <button className="p-1.5 rounded bg-white border border-[#EBE3D5] text-[#7A6B63] hover:text-[#3E3129]"><ChevronRight className="w-4 h-4" /></button>
              </div>
            </div>
            
            <div className="p-5 overflow-x-auto">
              <div className="flex min-w-[700px] gap-4">
                {/* Pipeline Stage: Offer */}
                <div className="flex-1 bg-[#FAFAF7] rounded-lg p-3 border border-[#EBE3D5]">
                  <div className="flex justify-between items-center mb-3 px-1">
                    <span className="text-xs font-bold text-[#7A6B63] uppercase tracking-wider">Offer Sent (2)</span>
                    <span className="text-xs font-semibold text-[#E27D60]">$1.2M</span>
                  </div>
                  
                  <div className="space-y-3">
                    <div className="bg-white p-3 rounded shadow-sm border border-[#EBE3D5]">
                      <div className="flex justify-between items-start mb-1">
                        <span className="font-semibold text-sm text-[#2D231D]">2245 Oak Blvd</span>
                        <span className="text-xs font-medium text-[#7A6B63]">$750k</span>
                      </div>
                      <p className="text-xs text-[#7A6B63]">Buyer: S. Jenkins</p>
                      <div className="mt-2 pt-2 border-t border-[#FAFAF7] flex justify-between items-center text-[10px] text-[#A39184]">
                        <span>Exp. 5:00 PM</span>
                        <span className="bg-[#FEF5F3] text-[#E27D60] px-1.5 py-0.5 rounded font-medium">Countered</span>
                      </div>
                    </div>
                    
                    <div className="bg-white p-3 rounded shadow-sm border border-[#EBE3D5]">
                      <div className="flex justify-between items-start mb-1">
                        <span className="font-semibold text-sm text-[#2D231D]">18B River Condos</span>
                        <span className="text-xs font-medium text-[#7A6B63]">$485k</span>
                      </div>
                      <p className="text-xs text-[#7A6B63]">Buyer: J. Smith</p>
                      <div className="mt-2 pt-2 border-t border-[#FAFAF7] flex justify-between items-center text-[10px] text-[#A39184]">
                        <span>Submitted</span>
                        <span className="bg-[#FAFAF7] text-[#7A6B63] px-1.5 py-0.5 rounded font-medium">Waiting</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Pipeline Stage: Under Contract */}
                <div className="flex-1 bg-[#FAFAF7] rounded-lg p-3 border border-[#EBE3D5]">
                  <div className="flex justify-between items-center mb-3 px-1">
                    <span className="text-xs font-bold text-[#7A6B63] uppercase tracking-wider">Under Contract (1)</span>
                    <span className="text-xs font-semibold text-[#E27D60]">$920k</span>
                  </div>
                  
                  <div className="space-y-3">
                    <div className="bg-white p-3 rounded shadow-sm border border-[#EBE3D5] border-l-2 border-l-[#D4AF37]">
                      <div className="flex justify-between items-start mb-1">
                        <span className="font-semibold text-sm text-[#2D231D]">7702 Pine Ct</span>
                        <span className="text-xs font-medium text-[#7A6B63]">$920k</span>
                      </div>
                      <p className="text-xs text-[#7A6B63]">Seller: The Wilsons</p>
                      <div className="mt-2 pt-2 border-t border-[#FAFAF7] flex justify-between items-center text-[10px] text-[#A39184]">
                        <span>Closing: Nov 15</span>
                        <span className="bg-[#FCF9E8] text-[#B8942A] px-1.5 py-0.5 rounded font-medium">Inspection</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Pipeline Stage: Closing */}
                <div className="flex-1 bg-[#FAFAF7] rounded-lg p-3 border border-[#EBE3D5]">
                  <div className="flex justify-between items-center mb-3 px-1">
                    <span className="text-xs font-bold text-[#7A6B63] uppercase tracking-wider">Closing Soon (1)</span>
                    <span className="text-xs font-semibold text-[#E27D60]">$1.45M</span>
                  </div>
                  
                  <div className="space-y-3">
                    <div className="bg-white p-3 rounded shadow-sm border border-[#EBE3D5] border-l-2 border-l-[#8A9A5B]">
                      <div className="flex justify-between items-start mb-1">
                        <span className="font-semibold text-sm text-[#2D231D]">440 Summit Way</span>
                        <span className="text-xs font-medium text-[#7A6B63]">$1.45M</span>
                      </div>
                      <p className="text-xs text-[#7A6B63]">Buyer: Dr. H. Lin</p>
                      <div className="mt-2 pt-2 border-t border-[#FAFAF7] flex justify-between items-center text-[10px] text-[#A39184]">
                        <span className="text-[#8A9A5B] font-semibold">Friday @ 10AM</span>
                        <span className="bg-[#F2F5EB] text-[#6A7A40] px-1.5 py-0.5 rounded font-medium">Clear to Close</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

        </div>

        {/* Right Column: Follow-ups, Open Houses, Notes */}
        <div className="lg:col-span-4 space-y-8">
          
          {/* Lead Follow-ups */}
          <section className="bg-white rounded-xl border border-[#EBE3D5] shadow-sm overflow-hidden">
            <div className="p-4 border-b border-[#EBE3D5] flex justify-between items-center bg-[#FAFAF7]">
              <h2 className="text-base font-semibold text-[#2D231D] flex items-center gap-2">
                <Phone className="w-4 h-4 text-[#E27D60]" /> Hot Leads
              </h2>
            </div>
            <div className="divide-y divide-[#FAFAF7]">
              {[
                { name: "Michael Chang", interest: "Looking in Westside, $1M", lastTouch: "2 days ago", init: "MC" },
                { name: "The Parkers", interest: "Upsizing, 4bd/3ba", lastTouch: "Yesterday", init: "P" },
                { name: "Amanda Ross", interest: "Condo investment", lastTouch: "4 days ago", init: "AR" },
              ].map((lead, i) => (
                <div key={i} className="p-4 hover:bg-[#FAFAF7] transition-colors flex items-start gap-3">
                  <div className="w-8 h-8 rounded-full bg-[#EBE3D5] flex items-center justify-center text-xs font-bold text-[#7A6B63]">
                    {lead.init}
                  </div>
                  <div className="flex-1">
                    <div className="flex justify-between items-start">
                      <h4 className="text-sm font-semibold text-[#2D231D]">{lead.name}</h4>
                      <div className="flex gap-1.5">
                        <button className="text-[#A39184] hover:text-[#E27D60]"><Phone className="w-3.5 h-3.5" /></button>
                        <button className="text-[#A39184] hover:text-[#E27D60]"><Mail className="w-3.5 h-3.5" /></button>
                      </div>
                    </div>
                    <p className="text-xs text-[#7A6B63] mt-0.5">{lead.interest}</p>
                    <p className="text-[10px] text-[#A39184] mt-1.5 font-medium flex items-center gap-1">
                      <Clock className="w-3 h-3" /> {lead.lastTouch}
                    </p>
                  </div>
                </div>
              ))}
            </div>
            <div className="p-3 bg-[#FAFAF7] border-t border-[#EBE3D5] text-center">
              <button className="text-xs font-semibold text-[#E27D60] hover:text-[#C86F5E] uppercase tracking-wider">
                View CRM Pipeline
              </button>
            </div>
          </section>

          {/* Open Houses */}
          <section className="bg-[#3E3129] rounded-xl shadow-md overflow-hidden text-white relative">
            <div className="absolute top-0 right-0 w-32 h-32 bg-[#E27D60] rounded-full blur-3xl opacity-20 -mr-10 -mt-10 pointer-events-none"></div>
            <div className="p-5 border-b border-white/10 relative z-10">
              <h2 className="text-base font-semibold text-[#FDFBF5] flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#D4AF37]" /> Weekend Open Houses
              </h2>
            </div>
            <div className="p-5 space-y-4 relative z-10">
              <div className="bg-white/5 rounded border border-white/10 p-3 backdrop-blur-sm">
                <div className="flex justify-between items-start">
                  <div>
                    <h4 className="font-semibold text-sm text-[#FDFBF5]">2245 Oak Blvd</h4>
                    <p className="text-xs text-[#D4C3B3] mt-0.5">Saturday, 1:00 PM - 3:00 PM</p>
                  </div>
                  <span className="bg-[#D4AF37]/20 text-[#D4AF37] text-[10px] px-1.5 py-0.5 rounded font-medium border border-[#D4AF37]/30">
                    $750k
                  </span>
                </div>
              </div>
              <div className="bg-white/5 rounded border border-white/10 p-3 backdrop-blur-sm">
                <div className="flex justify-between items-start">
                  <div>
                    <h4 className="font-semibold text-sm text-[#FDFBF5]">1209 Highland Ave</h4>
                    <p className="text-xs text-[#D4C3B3] mt-0.5">Sunday, 11:00 AM - 2:00 PM</p>
                  </div>
                  <span className="bg-[#D4AF37]/20 text-[#D4AF37] text-[10px] px-1.5 py-0.5 rounded font-medium border border-[#D4AF37]/30">
                    $1.1M
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* Quick Notes */}
          <section className="bg-[#FAFAF7] rounded-xl border border-[#EBE3D5] shadow-sm p-4">
            <h2 className="text-sm font-semibold text-[#7A6B63] uppercase tracking-wider mb-3">Quick Notes</h2>
            <textarea 
              className="w-full bg-white border border-[#EBE3D5] rounded-lg p-3 text-sm text-[#3E3129] placeholder:text-[#A39184] focus:outline-none focus:border-[#E27D60] focus:ring-1 focus:ring-[#E27D60] resize-none h-32"
              placeholder="Jot down quick thoughts, door codes, or client preferences..."
              defaultValue="1904 Victoria Ave door code: 4821#&#10;&#10;Follow up with staging company about Oak Blvd furniture rental by tomorrow."
            ></textarea>
          </section>

        </div>
      </main>
    </div>
  );
}
