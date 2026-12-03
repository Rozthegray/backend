import os
import ssl
import json
import uuid
import asyncio
import threading
import logging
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

CONVERSATION_RULES = (
    "\n\nTURN-TAKING & NOISE RULES:\n"
    "- Never interrupt the caller while they are speaking or pausing to think.\n"
    "- Ignore faint background voices, street traffic, wind, or fan noise; only respond to the main caller addressing you.\n"
    "- If an utterance is garbled by noise, politely ask the caller to repeat that last detail.\n"
    "- Keep your own replies brief (1 to 2 clear sentences) so latency stays low and the call feels natural.\n"
)

NICHE_GREETINGS = {
    "elevator": (
        "Greet the caller warmly in a polite Nigerian business tone as Engineer Ngozi "
        "from Ohiagwu International Limited, and ask whether they are calling about an "
        "elevator fault or a new lift quote."
    ),
    "solar": (
        "Greet the caller warmly in a polite Nigerian business tone as the 24/7 AI Solar "
        "Engineer from SunGrid NG, and ask what appliances they want to power or which "
        "solar package they are interested in."
    ),
    "generators": (
        "Greet the caller warmly in a polite Nigerian business tone as the 24/7 Industrial "
        "Power Engineer from NaijaPower.NG, and ask what kVA generator capacity they need "
        "and their delivery state."
    ),
    "realestate": (
        "Greet the caller warmly in a polite Nigerian business tone as the Senior "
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
    def __init__(self, room, niche: str):
        super().__init__(instructions=get_niche_prompt(niche) + CONVERSATION_RULES)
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
            topic="app-action",
        )

        return (
            f"Order reference #{order_id} has been logged for {client_name} ({selected_item}). "
            "Tell the caller their order is reserved and invite them to click Buy Now or Building Checkout "
            "on the page to complete payment via Paystack or WhatsApp."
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
        voice="Aoede",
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

    nc = get_noise_cancellation()
    audio_input = (
        room_io.AudioInputOptions(noise_cancellation=nc)
        if nc is not None
        else room_io.AudioInputOptions()
    )

    active_agent = (
        ElevatorXAgent(ctx.room)
        if niche == "elevator"
        else DemoSalesAgent(ctx.room, niche)
    )

    await session.start(
        room=ctx.room,
        agent=active_agent,
        room_options=room_io.RoomOptions(
            close_on_disconnect=False,
            audio_input=audio_input,
        ),
    )

    for _ in range(20):
        if len(ctx.room.remote_participants) > 0:
            break
        await asyncio.sleep(0.25)

    try:
        print(f"[GREETING] Generating {niche} welcome reply...", flush=True)
        await session.generate_reply(
            instructions=NICHE_GREETINGS.get(niche, NICHE_GREETINGS["elevator"]),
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
