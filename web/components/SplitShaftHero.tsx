"use client";

import React, { useState } from "react";
import Image from "next/image";
import { ChevronRight, PhoneCall, ArrowUpRight } from "lucide-react";

const LOGO_SRC = "/unnamed-removebg-preview.png";
const HERO_VISUAL_SRC = "/shaft-hero.jpeg";

interface SplitShaftHeroProps {
  onOpenEmergency: () => void;
  onOpenVoice: () => void;
}

const SPOTLIGHT_CONTENT = {
  fault: {
    title: "24/7 Fault & Emergency Rescue",
    desc: "Rapid technician dispatch, drive fault diagnostics, and genuine OEM parts — on standby around the clock.",
  },
  install: {
    title: "Factory-Direct Installations",
    desc: "Passenger lifts, escalators, and home elevators supplied direct and laser-aligned to ±0.5mm.",
  },
  engineer: {
    title: "Certified Lift Engineers",
    desc: "Speak live with our technical desk for instant quotes, shaft requirements, or monthly AMC servicing.",
  },
} as const;

type SpotlightKey = keyof typeof SPOTLIGHT_CONTENT;

export function SplitShaftHero({
  onOpenEmergency,
  onOpenVoice,
}: SplitShaftHeroProps) {
  const [activeKey, setActiveKey] = useState<SpotlightKey>("engineer");
  const spotlight = SPOTLIGHT_CONTENT[activeKey];

  return (
    <section
      className="relative w-full min-h-[100svh] bg-[#F6F7F9] text-[#121923] flex flex-col justify-between overflow-hidden"
      style={{
        backgroundImage:
          "repeating-linear-gradient(125deg, rgba(18,25,35,0.025) 0px, rgba(18,25,35,0.025) 1px, transparent 1px, transparent 16px)",
      }}
    >
      {/* 30% Secondary Fixed Navbar (64px height) — Keeps White-Text Logo Crisp */}
      <header className="fixed top-0 left-0 right-0 z-50 h-[64px] bg-[#121923]/95 backdrop-blur-md border-b border-white/10">
        <div className="max-w-7xl mx-auto px-[16px] md:px-[32px] h-full flex items-center justify-between gap-[16px]">
          <a href="#top" className="flex items-center shrink-0">
            <div className="relative h-[32px] w-[128px] shrink-0">
              <Image
                src={LOGO_SRC}
                alt="Ohiagwu International — Elevator X"
                fill
                sizes="128px"
                priority
                className="object-contain object-left"
              />
            </div>
          </a>

          <nav className="hidden lg:flex items-center gap-[32px] text-[16px] font-medium text-neutral-300">
            <a href="#systems" className="hover:text-white transition-colors">
              Services
            </a>
            <a href="#showcase" className="hover:text-white transition-colors">
              Our Lifts
            </a>
            <a href="#rigor" className="hover:text-white transition-colors">
              Installation
            </a>
            <a href="#floor-56" className="hover:text-white transition-colors">
              Founder
            </a>
          </nav>

          <div className="flex items-center gap-[8px]">
            <button
              type="button"
              onClick={onOpenVoice}
              className="hidden sm:inline-flex items-center gap-[8px] text-neutral-200 hover:text-white px-[16px] py-[8px] text-[16px] font-medium transition-colors cursor-pointer"
            >
              <PhoneCall size={16} className="text-[#C4653B]" />
              24/7 Call
            </button>
            <a
              href="#contact"
              className="inline-flex items-center gap-[4px] bg-[#C4653B] hover:bg-[#A8522D] text-white px-[16px] py-[8px] rounded-[8px] text-[16px] font-semibold transition-colors"
            >
              Quote <ArrowUpRight size={16} />
            </a>
          </div>
        </div>
      </header>

      {/* Main Centered Hero Content (Strict 4 / 8 / 16 / 32 / 64 / 128 Scale) */}
      <div className="relative z-10 w-full max-w-3xl mx-auto px-[16px] sm:px-[32px] pt-[128px] pb-[64px] flex-1 flex flex-col items-center justify-center text-center">
        {/* Primary 3-Word Headline (32px mobile -> 64px desktop) */}
        <h1 className="font-heading font-extrabold text-[32px] md:text-[64px] leading-[1.1] tracking-[-0.03em] text-[#121923]">
          Supply. Install. Maintain.
        </h1>

        {/* Brand Line (32px) — 10% Muted Terracotta Accent */}
        <p className="font-heading font-bold text-[32px] leading-[1.2] tracking-[-0.02em] text-[#121923] mt-[8px]">
          Think <span className="text-[#C4653B]">Elevator X</span>
        </p>

        {/* Direct Elevator Value Prop (16px) */}
        <p className="mt-[16px] max-w-xl text-[16px] leading-[1.6] font-medium text-[#475569]">
          Factory-direct passenger lifts, precision installations, and 24/7
          emergency maintenance — all from one engineering team.
        </p>

        {/* Centered Vertical Action List with 32px Circular Chevron Buttons */}
        <div className="mt-[32px] flex flex-col items-center gap-[16px] w-full max-w-sm">
          {/* Action 1: Emergency & Fault */}
          <button
            type="button"
            onMouseEnter={() => setActiveKey("fault")}
            onClick={onOpenEmergency}
            className="group w-full flex items-center justify-between px-[16px] py-[8px] rounded-[16px] hover:bg-white/80 transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-[8px] font-heading font-semibold text-[16px] text-[#121923] group-hover:text-[#C4653B] transition-colors">
              <span className="relative flex h-[8px] w-[8px] shrink-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-75" />
                <span className="relative inline-flex rounded-full h-[8px] w-[8px] bg-red-600" />
              </span>
              Report Fault / Emergency
            </span>
            <span className="w-[32px] h-[32px] rounded-full bg-white border border-[#121923]/10 shadow-sm flex items-center justify-center text-[#121923] group-hover:bg-[#C4653B] group-hover:text-white group-hover:border-[#C4653B] transition-all shrink-0">
              <ChevronRight size={16} />
            </span>
          </button>

          {/* Action 2: Book Installation / Quote */}
          <a
            href="#contact"
            onMouseEnter={() => setActiveKey("install")}
            className="group w-full flex items-center justify-between px-[16px] py-[8px] rounded-[16px] hover:bg-white/80 transition-colors"
          >
            <span className="font-heading font-semibold text-[16px] text-[#121923] group-hover:text-[#C4653B] transition-colors">
              Book Lift Installation
            </span>
            <span className="w-[32px] h-[32px] rounded-full bg-white border border-[#121923]/10 shadow-sm flex items-center justify-center text-[#121923] group-hover:bg-[#C4653B] group-hover:text-white group-hover:border-[#C4653B] transition-all shrink-0">
              <ChevronRight size={16} />
            </span>
          </a>

          {/* Action 3: Talk to AI / Dispatch Engineer */}
          <button
            type="button"
            onMouseEnter={() => setActiveKey("engineer")}
            onClick={onOpenVoice}
            className="group w-full flex items-center justify-between px-[16px] py-[8px] rounded-[16px] hover:bg-white/80 transition-colors cursor-pointer"
          >
            <span className="font-heading font-semibold text-[16px] text-[#121923] group-hover:text-[#C4653B] transition-colors">
              Speak with an Engineer
            </span>
            <span className="w-[32px] h-[32px] rounded-full bg-white border border-[#121923]/10 shadow-sm flex items-center justify-center text-[#121923] group-hover:bg-[#C4653B] group-hover:text-white group-hover:border-[#C4653B] transition-all shrink-0">
              <ChevronRight size={16} />
            </span>
          </button>
        </div>

        {/* Bottom Spotlight Arch Card (128px Focal Image + Muted Terracotta Outline) */}
        <div className="mt-[64px] w-full max-w-md pt-[64px]">
          <div className="relative bg-white rounded-[32px] border border-[#C4653B]/45 shadow-[0_8px_32px_rgba(18,25,35,0.06)] px-[32px] pt-[64px] pb-[32px]">
            {/* 128px Circular Visual Anchored at Top Center */}
            <div className="absolute -top-[64px] left-1/2 -translate-x-1/2 w-[128px] h-[128px] rounded-full overflow-hidden border-[4px] border-white ring-1 ring-[#C4653B]/45 shadow-md bg-[#121923]">
              <Image
                src={HERO_VISUAL_SRC}
                alt="Ohiagwu International lift engineer in elevator shaft"
                fill
                sizes="128px"
                priority
                className="object-cover object-top"
              />
            </div>

            <h2 className="font-heading font-bold text-[16px] sm:text-[32px] leading-[1.2] text-[#121923] mt-[16px]">
              {spotlight.title}
            </h2>
            <p className="mt-[8px] text-[16px] leading-[1.5] text-[#475569]">
              {spotlight.desc}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
