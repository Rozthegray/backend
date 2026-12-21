import { AccessToken } from "livekit-server-sdk";
import { NextRequest, NextResponse } from "next/server";

const MAP = {
  solar: { brand: "SunGrid NG", name: "Tunde" },
  generators: { brand: "NaijaPower.NG", name: "Emeka" },
  realestate: { brand: "Havenly Nigeria", name: "Amaka" },
} as const;

export async function POST(req: NextRequest) {
  try {
    const apiKey = process.env.LIVEKIT_API_KEY;
    const apiSecret = process.env.LIVEKIT_API_SECRET;
    const rawUrl = (
      process.env.LIVEKIT_URL ||
      process.env.NEXT_PUBLIC_LIVEKIT_URL ||
      ""
    ).trim();

    if (!apiKey || !apiSecret) {
      return NextResponse.json(
        { error: "Missing LIVEKIT_API_KEY or LIVEKIT_API_SECRET on server." },
        { status: 500 }
      );
    }
    if (!rawUrl) {
      return NextResponse.json(
        { error: "Missing LIVEKIT_URL / NEXT_PUBLIC_LIVEKIT_URL on server." },
        { status: 500 }
      );
    }

    const serverUrl = rawUrl
      .replace(/^https:\/\//, "wss://")
      .replace(/^http:\/\//, "ws://");
    const body = await req.json().catch(() => ({}));
    const rawNiche = String(body?.niche || "solar").toLowerCase();
    const niche =
      rawNiche === "generators" || rawNiche === "realestate"
        ? rawNiche
        : "solar";
    const cfg = MAP[niche];
    const brandName = String(body?.brandName || cfg.brand);
    const productContext =
      typeof body?.productContext === "string"
        ? body.productContext.slice(0, 600)
        : "";

    const roomName = `${niche}-call-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const meta = JSON.stringify({
      niche,
      brandName,
      specialist: cfg.name,
      productContext,
    });

    const at = new AccessToken(apiKey, apiSecret, {
      identity: `buyer-${Math.floor(Math.random() * 99999)}`,
      metadata: meta,
      ttl: "1h",
    });

    at.addGrant({
      roomJoin: true,
      room: roomName,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true,
    });

    return NextResponse.json(
      {
        token: await at.toJwt(),
        serverUrl,
        roomName,
        niche,
        brandName,
        specialist: cfg.name,
        agentName: "auto-dispatch",
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (e: unknown) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Token error" },
      { status: 500 }
    );
  }
}
