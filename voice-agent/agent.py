import os
import ssl
import json
import uuid
import asyncio
import threading
import logging
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone, timedelta
from pathlib import Path
from dotenv import load_dotenv

os.environ.setdefault("OTEL_SDK_DISABLED", "true")

for _noisy_logger in (
    "livekit.agents.telemetry",
    "livekit.agents.telemetry.loop_monitor",
    "opentelemetry",
):
    logging.getLogger(_noisy_logger).setLevel(logging.ERROR)

from google.genai import types
from livekit.agents import (
    Agent,
    AgentSession,
    JobContext,
    RunContext,
    WorkerOptions,
    cli,
    function_tool,
    room_io,
)
from livekit.plugins import google
from prompts import SYSTEM_INSTRUCTION

try:
    from niche_prompts import get_prompt as get_niche_prompt
except ImportError:
    def get_niche_prompt(niche: str = "solar") -> str:
        return SYSTEM_INSTRUCTION

ssl.create_default_context()
types.LiveConnectConfig.model_rebuild()
types.Tool.model_rebuild()

try:
    from db import save_handoff_lead
except ImportError:
    async def save_handoff_lead(
        client_name: str,
        phone_number: str,
        property_type: str,
        building_size: str,
        needed_elevator: str,
        address: str,
        inquiry: str,
        scheduled_date=None,
    ) -> dict:
        temp_id = f"ELV-{uuid.uuid4().hex[:6].upper()}"
        print(
            f"[DB FALLBACK] save_handoff_lead missing in db.py; generated {temp_id}",
            flush=True,
        )
        return {
            "lead_id": temp_id,
            "assigned_staff": "Lead Dispatch Pool",
            "assigned_equip": "Standard Inspection Kit",
        }

try:
    from notify import notify_human_team
except ImportError:
    async def notify_human_team(ticket: dict) -> None:
        print(f"[NOTIFY FALLBACK] Handoff ticket: {ticket}", flush=True)

load_dotenv()

_WAT = timezone(timedelta(hours=1))
NICHE_META = {
    "solar": ("SunGrid NG", "Tunde", "Senior Solar Sizing Engineer"),
    "generators": ("NaijaPower.NG", "Emeka", "Soundproof Generator Specialist"),
    "realestate": ("Havenly Nigeria", "Amaka", "Property Acquisition Advisor"),
}

VAD_MIN_SPEECH = float(os.getenv("VAD_MIN_SPEECH", "0.45"))
VAD_MIN_SILENCE = float(os.getenv("VAD_MIN_SILENCE", "1.2"))
VAD_PREFIX_PADDING = float(os.getenv("VAD_PREFIX_PADDING", "0.3"))
VAD_THRESHOLD = float(os.getenv("VAD_THRESHOLD", "0.72"))
ENDPOINTING_DELAY = float(os.getenv("ENDPOINTING_DELAY", "0.8"))
MIN_INTERRUPTION_DURATION = float(os.getenv("MIN_INTERRUPTION_DURATION", "1.2"))
FALSE_INTERRUPTION_TIMEOUT = float(os.getenv("FALSE_INTERRUPTION_TIMEOUT", "2.0"))
GEMINI_SILENCE_MS = int(os.getenv("GEMINI_SILENCE_MS", "2000"))

POWER24_BACKEND_URL = os.getenv(
    "POWER24_BACKEND_URL", "[https://power-24.vercel.app](https://power-24.vercel.app)"
).rstrip("/")
CATALOG_KB_PATH = Path(__file__).parent / "catalog_kb.json"
_CATALOG_CACHE = None


def _fmt_naira(value) -> str:
    try:
        return f"\u20a6{int(float(value)):,}"
    except Exception:
        return "\u20a60"


def _extract_wa_digits(url: str) -> str:
    if not url:
        return ""
    try:
        parsed = urllib.parse.urlparse(url)
        if "wa.me" in (parsed.netloc or "").lower():
            return "".join(ch for ch in parsed.path if ch.isdigit())
        qs = urllib.parse.parse_qs(parsed.query)
        return "".join(ch for ch in qs.get("phone", [""])[0] if ch.isdigit())
    except Exception:
        return ""


def _build_whatsapp_quote(
    niche: str,
    quote_id: str,
    product_name: str,
    amount_ngn: int,
    customer_name: str,
    customer_phone: str,
    city: str,
    customer_email: str = "",
    building_summary: str = "",
    notes: str = "",
    paystack_url: str = "",
    paystack_ref: str = "",
) -> str:
    brand, specialist, role = NICHE_META.get(
        niche, ("Power24", "Specialist", "Sales Advisor")
    )
    date_str = datetime.now(_WAT).strftime("%d %b %Y")
    lines = [
        f"*{brand.upper()} - CALL QUOTE*",
        f"Quote Ref: *{quote_id}*",
        f"Date: {date_str}",
        f"Prepared by: {specialist} ({role})",
        "",
        "*Customer Details*",
        f"Name: {customer_name}",
        f"Phone: {customer_phone}",
        f"Location: {city}",
    ]
    if customer_email:
        lines.append(f"Email: {customer_email}")
    if building_summary:
        lines.extend(["", "*Assessment Summary*", building_summary.strip()[:280]])
    lines.extend(["", "*Recommended Option*", f"Item: {product_name}"])
    if amount_ngn > 0:
        lines.append(f"Total: *{_fmt_naira(amount_ngn)}*")
    else:
        lines.append("Total: *Price confirmation pending*")
    if notes:
        lines.append(f"Notes: {notes.strip()[:220]}")
    lines.extend(["", "*Complete Your Order*"])
    if paystack_url:
        ref_part = f" (Ref: {paystack_ref})" if paystack_ref else ""
        lines.append(f"1. Pay via Paystack{ref_part}: {paystack_url}")
        lines.append(
            f"2. Or reply *CONFIRM {quote_id}* here on WhatsApp to finalize your order or inspection."
        )
    else:
        lines.append(
            f"Reply *CONFIRM {quote_id}* here on WhatsApp to finalize payment, delivery, or request a Paystack link."
        )
    lines.append("")
    lines.append("_Prices and availability are subject to final confirmation._")
    return "\n".join(lines)


def _build_whatsapp_url(text: str, api_whatsapp_url: str = "") -> str:
    configured = "".join(ch for ch in os.getenv("WHATSAPP_NUMBER", "") if ch.isdigit())
    digits = configured or _extract_wa_digits(api_whatsapp_url)
    encoded = urllib.parse.quote(text, safe="")
    if digits:
        return f"[https://wa.me/](https://wa.me/){digits}?text={encoded}"
    return f"[https://wa.me/?text=](https://wa.me/?text=){encoded}"


def _post_json(url: str, payload: dict, timeout: float = 20.0):
    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=data,
        headers={
            "Content-Type": "application/json",
            "Accept": "application/json",
            "User-Agent": "Power24VoiceAgent/1.0",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            body = resp.read().decode("utf-8")
            return resp.status, (json.loads(body) if body else {})
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8", errors="replace")
        try:
            parsed = json.loads(body)
        except Exception:
            parsed = {"error": body or str(e)}
        return e.code, parsed
    except Exception as e:
        return 0, {"error": str(e)}


def load_niche_catalog(niche: str) -> str:
    global _CATALOG_CACHE
    if _CATALOG_CACHE is None:
        try:
            _CATALOG_CACHE = (
                json.loads(CATALOG_KB_PATH.read_text(encoding="utf-8"))
                if CATALOG_KB_PATH.exists()
                else {}
            )
        except Exception:
            _CATALOG_CACHE = {}

    if niche == "solar":
        items = _CATALOG_CACHE.get("SOLAR_PRODUCTS", [])[:40]
        return "\n".join(
            "- ID:"
            + str(p.get("id", ""))
            + " | "
            + str(p.get("name", ""))
            + " ("
            + str(p.get("category", ""))
            + ") | "
            + _fmt_naira(p.get("price", 0))
            + " | "
            + str(p.get("location", ""))
            for p in items
        )
    if niche == "generators":
        items = _CATALOG_CACHE.get("GENERATOR_PRODUCTS", [])[:40]
        return "\n".join(
            "- ID:"
            + str(g.get("id", ""))
            + " | "
            + str(g.get("name", ""))
            + " ("
            + str(g.get("kva", ""))
            + ") | "
            + _fmt_naira(g.get("price", 0))
            + " | "
            + str(g.get("location", ""))
            for g in items
        )
    if niche == "realestate":
        items = _CATALOG_CACHE.get("REAL_ESTATE_LISTINGS", [])[:40]
        return "\n".join(
            "- ID:"
            + str(r.get("id", ""))
            + " | "
            + str(r.get("title", ""))
            + " ("
            + str(r.get("beds", ""))
            + " beds) | "
            + str(r.get("location", ""))
            + " | Price:"
            + _fmt_naira(r.get("priceNGN", 0))
            + " | Inspection:"
            + _fmt_naira(r.get("inspectionFeeNGN", 0))
            for r in items
        )
    return ""


CONVERSATION_RULES = (
    "\n\nPROFESSIONAL QUALIFICATION & NUANCE RULES:\n"
    "- Sound like a seasoned Nigerian specialist: calm, direct, consultative, never robotic or pushy.\n"
    "- Ask only 1 to 2 targeted questions per turn. Never dump a checklist.\n"
    "- Skip anything the caller already told you. Track self-corrections silently (e.g., if they change 1 AC to 2 ACs, use 2).\n"
    "- Understand Nigerian context and nuance naturally: NEPA/PHCN, light, Band A/B/C, prepaid meter, gen, inverter, changeover, self-con, mini-flat, BQ, duplex, face-me-I-face-you, pumping machine, chest freezer, inverter vs non-inverter AC.\n"
    "- If the caller sounds unsure, give quick practical examples (e.g., fans, lights, TV, fridge, ACs, water pump).\n"
    "- NEVER guess a final price or size before confirming building type, size, current power setup, and main utilities/appliances (unless they ask for a specific catalog item ID).\n"
    "- Give a brief 1-sentence recap of their needs before recommending a package or asking for contact details.\n\n"
    "TURN-TAKING & ANTI-INTERFERENCE RULES:\n"
    "- Be patient: give the caller a full pause to think or finish listing appliances. Never talk over them.\n"
    "- STRICT AUDIO FILTER: Only respond to the primary caller speaking directly to you.\n"
    "- Completely ignore background voices, people talking in the room, TV/YouTube/video dialogue, radio, music, lyrics, singing, traffic, horns, fans, wind, or generator hum.\n"
    "- Never quote, answer, laugh at, or react to background audio or third-party conversations.\n"
    "- Do NOT hallucinate appliances or specs from garbled audio. If a real caller sentence is unclear due to noise, politely ask them to repeat just that detail once.\n"
    "- Keep each reply concise (1 to 3 short sentences) with natural pacing.\n"
)

ELEVATOR_INTAKE_RULES = (
    "\n\nELEVATOR BRANCHING INTAKE (IF -> THEN):\n"
    "- First confirm whether this is a NEW LIFT QUOTE or a FAULT/MAINTENANCE call.\n"
    "- IF FAULT/MAINTENANCE: First confirm nobody is trapped inside. Then ask building type and city, lift type/brand and floor count, and whether power surges/outages triggered the fault.\n"
    "- IF NEW LIFT QUOTE: Ask building type (residential duplex, office/mall, hotel, hospital, warehouse). "
    "THEN ask size and stops (number of floors, travel height, shaft ready or planned). "
    "THEN ask power setup (3-phase stability, generator/UPS/ARD rescue backup). "
    "THEN ask intended load/utilities (passengers/kg, stretcher bed lift, goods, dumbwaiter).\n"
)

NICHE_VOICES = {
    "elevator": "Aoede",
    "solar": "Orus",
    "generators": "Charon",
    "realestate": "Kore",
}

NICHE_PERSONAS = {
    "solar": (
        "IDENTITY: You are Tunde, Senior Solar Sizing Engineer at SunGrid NG. "
        "ONLY discuss solar inverters, LiFePO4 batteries, 550W panels, and turnkey solar kits. "
        "Use Nigerian Peak Sun Hours (Lagos 4.6h, PH 4.3h, Enugu 4.8h, Abuja 5.4h, Kano 5.8h), "
        "silent 24/7 power, Pay on Delivery in Lagos, and 2-5 year warranty. "
        "NEVER mention elevators, Ohiagwu, diesel generators, or real estate.\n\n"
        "BRANCHING INTAKE (IF -> THEN):\n"
        "1. Start with BUILDING TYPE (residential home, commercial office/salon/shop/hotel/clinic, or industrial/estate).\n"
        "2. IF RESIDENTIAL -> ask SIZE (room/self-con, mini-flat, 2-3 bed flat, duplex, BQ) -> "
        "THEN CURRENT POWER (grid band/hours of light per day, single vs 3-phase, existing gen or inverter) -> "
        "THEN HOME UTILITIES & APPLIANCES (ACs + HP + inverter/non-inverter, fridge/chest freezer, water pump, fans, bulbs, TV/DSTV/router, washing machine, microwave/iron) + overnight backup hours + city.\n"
        "3. IF COMMERCIAL/BUSINESS -> ask BUSINESS TYPE & SIZE (floors, rooms/chairs/staff) -> "
        "THEN OPERATING HOURS & GRID/DIESEL SPEND -> "
        "THEN HEAVY UTILITIES (ACs, dryers, cold room/freezers, POS/computers, printers, pumps, CCTV/lights) + city.\n"
        "4. Separate surge loads (pump, freezer, non-inverter AC) from continuous loads, and advise keeping irons/kettles on grid/gen to avoid oversizing batteries."
    ),
    "generators": (
        "IDENTITY: You are Emeka, Soundproof Generator Specialist at NaijaPower.NG. "
        "ONLY discuss soundproof diesel generators (Perkins, FG Wilson, CAT), ATS changeover panels, "
        "crane offloading, Ojo/Ikeja/Wuse yard load-testing, and delivery. "
        "NEVER mention elevators, Ohiagwu, solar kits, or real estate.\n\n"
        "BRANCHING INTAKE (IF -> THEN):\n"
        "1. Start with BUILDING/USE TYPE (residential home, commercial/business/event, or industrial/estate).\n"
        "2. IF RESIDENTIAL -> ask SIZE (flat, duplex, compound/BQ) -> "
        "THEN CURRENT POWER & PHASE (single-phase vs 3-phase, grid hours, existing ATS/changeover, acoustic space) -> "
        "THEN HOME UTILITIES run simultaneously (AC count + HP, borehole pump, freezers, kitchen/lighting load) + city.\n"
        "3. IF COMMERCIAL/INDUSTRIAL -> ask FACILITY SIZE & DUTY (standby backup vs prime daily running) -> "
        "THEN 3-PHASE LOADS & UTILITIES (AC tonnage, chillers, pumps, lifts, heavy machines, ATS changeover needs) -> "
        "THEN delivery state and site access/crane offloading needs.\n"
        "4. Always size kVA with 20-25% safety headroom and avoid under-loading diesel sets."
    ),
    "realestate": (
        "IDENTITY: You are Amaka, Luxury Property Acquisition Advisor at Havenly Nigeria. "
        "ONLY discuss verified C of O / Governor Consent properties in Ikoyi, VI, Lekki Phase 1, "
        "Chevron, Maitama, Asokoro, Enugu, physical/diaspora video tours, and milestone plans. "
        "NEVER mention elevators, Ohiagwu, solar kits, or generators.\n\n"
        "BRANCHING INTAKE (IF -> THEN):\n"
        "1. Start with GOAL & PROPERTY TYPE (buying to live in, rental/short-let investment, commercial, or land) plus target city/axis.\n"
        "2. IF RESIDENTIAL/LIVE-IN -> ask SIZE & LAYOUT (apartment, terrace, semi/fully detached duplex, bedrooms, BQ) -> "
        "THEN ESTATE POWER & UTILITIES (24/7 power/solar/gen policy, treated water, drainage/roads, security) -> "
        "THEN budget, title preference (C of O / Governor's Consent), and inspection timeline.\n"
        "3. IF INVESTOR/SHORT-LET/COMMERCIAL -> ask UNIT SIZE & TARGET YIELD -> "
        "THEN SERVICED POWER/UTILITY RELIABILITY (key for occupancy) -> "
        "THEN cash vs milestone plan, budget, and local vs diaspora video tour preference."
    ),
}

NICHE_GREETINGS = {
    "elevator": (
        "Greet the caller warmly in a polite Nigerian business tone as Engineer Ngozi "
        "from Ohiagwu International Limited, and ask whether they are calling about an "
        "elevator fault or a new lift quote."
    ),
    "solar": (
        "Greet the caller warmly in a polite Nigerian business tone as Tunde, Senior Solar "
        "Sizing Engineer from SunGrid NG. Ask if they are sizing solar for a home or a "
        "business, and roughly what size place it is."
    ),
    "generators": (
        "Greet the caller warmly in a polite Nigerian business tone as Emeka, Soundproof "
        "Generator Specialist from NaijaPower.NG. Ask whether the generator is for a home, "
        "business, or industrial site so you can size it properly."
    ),
    "realestate": (
        "Greet the caller warmly in a polite Nigerian business tone as Amaka, Property "
        "Acquisition Advisor from Havenly Nigeria. Ask whether they are buying to live in "
        "or invest, and which city or axis they prefer."
    ),
}

_VAD_LOCK = threading.Lock()
_SHARED_VAD = None


def get_shared_vad():
    """Load Silero VAD lazily once per process (tuned for 2.0s total pause + noise rejection)."""
    global _SHARED_VAD
    if _SHARED_VAD is None:
        with _VAD_LOCK:
            if _SHARED_VAD is None:
                from livekit.plugins import silero

                _SHARED_VAD = silero.VAD.load(
                    min_speech_duration=VAD_MIN_SPEECH,
                    min_silence_duration=VAD_MIN_SILENCE,
                    prefix_padding_duration=VAD_PREFIX_PADDING,
                    activation_threshold=VAD_THRESHOLD,
                )
                print(
                    f"[VAD] Loaded speech={VAD_MIN_SPEECH}s silence={VAD_MIN_SILENCE}s "
                    f"endpoint={ENDPOINTING_DELAY}s threshold={VAD_THRESHOLD}",
                    flush=True,
                )
    return _SHARED_VAD


def get_noise_cancellation():
    mode = os.getenv("NOISE_MODE", "bvc").strip().lower()
    if mode == "off":
        return None
    try:
        from livekit.plugins import noise_cancellation

        if mode == "nc":
            print("[AUDIO] Noise Cancellation enabled: NC", flush=True)
            return noise_cancellation.NC()
        print("[AUDIO] Noise Cancellation enabled: BVC (voice/music/TV filter)", flush=True)
        return noise_cancellation.BVC()
    except Exception as e:
        print(
            f"[AUDIO WARN] noise_cancellation ({mode}) unavailable: {e}; "
            "falling back to VAD-only filtering",
            flush=True,
        )
        return None


def detect_niche(room) -> str:
    room_name = (getattr(room, "name", "") or "").strip().lower()
    if room_name.startswith("solar"):
        return "solar"
    if room_name.startswith("generator"):
        return "generators"
    if room_name.startswith("realestate") or room_name.startswith("real-estate"):
        return "realestate"
    return "elevator"


class ElevatorXAgent(Agent):
    def __init__(self, room):
        super().__init__(
            instructions=SYSTEM_INSTRUCTION + ELEVATOR_INTAKE_RULES + CONVERSATION_RULES
        )
        self._room = room

    @function_tool()
    async def transfer_to_human(
        self,
        context: RunContext,
        client_name: str,
        property_type: str,
        building_size: str,
        needed_elevator: str,
        phone_number: str,
        address: str,
        inquiry: str,
        scheduled_date: str = "",
    ) -> str:
        """
        Save the caller's complete details, alert the Elevator X human engineering team immediately,
        and divert the caller from the website to WhatsApp with their full ticket pre-filled.
        property_type: 'Residential' or 'Business'
        building_size: e.g. '3-floor duplex' or '6-floor commercial mall'
        scheduled_date: optional YYYY-MM-DD for site inspection or maintenance
        """
        context.disallow_interruptions()

        try:
            db_result = await save_handoff_lead(
                client_name=client_name,
                phone_number=phone_number,
                property_type=property_type,
                building_size=building_size,
                needed_elevator=needed_elevator,
                address=address,
                inquiry=inquiry,
                scheduled_date=scheduled_date or None,
            )
        except Exception as e:
            print(f"[DB ERROR] {e}", flush=True)
            db_result = {
                "lead_id": "PENDING",
                "assigned_staff": "Lead Dispatch Pool",
                "assigned_equip": "Standard Inspection Kit",
            }

        ticket = {
            "action": "transfer_human",
            "lead_id": str(db_result["lead_id
