import os
import json
from dotenv import load_dotenv
from google.genai import types
from livekit.agents import (
    Agent,
    AgentSession,
    JobContext,
    JobProcess,
    RunContext,
    WorkerOptions,
    cli,
    function_tool,
    room_io,
)
from livekit.plugins import google, noise_cancellation, silero
from prompts import SYSTEM_INSTRUCTION
from db import save_handoff_lead
from notify import notify_human_team

load_dotenv()

CONVERSATION_RULES = (
    "\n\nTURN-TAKING RULES:\n"
    "- Never interrupt the caller while they are speaking or pausing to think.\n"
    "- Wait patiently when the caller is giving a phone number, address, or fault description.\n"
    "- Keep your own replies brief (1 to 2 clear sentences) so latency stays low and the call feels natural.\n"
)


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


def prewarm(proc: JobProcess):
    # Preload Silero VAD once per worker process for zero per-call load delay
    proc.userdata["vad"] = silero.VAD.load(
        min_speech_duration=0.15,
        min_silence_duration=0.55,
        prefix_padding_duration=0.2,
        activation_threshold=0.38,
    )


def get_noise_cancellation():
    mode = os.getenv("NOISE_MODE", "nc").strip().lower()
    if mode == "off":
        return None
    if mode == "bvc":
        return noise_cancellation.BVC()
    # Default: NC strips generators, fans, and traffic without clipping distant mics
    return noise_cancellation.NC()


async def entrypoint(ctx: JobContext):
    await ctx.connect()

    @ctx.room.on("track_subscribed")
    def on_track_subscribed(track, publication, participant):
        print(
            f"[MIC TRACK] Subscribed to {participant.identity} ({track.kind})",
            flush=True,
        )

    turn_mode = os.getenv("TURN_MODE", "vad").strip().lower()
    use_silero_vad = turn_mode != "gemini"

    if use_silero_vad:
        aad_config = types.AutomaticActivityDetection(disabled=True)
    else:
        aad_config = types.AutomaticActivityDetection(
            disabled=False,
            start_of_speech_sensitivity=types.StartSensitivity.START_SENSITIVITY_HIGH,
            end_of_speech_sensitivity=types.EndSensitivity.END_SENSITIVITY_HIGH,
            prefix_padding_ms=200,
            silence_duration_ms=600,
        )

    realtime_model = google.realtime.RealtimeModel(
        model=os.getenv("GEMINI_LIVE_MODEL", "gemini-3.8-live"),
        api_key=os.getenv("GOOGLE_API_KEY"),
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
        vad = ctx.proc.userdata.get("vad") or silero.VAD.load(
            min_speech_duration=0.15,
            min_silence_duration=0.55,
            prefix_padding_duration=0.2,
            activation_threshold=0.38,
        )
        session = AgentSession(
            llm=realtime_model,
            vad=vad,
            turn_detection="vad",
            min_endpointing_delay=0.45,
        )
    else:
        session = AgentSession(
            llm=realtime_model,
        )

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

    await session.start(
        room=ctx.room,
        agent=ElevatorXAgent(ctx.room),
        room_options=room_io.RoomOptions(
            close_on_disconnect=False,
            audio_input=audio_input,
        ),
    )

    await session.generate_reply(
        instructions="Greet the caller warmly in a polite Nigerian business tone as Engineer Ngozi from Ohiagwu International Limited, and ask whether they are calling about an elevator fault or a new lift quote."
    )


if __name__ == "__main__":
    cli.run_app(
        WorkerOptions(
            entrypoint_fnc=entrypoint,
            prewarm_fnc=prewarm,
            num_idle_processes=int(os.getenv("NUM_IDLE_PROCESSES", "2")),
        )
    )
