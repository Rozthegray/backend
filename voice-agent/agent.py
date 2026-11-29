import os
import json
from dotenv import load_dotenv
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
from livekit.plugins import google, noise_cancellation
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
            print(f"[DB ERROR] {e}")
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


async def entrypoint(ctx: JobContext):
    await ctx.connect()

    realtime_model = google.realtime.RealtimeModel(
        model=os.getenv("GEMINI_LIVE_MODEL", "gemini-3.8-live"),
        api_key=os.getenv("GOOGLE_API_KEY"),
        voice="Aoede",
        api_version=os.getenv("GOOGLE_GENAI_API_VERSION", "v1beta"),
        # Patient VAD: ignores background pops and lets callers pause without being cut off
        realtime_input_config=types.RealtimeInputConfig(
            automatic_activity_detection=types.AutomaticActivityDetection(
                disabled=False,
                start_of_speech_sensitivity=types.StartSensitivity.START_SENSITIVITY_LOW,
                end_of_speech_sensitivity=types.EndSensitivity.END_SENSITIVITY_LOW,
                prefix_padding_ms=300,
                silence_duration_ms=1100,
            )
        ),
        # Survives WebSocket blips and keeps long calls fast
        session_resumption=types.SessionResumptionConfig(),
        context_window_compression=types.ContextWindowCompressionConfig(
            sliding_window=types.SlidingWindow()
        ),
    )

    session = AgentSession(
        llm=realtime_model,
        # Require sustained human speech before barging in so external noise never derails the agent
        allow_interruptions=True,
        min_interruption_duration=0.65,
        false_interruption_timeout=1.5,
    )

    await session.start(
        room=ctx.room,
        agent=ElevatorXAgent(ctx.room),
        room_options=room_io.RoomOptions(
            # Keep the agent session alive across brief mobile/Wi-Fi disconnects
            close_on_disconnect=False,
            audio_input=room_io.AudioInputOptions(
                # BVC removes generators, traffic, fans, AND nearby background voices
                noise_cancellation=noise_cancellation.BVC(),
            ),
        ),
    )

    await session.generate_reply(
        instructions="Greet the caller warmly in a polite Nigerian business tone as Elevator X by Ohiagwu International Limited, and ask whether this is for a home or business building and what elevator or escalator they need."
    )


if __name__ == "__main__":
    cli.run_app(
        WorkerOptions(
            entrypoint_fnc=entrypoint,
            num_idle_processes=1,
        )
    )
