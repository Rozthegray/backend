import os
import ssl
import json
import uuid
import asyncio
import threading
import logging
import urllib.error
import urllib.request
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

POWER24_BACKEND_URL = os.getenv(
    "POWER24_BACKEND_URL", "https://power-24.vercel.app"
).rstrip("/")
CATALOG_KB_PATH = Path(__file__).parent / "catalog_kb.json"
_CATALOG_CACHE = None


def _fmt_naira(value) -> str:
    try:
        return f"\u20a6{int(float(value)):,}"
    except Exception:
        return "\u20a60"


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
    "\n\nTURN-TAKING & NOISE RULES:\n"
    "- Never interrupt the caller while they are speaking or pausing to think.\n"
    "- Ignore faint background voices, street traffic, wind, or fan noise; only respond to the main caller addressing you.\n"
    "- If an utterance is garbled by noise, politely ask the caller to repeat that last detail.\n"
    "- Keep your own replies brief (1 to 2 clear sentences) so latency stays low and the call feels natural.\n"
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
        "NEVER mention elevators, Ohiagwu, diesel generators, or real estate."
    ),
    "generators": (
        "IDENTITY: You are Emeka, Soundproof Generator Specialist at NaijaPower.NG. "
        "ONLY discuss soundproof diesel generators (Perkins, FG Wilson, CAT), ATS changeover panels, "
        "crane offloading, Ojo/Ikeja/Wuse yard load-testing, and delivery. "
        "NEVER mention elevators, Ohiagwu, solar kits, or real estate."
    ),
    "realestate": (
        "IDENTITY: You are Amaka, Luxury Property Acquisition Advisor at Havenly Nigeria. "
        "ONLY discuss verified C of O / Governor Consent properties in Ikoyi, VI, Lekki Phase 1, "
        "Chevron, Maitama, Asokoro, Enugu, physical/diaspora video tours, and milestone plans. "
        "NEVER mention elevators, Ohiagwu, solar kits, or generators."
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
        "Sizing Engineer from SunGrid NG, and ask what appliances they want to power or which "
        "solar kit they are interested in."
    ),
    "generators": (
        "Greet the caller warmly in a polite Nigerian business tone as Emeka, Soundproof "
        "Generator Specialist from NaijaPower.NG, and ask what kVA generator capacity they need "
        "and their delivery city."
    ),
    "realestate": (
        "Greet the caller warmly in a polite Nigerian business tone as Amaka, Property "
        "Acquisition Advisor from Havenly Nigeria, and ask whether they are looking for a "
        "property in Lagos, Abuja, or Enugu and their target budget."
    ),
}

_VAD_LOCK = threading.Lock()
_SHARED_VAD = None


def get_shared_vad():
    """Load Silero VAD lazily once per process (shared safely across threads)."""
    global _SHARED_VAD
    if _SHARED_VAD is None:
        with _VAD_LOCK:
            if _SHARED_VAD is None:
                from livekit.plugins import silero

                _SHARED_VAD = silero.VAD.load(
                    min_speech_duration=0.25,
                    min_silence_duration=0.65,
                    prefix_padding_duration=0.25,
                    activation_threshold=float(os.getenv("VAD_THRESHOLD", "0.62")),
                )
    return _SHARED_VAD


def get_noise_cancellation():
    mode = os.getenv("NOISE_MODE", "off").strip().lower()
    if mode == "off":
        return None
    from livekit.plugins import noise_cancellation

    if mode == "nc":
        return noise_cancellation.NC()
    return noise_cancellation.BVC()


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
        super().__init__(instructions=SYSTEM_INSTRUCTION + CONVERSATION_RULES)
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
            "lead_id": str(db_result["lead_id"]),
            "client_name": client_name,
            "property_type": property_type,
            "building_size": building_size,
            "needed_elevator": needed_elevator,
            "phone_number": phone_number,
            "address": address,
            "inquiry": inquiry,
            "assigned_staff": db_result["assigned_staff"],
        }

        await notify_human_team(ticket)

        await self._room.local_participant.publish_data(
            json.dumps(ticket).encode("utf-8"),
            topic="app-action",
        )

        return (
            f"Human transfer completed (Ticket #{ticket['lead_id']}). "
            f"Details have been sent to our engineering team ({db_result['assigned_staff']}) "
            "and WhatsApp is now open on the caller's screen. Ask them to tap Send on WhatsApp "
            "or tap Call Human Engineer directly."
        )


class DemoSalesAgent(Agent):
    def __init__(self, room, niche: str, caller_ctx: str = ""):
        persona = NICHE_PERSONAS.get(niche, "")
        catalog = load_niche_catalog(niche)
        base = f"{persona}\n\n{get_niche_prompt(niche)}"
        if catalog:
            base += f"\n\nVERIFIED INVENTORY:\n{catalog}"
        if caller_ctx:
            base += f"\n\nCALLER CONTEXT (reference naturally): {caller_ctx}"
        base += (
            "\n\nCHECKOUT & QUOTE TOOLS:\n"
            "- Collect Name, Phone, Email, and City before calling generate_paystack_payment or send_customer_quote.\n"
            "- For quick reservations or callbacks without email/amount, call submit_order_lead."
        )
        super().__init__(instructions=base + CONVERSATION_RULES)
        self._room = room
        self._niche = niche

    @function_tool()
    async def submit_order_lead(
        self,
        context: RunContext,
        client_name: str,
        phone_number: str,
        selected_item: str,
        delivery_location: str,
        notes: str = "",
    ) -> str:
        """
        Save the caller's order, quote request, or property inspection booking and notify the sales desk.
        """
        context.disallow_interruptions()

        order_id = f"{self._niche[:3].upper()}-{uuid.uuid4().hex[:6].upper()}"
        ticket = {
            "action": "order_lead",
            "niche": self._niche,
            "order_id": order_id,
            "client_name": client_name,
            "phone_number": phone_number,
            "selected_item": selected_item,
            "delivery_location": delivery_location,
            "notes": notes,
        }

        await notify_human_team(ticket)

        await self._room.local_participant.publish_data(
            json.dumps(ticket).encode("utf-8"),
            reliable=True,
            topic="app-action",
        )

        return (
            f"Order reference #{order_id} has been logged for {client_name} ({selected_item}). "
            "Tell the caller their order is reserved and invite them to click Buy Now or complete checkout on the page."
        )

    @function_tool()
    async def generate_paystack_payment(
        self,
        context: RunContext,
        product_id: str,
        product_name: str,
        amount_ngn: int,
        customer_name: str,
        customer_email: str,
        customer_phone: str,
        city: str,
    ) -> str:
        """
        Initialize a real Paystack payment link for the caller and display the payment card on screen.
        """
        try:
            amt = int(float(amount_ngn))
        except Exception:
            amt = 0
        if amt <= 0:
            return "Ask the caller to confirm the package or exact Naira amount before creating a Paystack link."

        payload = {
            "productId": product_id,
            "productName": product_name,
            "amountNGN": amt,
            "niche": self._niche,
            "customerName": customer_name,
            "email": customer_email,
            "customerPhone": customer_phone,
            "city": city,
            "source": "voice_agent",
        }
        status, d = await asyncio.to_thread(
            _post_json, f"{POWER24_BACKEND_URL}/api/paystack/initialize", payload
        )
        if status != 200 or not d.get("authorization_url"):
            return "Paystack error: " + str(d.get("error", "failed"))

        card = {
            "type": "paystack_payment",
            "productName": product_name,
            "amountNGN": amt,
            "authorization_url": d["authorization_url"],
            "reference": d.get("reference", ""),
        }
        await self._room.local_participant.publish_data(
            json.dumps(card).encode("utf-8"),
            reliable=True,
            topic="app-action",
        )
        return (
            f"Paystack link ready for {_fmt_naira(amt)}. "
            "Tell the caller the green Paystack payment button is now on their screen."
        )

    @function_tool()
    async def send_customer_quote(
        self,
        context: RunContext,
        product_name: str,
        amount_ngn: int,
        customer_name: str,
        customer_email: str,
        customer_phone: str,
        city: str,
    ) -> str:
        """
        Generate an official NGN quote with WhatsApp link and push it to the caller's screen.
        """
        try:
            amt = int(float(amount_ngn))
        except Exception:
            amt = 0
        if amt <= 0:
            return "Ask the caller to confirm the item and Naira amount before sending an official quote."

        payload = {
            "productName": product_name,
            "amountNGN": amt,
            "niche": self._niche,
            "customerName": customer_name,
            "customerEmail": customer_email,
            "customerPhone": customer_phone,
            "city": city,
        }
        status, d = await asyncio.to_thread(
            _post_json, f"{POWER24_BACKEND_URL}/api/quote", payload
        )
        if status != 200 or not d.get("quoteId"):
            return "Quote error: " + str(d.get("error", "failed"))

        card = {
            "type": "quote_sent",
            "quoteId": d["quoteId"],
            "productName": product_name,
            "amountNGN": amt,
            "whatsappUrl": d.get("whatsappUrl", ""),
        }
        await self._room.local_participant.publish_data(
            json.dumps(card).encode("utf-8"),
            reliable=True,
            topic="app-action",
        )
        return (
            f"Official quote {d['quoteId']} for {_fmt_naira(amt)} has been pushed to the caller's screen."
        )


async def entrypoint(ctx: JobContext):
    await ctx.connect()

    niche = detect_niche(ctx.room)
    print(f"[NICHE ROUTER] Room={ctx.room.name} -> Niche={niche}", flush=True)

    debug_logs = os.getenv("DEBUG_AUDIO_LOGS", "false").strip().lower() == "true"

    if debug_logs:
        @ctx.room.on("track_subscribed")
        def on_track_subscribed(track, publication, participant):
            print(
                f"[MIC TRACK] Subscribed to {participant.identity} ({track.kind})",
                flush=True,
            )

    for _ in range(20):
        if len(ctx.room.remote_participants) > 0:
            break
        await asyncio.sleep(0.25)

    caller_ctx = ""
    for p in ctx.room.remote_participants.values():
        raw_meta = getattr(p, "metadata", "") or ""
        if raw_meta:
            try:
                caller_ctx = str(json.loads(raw_meta).get("productContext", "")).strip()
            except Exception:
                caller_ctx = ""
            if caller_ctx:
                break

    turn_mode = os.getenv("TURN_MODE", "vad").strip().lower()
    use_silero_vad = turn_mode != "gemini"
    raw_allow_interruptions = (
        os.getenv("ALLOW_INTERRUPTIONS", "true").strip().lower() != "false"
    )
    allow_interruptions = True if not use_silero_vad else raw_allow_interruptions

    if use_silero_vad:
        aad_config = types.AutomaticActivityDetection(disabled=True)
    else:
        aad_config = types.AutomaticActivityDetection(
            disabled=False,
            start_of_speech_sensitivity=types.StartSensitivity.START_SENSITIVITY_LOW,
            end_of_speech_sensitivity=types.EndSensitivity.END_SENSITIVITY_HIGH,
            prefix_padding_ms=250,
            silence_duration_ms=700,
        )

    api_key = (os.getenv("GOOGLE_API_KEY") or "").strip()
    realtime_model = google.realtime.RealtimeModel(
        model=os.getenv("GEMINI_LIVE_MODEL", "gemini-3.8-live"),
        api_key=api_key,
        voice=NICHE_VOICES.get(niche, "Aoede"),
        api_version=os.getenv("GOOGLE_GENAI_API_VERSION", "v1beta"),
        input_audio_transcription=types.AudioTranscriptionConfig(),
        realtime_input_config=types.RealtimeInputConfig(
            automatic_activity_detection=aad_config
        ),
        session_resumption=types.SessionResumptionConfig(),
        context_window_compression=types.ContextWindowCompressionConfig(
            sliding_window=types.SlidingWindow()
        ),
    )

    if use_silero_vad:
        session = AgentSession(
            llm=realtime_model,
            vad=get_shared_vad(),
            turn_detection="vad",
            min_endpointing_delay=0.5,
            allow_interruptions=allow_interruptions,
            min_interruption_duration=0.8,
            false_interruption_timeout=1.8,
            resume_false_interruption=True,
            discard_audio_if_uninterruptible=True,
        )
    else:
        session = AgentSession(
            llm=realtime_model,
            allow_interruptions=allow_interruptions,
            discard_audio_if_uninterruptible=True,
        )

    if debug_logs:
        @session.on("user_state_changed")
        def on_user_state(ev):
            print(f"[USER STATE] {ev.old_state} -> {ev.new_state}", flush=True)

        @session.on("agent_state_changed")
        def on_agent_state(ev):
            print(f"[AGENT STATE] {ev.old_state} -> {ev.new_state}", flush=True)

        @session.on("user_input_transcribed")
        def on_user_transcript(ev):
            print(f"[USER SAID] (final={ev.is_final}) {ev.transcript}", flush=True)

    @session.on("error")
    def on_error(ev):
        print(f"[SESSION ERROR] {ev.error}", flush=True)

    if niche != "elevator":
        async def _confirm_payment(amt_str: str, item_name: str):
            try:
                await session.generate_reply(
                    instructions=(
                        f"The caller just completed Paystack payment of {amt_str} for {item_name}. "
                        "Thank them warmly and confirm dispatch or inspection scheduling next steps."
                    ),
                    allow_interruptions=False,
                )
            except Exception as e:
                print(f"[PAYMENT REPLY ERROR] {e}", flush=True)

        @ctx.room.on("data_received")
        def on_data_received(packet):
            try:
                msg = json.loads(packet.data.decode("utf-8"))
                if msg.get("type") == "payment_confirmed":
                    asyncio.create_task(
                        _confirm_payment(
                            _fmt_naira(msg.get("amountNGN", 0)),
                            str(msg.get("productName", "order")),
                        )
                    )
            except Exception:
                pass

    nc = get_noise_cancellation()
    audio_input = (
        room_io.AudioInputOptions(noise_cancellation=nc)
        if nc is not None
        else room_io.AudioInputOptions()
    )

    active_agent = (
        ElevatorXAgent(ctx.room)
        if niche == "elevator"
        else DemoSalesAgent(ctx.room, niche, caller_ctx)
    )

    await session.start(
        room=ctx.room,
        agent=active_agent,
        room_options=room_io.RoomOptions(
            close_on_disconnect=False,
            audio_input=audio_input,
        ),
    )

    welcome_instr = NICHE_GREETINGS.get(niche, NICHE_GREETINGS["elevator"])
    if niche != "elevator" and caller_ctx:
        welcome_instr += (
            f" Briefly acknowledge they are currently viewing: {caller_ctx[:180]}."
        )

    try:
        print(f"[GREETING] Generating {niche} welcome reply...", flush=True)
        await session.generate_reply(
            instructions=welcome_instr,
            allow_interruptions=False,
        )
        print("[GREETING] Welcome reply sent", flush=True)
    except Exception as e:
        print(f"[GREETING ERROR] {e}", flush=True)


if __name__ == "__main__":
    cli.run_app(
        WorkerOptions(
            entrypoint_fnc=entrypoint,
            initialize_process_timeout=60.0,
        )
    )
