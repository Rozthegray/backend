"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { motion, AnimatePresence } from "framer-motion";
import {
  Star,
  PhoneCall,
  ArrowUpRight,
  X,
  Mail,
  MessageCircle,
  Plus,
  Minus,
  ChevronDown,
} from "lucide-react";
import {
  VoiceAgentModal,
  type PrefetchedVoiceToken,
} from "@/components/VoiceAgentModal";
import { BlueprintLoader } from "@/components/BlueprintLoader";
import { SplitShaftHero } from "@/components/SplitShaftHero";
import { ShaftRailNav } from "@/components/ShaftRailNav";

const PHONE_NUMBER = (
  process.env.NEXT_PUBLIC_PHONE_NUMBER || "+2348000000000"
).trim();

const CONTACT_EMAIL = (
  process.env.NEXT_PUBLIC_CONTACT_EMAIL || "enquiries@ohiagwuintl.com"
).trim();

const WHATSAPP_NUMBER = (
  process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || "2340000000000"
).replace(/\D/g, "");

const CORE_SERVICES = [
  {
    code: "01",
    title: "Residential & Commercial Elevators",
    tag: "Homes, Offices & Hotels",
    desc: "Quiet, comfortable passenger lifts built for private duplexes, residential estates, office towers, hospitals, and hotels across Nigeria.",
    icon: "/icons/lift.png",
  },
  {
    code: "02",
    title: "Commercial Escalators",
    tag: "Malls & Shopping Plazas",
    desc: "Dependable escalators designed to handle steady daily crowds in busy shopping malls and commercial centers while saving power.",
    icon: "/icons/escalator.png",
  },
  {
    code: "03",
    title: "Moving Walkways",
    tag: "Supermarkets & Terminals",
    desc: "Wide, steady walkways that make moving shopping trolleys, wheelchairs, and luggage effortless across large spaces.",
    icon: "/icons/travelator.png",
  },
  {
    code: "04",
    title: "Complete Lift Installation",
    tag: "Handled In House",
    desc: "Our trained local crew handles site inspection, fitting, safety testing, and clean handover from start to finish with zero outsourcing.",
    icon: "/icons/installation.png",
  },
  {
    code: "05",
    title: "Monthly Lift Maintenance",
    tag: "Preventive Servicing",
    desc: "Scheduled monthly care that keeps your elevators smooth, clean, and dependable so your tenants and guests never face sudden stops.",
    icon: "/icons/amc.png",
  },
  {
    code: "06",
    title: "24/7 Emergency Repair",
    tag: "Always On Standby",
    desc: "Fast round the clock support whenever a lift faults. Our technicians respond quickly with genuine spare parts to get you moving again.",
    icon: "/icons/emergency.png",
  },
];

const SYSTEMS_SHOWCASE = [
  {
    id: "passenger-lifts",
    title: "Passenger & Home Lifts",
    tag: "Residential & Commercial",
    desc: "Smooth, quiet cabins tailored for family homes, luxury apartments, corporate offices, hospitals, and hotels.",
    installImg: "/gallery-03.jpg",
    finishedImg: "/gallery-01.jpg",
  },
  {
    id: "commercial-escalators",
    title: "Commercial Escalators",
    tag: "Heavy Daily Foot Traffic",
    desc: "Strong, reliable escalators built for busy malls and retail complexes, complete with smart rider safety sensors.",
    installImg: "/start-2.jpg",
    finishedImg: "/finish-2.jpg",
  },
  {
    id: "moving-walkways",
    title: "Moving Walkways & Travelators",
    tag: "Retail & Public Transit",
    desc: "Steady, easy to ride walkways designed for supermarkets, multi level plazas, and busy transit halls.",
    installImg: "/start-3.jpg",
    finishedImg: "/finish-3.jpg",
  },
];

const INSTALL_STEPS = [
  {
    step: "Step 01",
    title: "Careful Site Inspection",
    desc: "We inspect your building layout and measurements before bringing equipment to site so installation goes smoothly without costly surprises.",
    img: "/east-africa-elevator-guide-rail-installation.webp",
  },
  {
    step: "Step 02",
    title: "Quiet, Steady Installation",
    desc: "Our experienced technicians fit every track, cable, and door cleanly so your elevator glides smoothly without shaking or loud noise.",
    img: "/east-africa-elevator-shaft-survey.webp",
  },
  {
    step: "Step 03",
    title: "Power Protection & Safety Testing",
    desc: "Every lift is protected for Nigerian power and generator switchovers, then tested with full weight before we hand over the keys.",
    img: "/elevator-maintenance-south-africa.webp",
  },
];

const REVIEWS = [
  {
    id: 1,
    name: "Tunde Adeyemi",
    role: "Facility Manager",
    text: "Ohiagwu International handled our office elevator from site inspection to handover. The ride is quiet, the finish is neat, and their team never misses a monthly service visit.",
  },
  {
    id: 2,
    name: "Arch. Sarah Kalu",
    role: "Principal Architect",
    text: "Their measurements and cabin finishing matched our building design cleanly. The installation crew kept the site tidy and delivered right on schedule.",
  },
  {
    id: 3,
    name: "Chinedu Eze",
    role: "Hospital Operations Director",
    text: "In a busy hospital, a stopped lift is never an option. Their 24/7 support line answers promptly and their monthly checks keep all our elevators dependable.",
  },
  {
    id: 4,
    name: "Folake Adewale",
    role: "Real Estate Developer",
    text: "Straightforward pricing with no hidden stories. You can tell their leadership understands elevators deeply, and residents in our apartments love how smooth the lifts feel.",
  },
];

const FAQ_ITEMS = [
  {
    q: "Do you supply and install both residential home lifts and commercial elevators in Nigeria?",
    a: "Yes. We supply and install compact home lifts for private duplexes and residential estates, as well as heavy duty passenger elevators, hospital lifts, escalators, and moving walkways for offices, hotels, and shopping malls nationwide.",
  },
  {
    q: "What happens if electricity goes out while someone is inside the elevator?",
    a: "Our elevators include automatic emergency landing and voltage protection suited for Nigerian power and generator changeovers. If power drops, a built in backup battery brings the cabin safely to the nearest floor and opens the doors automatically.",
  },
  {
    q: "How fast is your 24/7 emergency repair support?",
    a: "Our dispatch desk operates 24 hours a day, 7 days a week. You can start a live voice call or send a WhatsApp alert directly from this website, and our nearest standby technician will respond with genuine spare parts.",
  },
  {
    q: "Can you maintain or repair an elevator installed by another company?",
    a: "Yes. Even if a different contractor installed your current lift, our engineers can inspect it, replace worn or faulty parts with original components, and place your building on a reliable monthly maintenance plan.",
  },
  {
    q: "How much does an elevator supply and installation cost?",
    a: "Pricing depends on your building height, passenger capacity, cabin finish, and site readiness. Because we source directly from trusted factories with no middlemen, we provide transparent written quotes covering both equipment supply and full installation after a quick consultation.",
  },
  {
    q: "How long does it take to install a new elevator or escalator?",
    a: "Once your building shaft is ready and equipment arrives on site, standard residential and mid rise passenger lift installations are typically completed within a few weeks, followed by full safety testing and handover.",
  },
];

interface InquiryFormState {
  name: string;
  company: string;
  email: string;
  phoneOrWhatsapp: string;
  location: string;
  elevatorType: string;
  quantity: string;
  floorsAndStops: string;
  load: string;
  targetDelivery: string;
  requirements: string;
}

const INITIAL_INQUIRY: InquiryFormState = {
  name: "",
  company: "",
  email: "",
  phoneOrWhatsapp: "",
  location: "",
  elevatorType: "",
  quantity: "1",
  floorsAndStops: "",
  load: "",
  targetDelivery: "",
  requirements: "",
};

export default function Home() {
  const router = useRouter();
  const [isVoiceOpen, setIsVoiceOpen] = useState(false);
  const [prefetchedToken, setPrefetchedToken] =
    useState<PrefetchedVoiceToken | null>(null);
  const [isEmergencyOpen, setIsEmergencyOpen] = useState(false);
  const [isDoorTransitioning, setIsDoorTransitioning] = useState(false);
  const [showExtraDetails, setShowExtraDetails] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [statusNotice, setStatusNotice] = useState("");

  const [cardMode, setCardMode] = useState<
    Record<string, "installation" | "commissioned">
  >({
    "passenger-lifts": "commissioned",
    "commercial-escalators": "installation",
    "moving-walkways": "commissioned",
  });

  const [emergencyLocation, setEmergencyLocation] = useState("");
  const [emergencyFault, setEmergencyFault] = useState(
    "Lift Stopped or Urgent Repair"
  );

  const [inquiry, setInquiry] = useState<InquiryFormState>(INITIAL_INQUIRY);
  const items = [...REVIEWS, ...REVIEWS];

  const prefetchVoiceToken = useCallback(async () => {
    setPrefetchedToken(null);
    try {
      const res = await fetch("/api/get-token", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (data.token) {
        setPrefetchedToken({
          token: data.token,
          roomName: data.roomName,
          issuedAt: data.issuedAt || Date.now(),
        });
      }
    } catch {
      // VoiceAgentModal falls back to on demand fetch
    }
  }, []);

  useEffect(() => {
    prefetchVoiceToken();
  }, [prefetchVoiceToken]);

  const handleOpenLiveCall = () => {
    setIsEmergencyOpen(false);
    setIsVoiceOpen(true);
  };

  const handleFloor56Transition = () => {
    setIsDoorTransitioning(true);
    setTimeout(() => {
      router.push("/about");
    }, 680);
  };

  const buildSummaryText = () =>
    [
      "ELEVATOR QUOTE & ENQUIRY, OHIAGWU INTERNATIONAL",
      `Name: ${inquiry.name || "Not provided"}`,
      `Company: ${inquiry.company || "Not provided"}`,
      `Email: ${inquiry.email || "Not provided"}`,
      `Phone / WhatsApp: ${inquiry.phoneOrWhatsapp || "Not provided"}`,
      `Site Location: ${inquiry.location || "Not provided"}`,
      `System Needed: ${inquiry.elevatorType || "Not specified"}`,
      `Quantity: ${inquiry.quantity || "1"} unit(s)`,
      inquiry.floorsAndStops ? `Floors: ${inquiry.floorsAndStops}` : "",
      inquiry.load ? `Passenger Capacity: ${inquiry.load}` : "",
      inquiry.targetDelivery ? `Target Date: ${inquiry.targetDelivery}` : "",
      `Project Notes: ${inquiry.requirements || "Not specified"}`,
    ]
      .filter(Boolean)
      .join("\n");

  const handleSendWhatsAppQuote = (e: React.FormEvent) => {
    e.preventDefault();
    const text = buildSummaryText();
    window.open(
      `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`,
      "_blank",
      "noopener,noreferrer"
    );
    setStatusNotice("Opening WhatsApp with your project enquiry ready to send.");
    setTimeout(() => setStatusNotice(""), 5000);
  };

  const handleSendEmailQuote = () => {
    const text = buildSummaryText();
    const subject = encodeURIComponent(
      `Elevator Quote Request, ${inquiry.company || inquiry.name || "New Project"}`
    );
    window.location.href = `mailto:${CONTACT_EMAIL}?subject=${subject}&body=${encodeURIComponent(
      text
    )}`;
    setStatusNotice(`Opening your email app addressed to ${CONTACT_EMAIL}.`);
    setTimeout(() => setStatusNotice(""), 5000);
  };

  const handleEmergencyWhatsApp = () => {
    const msg = [
      "URGENT LIFT EMERGENCY SUPPORT",
      `Site Address / Area: ${emergencyLocation || "Not specified"}`,
      `Issue: ${emergencyFault}`,
      "Please send the nearest Ohiagwu International technician.",
    ].join("\n");
    window.open(
      `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`,
      "_blank",
      "noopener,noreferrer"
    );
  };

  return (
    <main
      id="top"
      className="bg-white min-h-screen relative font-sans text-[#121923] overflow-x-hidden"
    >
      <BlueprintLoader />
      <ShaftRailNav />

      {/* 1. HERO */}
      <SplitShaftHero
        onOpenEmergency={() => setIsEmergencyOpen(true)}
        onOpenVoice={handleOpenLiveCall}
      />

      {/* 2. SERVICES (60% White, 30% Deep Slate, 10% Muted Terracotta) */}
      <section
        id="systems"
        className="w-full bg-white py-[64px] md:py-[128px] px-[16px] md:px-[32px] border-b border-slate-200/80"
      >
        <div className="max-w-7xl mx-auto">
          <div className="max-w-2xl mb-[32px] md:mb-[64px]">
            <p className="text-[16px] font-semibold text-[#C4653B] mb-[8px]">
              Our Services
            </p>
            <h2 className="font-heading text-[32px] font-bold tracking-[-0.02em] leading-[1.2] text-[#121923]">
              Reliable elevator and escalator solutions for Nigerian buildings.
            </h2>
            <p className="text-[16px] text-[#475569] mt-[16px] leading-[1.6]">
              Whether you are building a family duplex, managing a residential
              estate, or running a commercial plaza, our team supplies,
              installs, and supports every system with dependable 24/7 care.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-[16px] md:gap-[32px]">
            {CORE_SERVICES.map((item) => (
              <div
                key={item.code}
                className="bg-[#F6F7F9] hover:bg-white border border-slate-200/80 hover:border-[#C4653B]/50 rounded-[16px] p-[32px] transition-all flex flex-col justify-between shadow-sm hover:shadow-md"
              >
                <div>
                  <div className="flex items-center justify-between mb-[32px]">
                    <div className="relative w-[64px] h-[64px] rounded-[16px] bg-white border border-slate-200/70 flex items-center justify-center p-[8px]">
                      <div className="relative w-[32px] h-[32px]">
                        <Image
                          src={item.icon}
                          alt={item.title}
                          fill
                          sizes="32px"
                          className="object-contain mix-blend-multiply"
                        />
                      </div>
                    </div>
                    <span className="text-[16px] font-semibold text-[#475569]/60">
                      {item.code}
                    </span>
                  </div>

                  <h3 className="font-heading text-[16px] font-bold text-[#121923]">
                    {item.title}
                  </h3>
                  <p className="text-[16px] text-[#475569] mt-[8px] leading-[1.6]">
                    {item.desc}
                  </p>
                </div>

                <p className="text-[16px] font-semibold text-[#C4653B] mt-[32px] pt-[16px] border-t border-slate-200/80">
                  {item.tag}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3. SYSTEMS SHOWCASE (Soft Off White Canvas, 256px Visual Height) */}
      <section
        id="showcase"
        className="w-full bg-[#F6F7F9] py-[64px] md:py-[128px] px-[16px] md:px-[32px] border-b border-slate-200/80"
      >
        <div className="max-w-7xl mx-auto">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-[16px] mb-[32px] md:mb-[64px]">
            <div className="max-w-xl">
              <p className="text-[16px] font-semibold text-[#C4653B] mb-[8px]">
                Our Lifts &amp; Escalators
              </p>
              <h2 className="font-heading text-[32px] font-bold tracking-[-0.02em] leading-[1.2] text-[#121923]">
                See our installation work and finished cabins.
              </h2>
            </div>
            <p className="text-[16px] text-[#475569] max-w-md leading-[1.6]">
              Switch between views on each card to see how cleanly our crew
              builds from the ground up.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-[32px]">
            {SYSTEMS_SHOWCASE.map((sys) => {
              const mode = cardMode[sys.id] || "commissioned";
              return (
                <div
                  key={sys.id}
                  className="bg-white border border-slate-200/80 rounded-[16px] overflow-hidden flex flex-col justify-between shadow-sm"
                >
                  <div>
                    <div className="relative h-[256px] overflow-hidden bg-[#121923]">
                      <img
                        src={
                          mode === "installation"
                            ? sys.installImg
                            : sys.finishedImg
                        }
                        alt={sys.title}
                        className="w-full h-full object-cover transition-all duration-500"
                      />
                      <div className="absolute bottom-[16px] left-[16px] right-[16px] flex bg-[#121923]/85 backdrop-blur-sm p-[4px] rounded-[8px] gap-[4px]">
                        <button
                          type="button"
                          onClick={() =>
                            setCardMode((prev) => ({
                              ...prev,
                              [sys.id]: "installation",
                            }))
                          }
                          className={`flex-1 py-[8px] rounded-[8px] text-[16px] font-medium transition-colors cursor-pointer ${
                            mode === "installation"
                              ? "bg-[#C4653B] text-white"
                              : "text-slate-200 hover:text-white"
                          }`}
                        >
                          Installation
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setCardMode((prev) => ({
                              ...prev,
                              [sys.id]: "commissioned",
                            }))
                          }
                          className={`flex-1 py-[8px] rounded-[8px] text-[16px] font-medium transition-colors cursor-pointer ${
                            mode === "commissioned"
                              ? "bg-white text-[#121923]"
                              : "text-slate-200 hover:text-white"
                          }`}
                        >
                          Finished
                        </button>
                      </div>
                    </div>

                    <div className="p-[32px]">
                      <p className="text-[16px] font-semibold text-[#C4653B]">
                        {sys.tag}
                      </p>
                      <h3 className="font-heading text-[16px] font-bold text-[#121923] mt-[8px]">
                        {sys.title}
                      </h3>
                      <p className="text-[16px] text-[#475569] mt-[8px] leading-[1.6]">
                        {sys.desc}
                      </p>
                    </div>
                  </div>

                  <div className="px-[32px] pb-[32px]">
                    <a
                      href="#contact"
                      className="w-full inline-flex items-center justify-between border-t border-slate-200/80 pt-[16px] text-[16px] font-semibold text-[#121923] hover:text-[#C4653B] transition-colors"
                    >
                      Request a quote <ArrowUpRight size={16} />
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 4. HOW WE WORK (Plain, Customer Focused Steps) */}
      <section
        id="rigor"
        className="w-full bg-white py-[64px] md:py-[128px] px-[16px] md:px-[32px] border-b border-slate-200/80"
      >
        <div className="max-w-7xl mx-auto">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-[16px] mb-[32px] md:mb-[64px]">
            <div className="max-w-xl">
              <p className="text-[16px] font-semibold text-[#C4653B] mb-[8px]">
                How We Work
              </p>
              <h2 className="font-heading text-[32px] font-bold tracking-[-0.02em] leading-[1.2] text-[#121923]">
                Why our elevators stay quiet and reliable for years.
              </h2>
            </div>
            <p className="text-[16px] text-[#475569] max-w-md leading-[1.6]">
              Direct factory supply cuts out middlemen, and disciplined
              installation protects your investment long after handover.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-[32px]">
            {INSTALL_STEPS.map((stage) => (
              <div
                key={stage.step}
                className="border border-slate-200/80 rounded-[16px] bg-white overflow-hidden shadow-sm"
              >
                <div className="relative h-[256px] overflow-hidden bg-[#F6F7F9]">
                  <img
                    src={stage.img}
                    alt={stage.title}
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute top-[16px] left-[16px] bg-[#121923]/90 text-white px-[16px] py-[4px] rounded-[8px] text-[16px] font-medium">
                    {stage.step}
                  </span>
                </div>
                <div className="p-[32px]">
                  <h3 className="font-heading text-[16px] font-bold text-[#121923]">
                    {stage.title}
                  </h3>
                  <p className="text-[16px] text-[#475569] mt-[8px] leading-[1.6]">
                    {stage.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 5. LEADERSHIP STORY (30% Deep Slate Band) */}
      <section
        id="floor-56"
        className="w-full bg-[#121923] text-white py-[64px] md:py-[128px] px-[16px] md:px-[32px]"
      >
        <div className="max-w-4xl mx-auto text-center">
          <p className="text-[16px] font-semibold text-[#C4653B] mb-[16px]">
            Our Leadership
          </p>
          <blockquote className="font-heading text-[32px] font-bold tracking-[-0.02em] leading-[1.3] text-white">
            &ldquo;More than twenty years ago, our founder trained directly
            inside elevator factories to master every detail with his own hands.
            Today, every home and commercial lift we deliver still carries that
            personal guarantee.&rdquo;
          </blockquote>
          <p className="text-[16px] text-slate-300 mt-[32px]">
            Managing Director &amp; CEO, Ohiagwu International Limited
          </p>

          <div className="mt-[32px] flex justify-center">
            <button
              type="button"
              onClick={handleFloor56Transition}
              className="inline-flex items-center gap-[8px] bg-[#C4653B] hover:bg-[#A8522D] text-white px-[32px] py-[16px] rounded-[8px] text-[16px] font-semibold transition-colors cursor-pointer"
            >
              Read our founder&apos;s story <ArrowUpRight size={16} />
            </button>
          </div>
        </div>
      </section>

      {/* 6. CLIENT FEEDBACK */}
      <section className="w-full overflow-hidden bg-white py-[64px] md:py-[128px] border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-[16px] md:px-[32px] mb-[32px] md:mb-[64px]">
          <p className="text-[16px] font-semibold text-[#C4653B] mb-[8px]">
            Client Feedback
          </p>
          <h2 className="font-heading text-[32px] font-bold tracking-[-0.02em] leading-[1.2] text-[#121923]">
            Trusted by facility managers, architects, and developers.
          </h2>
        </div>

        <div className="flex">
          <motion.div
            animate={{ x: ["0%", "-50%"] }}
            transition={{ ease: "linear", duration: 36, repeat: Infinity }}
            className="flex gap-[32px] px-[16px] whitespace-nowrap"
          >
            {items.map((review, i) => (
              <div
                key={`${review.id}-${i}`}
                className="w-[320px] md:w-[384px] whitespace-normal bg-[#F6F7F9] border border-slate-200/80 rounded-[16px] p-[32px] flex-shrink-0 flex flex-col justify-between"
              >
                <div>
                  <div className="flex gap-[4px] mb-[16px] text-[#C4653B]">
                    {[...Array(5)].map((_, idx) => (
                      <Star fill="currentColor" key={idx} size={16} />
                    ))}
                  </div>
                  <p className="text-[#121923] text-[16px] leading-[1.6]">
                    &ldquo;{review.text}&rdquo;
                  </p>
                </div>
                <div className="border-t border-slate-200/80 pt-[16px] mt-[32px]">
                  <h4 className="font-heading text-[#121923] font-bold text-[16px]">
                    {review.name}
                  </h4>
                  <span className="text-[#475569] text-[16px]">
                    {review.role}
                  </span>
                </div>
              </div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* 7. FAQ SECTION (SEO Friendly, Customer Clear) */}
      <section
        id="faq"
        className="w-full bg-[#F6F7F9] py-[64px] md:py-[128px] px-[16px] md:px-[32px] border-b border-slate-200/80"
      >
        <div className="max-w-4xl mx-auto">
          <div className="mb-[32px] md:mb-[64px]">
            <p className="text-[16px] font-semibold text-[#C4653B] mb-[8px]">
              Frequently Asked Questions
            </p>
            <h2 className="font-heading text-[32px] font-bold tracking-[-0.02em] leading-[1.2] text-[#121923]">
              Clear answers before you start your project.
            </h2>
          </div>

          <div className="space-y-[16px]">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={item.q}
                  className="bg-white border border-slate-200/80 rounded-[16px] overflow-hidden transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full p-[16px] sm:p-[32px] flex items-center justify-between gap-[16px] text-left cursor-pointer"
                    aria-expanded={isOpen}
                  >
                    <span className="font-heading font-bold text-[16px] text-[#121923]">
                      {item.q}
                    </span>
                    <ChevronDown
                      size={16}
                      className={`text-[#C4653B] shrink-0 transition-transform duration-300 ${
                        isOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.25 }}
                        className="overflow-hidden"
                      >
                        <div className="px-[16px] sm:px-[32px] pb-[16px] sm:pb-[32px] pt-0 text-[16px] text-[#475569] leading-[1.6]">
                          {item.a}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 8. START A CONVERSATION (30% Deep Slate with Subtle Grid, 10% Terracotta Accents) */}
      <section
        id="contact"
        className="w-full bg-[#121923] text-white py-[64px] md:py-[128px] px-[16px] md:px-[32px]"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(255,255,255,0.04) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.04) 1px, transparent 1px)",
          backgroundSize: "64px 64px",
        }}
      >
        <div className="max-w-7xl mx-auto">
          <p className="text-[16px] font-semibold text-[#C4653B] mb-[8px]">
            Start a Conversation
          </p>
          <h2 className="font-heading text-[32px] font-bold tracking-[-0.02em] text-white mb-[32px] md:mb-[64px]">
            Talk to us about your residential or commercial lift project.
          </h2>

          <div className="border-t border-white/15 divide-y divide-white/15">
            <button
              type="button"
              onClick={handleOpenLiveCall}
              className="w-full py-[32px] flex flex-col sm:flex-row sm:items-center justify-between gap-[16px] text-left group cursor-pointer"
            >
              <span className="text-[16px] text-slate-400 sm:w-[256px] shrink-0">
                24/7 Live Support
              </span>
              <span className="font-heading text-[16px] sm:text-[32px] font-bold text-white group-hover:text-[#C4653B] transition-colors flex-1">
                Speak directly with our desk
              </span>
              <ArrowUpRight
                size={32}
                className="text-[#C4653B] group-hover:translate-x-[4px] group-hover:-translate-y-[4px] transition-transform shrink-0"
              />
            </button>

            <a
              href={`mailto:${CONTACT_EMAIL}`}
              className="w-full py-[32px] flex flex-col sm:flex-row sm:items-center justify-between gap-[16px] text-left group"
            >
              <span className="text-[16px] text-slate-400 sm:w-[256px] shrink-0">
                Email Enquiry
              </span>
              <span className="font-heading text-[16px] sm:text-[32px] font-bold text-white group-hover:text-[#C4653B] transition-colors flex-1 break-all">
                {CONTACT_EMAIL}
              </span>
              <ArrowUpRight
                size={32}
                className="text-[#C4653B] group-hover:translate-x-[4px] group-hover:-translate-y-[4px] transition-transform shrink-0"
              />
            </a>

            <a
              href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
                "Hello Ohiagwu International, I would like to discuss an elevator or escalator project."
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-[32px] flex flex-col sm:flex-row sm:items-center justify-between gap-[16px] text-left group"
            >
              <span className="text-[16px] text-slate-400 sm:w-[256px] shrink-0">
                Chat on WhatsApp
              </span>
              <span className="font-heading text-[16px] sm:text-[32px] font-bold text-white group-hover:text-[#C4653B] transition-colors flex-1">
                {PHONE_NUMBER}
              </span>
              <ArrowUpRight
                size={32}
                className="text-[#C4653B] group-hover:translate-x-[4px] group-hover:-translate-y-[4px] transition-transform shrink-0"
              />
            </a>
          </div>
        </div>
      </section>

      {/* 9. DIRECT QUOTE FORM (60% White, Soft Rounded Card) */}
      <section className="w-full bg-white py-[64px] md:py-[128px] px-[16px] md:px-[32px]">
        <div className="max-w-4xl mx-auto">
          <div className="mb-[32px]">
            <p className="text-[16px] font-semibold text-[#C4653B] mb-[8px]">
              Request a Quote
            </p>
            <h3 className="font-heading text-[32px] font-bold tracking-[-0.02em] leading-[1.2] text-[#121923]">
              Share your building details for a clear, direct estimate.
            </h3>
          </div>

          <form
            onSubmit={handleSendWhatsAppQuote}
            className="border border-slate-200/80 bg-[#F6F7F9] rounded-[16px] p-[16px] md:p-[32px] space-y-[16px]"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-[16px]">
              <div>
                <label className="text-[16px] font-medium text-[#121923] block mb-[8px]">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={inquiry.name}
                  onChange={(e) =>
                    setInquiry({ ...inquiry, name: e.target.value })
                  }
                  placeholder="Your name"
                  className="w-full bg-white border border-slate-300 rounded-[8px] px-[16px] py-[8px] text-[16px] text-[#121923] focus:outline-none focus:border-[#C4653B]"
                />
              </div>
              <div>
                <label className="text-[16px] font-medium text-[#121923] block mb-[8px]">
                  Company or Estate Name
                </label>
                <input
                  type="text"
                  value={inquiry.company}
                  onChange={(e) =>
                    setInquiry({ ...inquiry, company: e.target.value })
                  }
                  placeholder="Optional"
                  className="w-full bg-white border border-slate-300 rounded-[8px] px-[16px] py-[8px] text-[16px] text-[#121923] focus:outline-none focus:border-[#C4653B]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-[16px]">
              <div>
                <label className="text-[16px] font-medium text-[#121923] block mb-[8px]">
                  Phone or WhatsApp *
                </label>
                <input
                  type="tel"
                  required
                  value={inquiry.phoneOrWhatsapp}
                  onChange={(e) =>
                    setInquiry({ ...inquiry, phoneOrWhatsapp: e.target.value })
                  }
                  placeholder="+234 800 000 0000"
                  className="w-full bg-white border border-slate-300 rounded-[8px] px-[16px] py-[8px] text-[16px] text-[#121923] focus:outline-none focus:border-[#C4653B]"
                />
              </div>
              <div>
                <label className="text-[16px] font-medium text-[#121923] block mb-[8px]">
                  Email Address *
                </label>
                <input
                  type="email"
                  required
                  value={inquiry.email}
                  onChange={(e) =>
                    setInquiry({ ...inquiry, email: e.target.value })
                  }
                  placeholder="name@company.com"
                  className="w-full bg-white border border-slate-300 rounded-[8px] px-[16px] py-[8px] text-[16px] text-[#121923] focus:outline-none focus:border-[#C4653B]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-[16px]">
              <div>
                <label className="text-[16px] font-medium text-[#121923] block mb-[8px]">
                  What Do You Need? *
                </label>
                <select
                  required
                  value={inquiry.elevatorType}
                  onChange={(e) =>
                    setInquiry({ ...inquiry, elevatorType: e.target.value })
                  }
                  className="w-full bg-white border border-slate-300 rounded-[8px] px-[16px] py-[8px] text-[16px] text-[#121923] focus:outline-none focus:border-[#C4653B]"
                >
                  <option value="">Choose an option</option>
                  <option value="Residential Home Lift">
                    Residential Home Lift
                  </option>
                  <option value="Commercial Passenger Elevator">
                    Commercial Passenger Elevator
                  </option>
                  <option value="Hospital or Service Lift">
                    Hospital or Service Lift
                  </option>
                  <option value="Commercial Escalator">
                    Commercial Escalator
                  </option>
                  <option value="Moving Walkway">Moving Walkway</option>
                  <option value="Monthly Maintenance or Repair">
                    Monthly Maintenance or Repair
                  </option>
                </select>
              </div>
              <div>
                <label className="text-[16px] font-medium text-[#121923] block mb-[8px]">
                  Building Location *
                </label>
                <input
                  type="text"
                  required
                  value={inquiry.location}
                  onChange={(e) =>
                    setInquiry({ ...inquiry, location: e.target.value })
                  }
                  placeholder="City and state"
                  className="w-full bg-white border border-slate-300 rounded-[8px] px-[16px] py-[8px] text-[16px] text-[#121923] focus:outline-none focus:border-[#C4653B]"
                />
              </div>
            </div>

            {/* Optional Extra Building Details */}
            <div className="border-t border-slate-200/80 pt-[16px]">
              <button
                type="button"
                onClick={() => setShowExtraDetails((prev) => !prev)}
                className="inline-flex items-center gap-[8px] text-[16px] font-semibold text-[#C4653B] hover:text-[#121923] transition-colors cursor-pointer"
              >
                {showExtraDetails ? <Minus size={16} /> : <Plus size={16} />}
                {showExtraDetails
                  ? "Hide extra building details"
                  : "Add floor count, passenger size, or timeline (optional)"}
              </button>

              {showExtraDetails && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-[16px] mt-[16px]">
                  <div>
                    <label className="text-[16px] font-medium text-[#475569] block mb-[8px]">
                      Units
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={inquiry.quantity}
                      onChange={(e) =>
                        setInquiry({ ...inquiry, quantity: e.target.value })
                      }
                      className="w-full bg-white border border-slate-300 rounded-[8px] px-[16px] py-[8px] text-[16px] text-[#121923] focus:outline-none focus:border-[#C4653B]"
                    />
                  </div>
                  <div>
                    <label className="text-[16px] font-medium text-[#475569] block mb-[8px]">
                      Floors
                    </label>
                    <input
                      type="text"
                      value={inquiry.floorsAndStops}
                      onChange={(e) =>
                        setInquiry({
                          ...inquiry,
                          floorsAndStops: e.target.value,
                        })
                      }
                      placeholder="e.g. 4 floors"
                      className="w-full bg-white border border-slate-300 rounded-[8px] px-[16px] py-[8px] text-[16px] text-[#121923] focus:outline-none focus:border-[#C4653B]"
                    />
                  </div>
                  <div>
                    <label className="text-[16px] font-medium text-[#475569] block mb-[8px]">
                      Passengers
                    </label>
                    <input
                      type="text"
                      value={inquiry.load}
                      onChange={(e) =>
                        setInquiry({ ...inquiry, load: e.target.value })
                      }
                      placeholder="e.g. 8 persons"
                      className="w-full bg-white border border-slate-300 rounded-[8px] px-[16px] py-[8px] text-[16px] text-[#121923] focus:outline-none focus:border-[#C4653B]"
                    />
                  </div>
                  <div>
                    <label className="text-[16px] font-medium text-[#475569] block mb-[8px]">
                      Target Date
                    </label>
                    <input
                      type="date"
                      value={inquiry.targetDelivery}
                      onChange={(e) =>
                        setInquiry({
                          ...inquiry,
                          targetDelivery: e.target.value,
                        })
                      }
                      className="w-full bg-white border border-slate-300 rounded-[8px] px-[16px] py-[8px] text-[16px] text-[#121923] focus:outline-none focus:border-[#C4653B]"
                    />
                  </div>
                </div>
              )}
            </div>

            <div>
              <label className="text-[16px] font-medium text-[#121923] block mb-[8px]">
                Tell Us About Your Project *
              </label>
              <textarea
                required
                rows={4}
                value={inquiry.requirements}
                onChange={(e) =>
                  setInquiry({ ...inquiry, requirements: e.target.value })
                }
                placeholder="Share whether this is a new building, renovation, or an existing lift needing service."
                className="w-full bg-white border border-slate-300 rounded-[8px] px-[16px] py-[16px] text-[16px] text-[#121923] focus:outline-none focus:border-[#C4653B] resize-none"
              />
            </div>

            <div className="pt-[16px] flex flex-wrap items-center gap-[16px]">
              <button
                type="submit"
                className="inline-flex items-center gap-[8px] bg-[#C4653B] hover:bg-[#A8522D] text-white px-[32px] py-[16px] rounded-[8px] text-[16px] font-semibold transition-colors cursor-pointer"
              >
                <MessageCircle size={16} /> Send via WhatsApp
              </button>
              <button
                type="button"
                onClick={handleSendEmailQuote}
                className="inline-flex items-center gap-[8px] border border-[#121923] hover:bg-[#121923] hover:text-white text-[#121923] px-[32px] py-[16px] rounded-[8px] text-[16px] font-semibold transition-colors cursor-pointer"
              >
                <Mail size={16} /> Send via Email
              </button>
            </div>

            {statusNotice && (
              <p className="text-[16px] text-[#121923] font-medium">
                {statusNotice}
              </p>
            )}
          </form>
        </div>
      </section>

      {/* 10. FOOTER */}
      <footer className="w-full py-[32px] pb-[64px] md:pb-[32px] px-[16px] border-t border-slate-200/80 bg-[#F6F7F9] text-center text-[16px] text-[#475569]">
        © 2026 Ohiagwu International Limited. All rights reserved.
      </footer>

      {/* 11. SOFT ROUNDED STICKY BOTTOM DOCK */}
      <div className="fixed bottom-[16px] right-[16px] md:right-[32px] z-50 flex shadow-lg rounded-[16px] overflow-hidden border border-slate-200 bg-white">
        <button
          type="button"
          onClick={handleOpenLiveCall}
          className="bg-white hover:bg-[#F6F7F9] text-[#121923] px-[16px] py-[8px] text-[16px] font-semibold flex items-center gap-[8px] border-r border-slate-200 cursor-pointer"
        >
          <PhoneCall size={16} className="text-[#C4653B]" /> Call Now
        </button>
        <a
          href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
            "Hello Ohiagwu International, I would like a project quote."
          )}`}
          target="_blank"
          rel="noopener noreferrer"
          className="bg-[#C4653B] hover:bg-[#A8522D] text-white px-[16px] py-[8px] text-[16px] font-semibold flex items-center gap-[8px] transition-colors"
        >
          WhatsApp <ArrowUpRight size={16} />
        </a>
      </div>

      {/* 12. 24/7 EMERGENCY MODAL */}
      <AnimatePresence>
        {isEmergencyOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[90] bg-[#121923]/75 backdrop-blur-sm flex items-center justify-center p-[16px]"
          >
            <motion.div
              initial={{ y: 16, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 16, opacity: 0 }}
              className="w-full max-w-md bg-white rounded-[16px] border-t-[4px] border-red-600 p-[32px] relative shadow-2xl text-[#121923]"
            >
              <button
                type="button"
                onClick={() => setIsEmergencyOpen(false)}
                className="absolute top-[16px] right-[16px] text-[#475569] hover:text-[#121923] cursor-pointer"
                aria-label="Close emergency modal"
              >
                <X size={16} />
              </button>
              <div className="flex items-center gap-[8px] text-[16px] font-semibold text-red-600 mb-[8px]">
                <span className="w-[8px] h-[8px] rounded-full bg-red-600 animate-pulse" />
                24/7 Fault Support
              </div>
              <h3 className="font-heading text-[32px] font-bold leading-[1.2]">
                Report a lift fault
              </h3>
              <p className="text-[16px] text-[#475569] mt-[8px] leading-[1.5]">
                Speak directly with our support desk or send your address on
                WhatsApp for immediate attention.
              </p>

              <div className="space-y-[16px] mt-[32px]">
                <div>
                  <label className="text-[16px] font-medium text-[#121923] block mb-[8px]">
                    Building Address
                  </label>
                  <input
                    type="text"
                    value={emergencyLocation}
                    onChange={(e) => setEmergencyLocation(e.target.value)}
                    placeholder="Building name and area"
                    className="w-full bg-[#F6F7F9] border border-slate-300 rounded-[8px] px-[16px] py-[8px] text-[16px] text-[#121923] focus:outline-none focus:border-[#C4653B]"
                  />
                </div>

                <div>
                  <label className="text-[16px] font-medium text-[#121923] block mb-[8px]">
                    What Happened?
                  </label>
                  <select
                    value={emergencyFault}
                    onChange={(e) => setEmergencyFault(e.target.value)}
                    className="w-full bg-[#F6F7F9] border border-slate-300 rounded-[8px] px-[16px] py-[8px] text-[16px] text-[#121923] focus:outline-none focus:border-[#C4653B]"
                  >
                    <option>Lift Stopped or Urgent Repair</option>
                    <option>Error Code on Display</option>
                    <option>Monthly Servicing Request</option>
                    <option>Escalator or Walkway Fault</option>
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-[8px] pt-[8px]">
                  <button
                    type="button"
                    onClick={handleOpenLiveCall}
                    className="bg-[#121923] hover:bg-[#C4653B] text-white py-[16px] px-[16px] rounded-[8px] text-[16px] font-semibold transition-colors cursor-pointer"
                  >
                    Call Live
                  </button>
                  <button
                    type="button"
                    onClick={handleEmergencyWhatsApp}
                    className="bg-[#C4653B] hover:bg-[#A8522D] text-white py-[16px] px-[16px] rounded-[8px] text-[16px] font-semibold transition-colors cursor-pointer"
                  >
                    WhatsApp Alert
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 13. FLOOR 56 STEEL DOOR TRANSITION */}
      <AnimatePresence>
        {isDoorTransitioning && (
          <div className="fixed inset-0 z-[110] flex pointer-events-none">
            <motion.div
              initial={{ x: "-100%" }}
              animate={{ x: "0%" }}
              transition={{ duration: 0.55, ease: [0.76, 0, 0.24, 1] as const }}
              className="w-1/2 h-full bg-[#121923] border-r border-[#C4653B]"
            />
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: "0%" }}
              transition={{ duration: 0.55, ease: [0.76, 0, 0.24, 1] as const }}
              className="w-1/2 h-full bg-[#121923] border-l border-[#C4653B]"
            />
          </div>
        )}
      </AnimatePresence>

      {/* 14. LIVEKIT VOICE MODAL */}
      <VoiceAgentModal
        isOpen={isVoiceOpen}
        onClose={() => setIsVoiceOpen(false)}
        prefetchedToken={prefetchedToken}
        onTokenConsumed={prefetchVoiceToken}
      />
    </main>
  );
}
