"use client";

import { useEffect, useState } from "react";
import {
  LiveKitRoom,
  RoomAudioRenderer,
  useConnectionState,
  useLocalParticipant,
  useRemoteParticipants,
  useRoomContext,
} from "@livekit/components-react";
import { ConnectionState, RoomEvent } from "livekit-client";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  niche: "solar" | "generators" | "realestate";
  brandName: string;
  productContext?: string;
}

interface Conn {
  token: string;
  serverUrl: string;
  agentName: string;
}

interface Card {
  type: "order_quote" | "paystack_payment" | "quote_sent" | "order_lead";
  productId?: string;
  productName: string;
  amountNGN: number;
  authorization_url?: string;
  reference?: string;
  quoteId?: string;
  whatsappUrl?: string;
  whatsappText?: string;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  city?: string;
  buildingSummary?: string;
  notes?: string;
  paid?: boolean;
}

const INFO: Record<
  Props["niche"],
  {
    name: string;
    role: string;
    greeting: string;
    init: string;
    ring: string;
    badge: string;
  }
> = {
  solar: {
    name: "Tunde",
    role: "Senior Solar Sizing Engineer",
    greeting:
      "Hi, I am Tunde from SunGrid NG. Tell me your building type, size, and appliances — I will generate your WhatsApp quote and Paystack option.",
    init: "T",
    ring: "border-emerald-400 bg-emerald-700",
    badge: "text-emerald-400",
  },
  generators: {
    name: "Emeka",
    role: "Soundproof Generator Specialist",
    greeting:
      "Hi, I am Emeka from NaijaPower.NG. Share your building type, power phase, and loads — I will send your WhatsApp quote and Paystack checkout.",
    init: "E",
    ring: "border-red-400 bg-red-700",
    badge: "text-red-400",
  },
  realestate: {
    name: "Amaka",
    role: "Property Acquisition Advisor",
    greeting:
      "Hi, I am Amaka from Havenly Nigeria. Tell me your preferred area, property size, and budget for a verified quote on WhatsApp or Paystack.",
    init: "A",
    ring: "border-teal-400 bg-teal-700",
    badge: "text-teal-300",
  },
};

function extractWaDigits(url?: string) {
  if (!url) return "";
  const m = url.match(/wa\.me\/(\d+)/i);
  return m ? m[1] : "";
}

function buildWaUrl(text: string, existingUrl?: string) {
  const digits =
    extractWaDigits(existingUrl) ||
    (process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || "").replace(/\D/g, "");
  const enc = encodeURIComponent(text);
  return digits
    ? "https://wa.me/" + digits + "?text=" + enc
    : "https://wa.me/?text=" + enc;
}

function buildFallbackQuote(
  card: Partial<Card>,
  brandName: string,
  niche: Props["niche"]
) {
  const ref = card.quoteId || niche.slice(0, 3).toUpperCase() + "-QUOTE";
  const lines = [
    "*" + brandName.toUpperCase() + " - CALL QUOTE*",
    "Quote Ref: *" + ref + "*",
    "Prepared by: " + INFO[niche].name,
    "",
    "Item: " + (card.productName || "Selected Package"),
  ];
  if ((card.amountNGN || 0) > 0) {
    lines.push(
      "Total: *\u20A6" + Number(card.amountNGN).toLocaleString("en-NG") + "*"
    );
  }
  if (card.buildingSummary) lines.push("Summary: " + card.buildingSummary);
  if (card.city) lines.push("Location: " + card.city);
  if (card.authorization_url) {
    lines.push("", "Pay via Paystack: " + card.authorization_url);
  }
  lines.push(
    "",
    "Reply *CONFIRM " + ref + "* on WhatsApp to complete your order."
  );
  return lines.join("\n");
}

function CallScreen({
  brandName,
  niche,
  onEndCall,
  onRetry,
}: {
  brandName: string;
  niche: Props["niche"];
  onEndCall: () => void;
  onRetry: () => void;
}) {
  const room = useRoomContext();
  const state = useConnectionState();
  const remotes = useRemoteParticipants();
  const { isMicrophoneEnabled, localParticipant } = useLocalParticipant();
  const [secs, setSecs] = useState(0);
  const [missed, setMissed] = useState(false);
  const [card, setCard] = useState<Card | null>(null);
  const [showQuote, setShowQuote] = useState(true);
  const [copied, setCopied] = useState(false);
  const [showPayForm, setShowPayForm] = useState(false);
  const [payEmail, setPayEmail] = useState("");
  const [payBusy, setPayBusy] = useState(false);
  const [payErr, setPayErr] = useState<string | null>(null);

  const connected = state === ConnectionState.Connected;
  const joined = remotes.length > 0;
  const info = INFO[niche];

  useEffect(() => {
    if (!connected || joined) {
      setMissed(false);
      return;
    }
    const tm = setTimeout(() => setMissed(true), 35000);
    return () => clearTimeout(tm);
  }, [connected, joined]);

  useEffect(() => {
    if (!joined) return;
    const t = setInterval(() => setSecs((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [joined]);

  useEffect(() => {
    const onData = (p: Uint8Array) => {
      try {
        const m = JSON.parse(new TextDecoder().decode(p));
        const isQuote =
          m?.type === "order_quote" ||
          m?.type === "paystack_payment" ||
          m?.type === "quote_sent" ||
          m?.action === "order_lead";
        if (!isQuote) return;
        const normalized: Card = {
          type: m?.type || "order_lead",
          productId: m?.productId,
          productName: m?.productName || m?.selected_item || "Order Inquiry",
          amountNGN: Number(m?.amountNGN || 0),
          authorization_url: m?.authorization_url || "",
          reference: m?.reference || "",
          quoteId: m?.quoteId || m?.order_id || "",
          customerName: m?.customerName || m?.client_name || "",
          customerEmail: m?.customerEmail || "",
          customerPhone: m?.customerPhone || m?.phone_number || "",
          city: m?.city || m?.delivery_location || "",
          buildingSummary: m?.buildingSummary || "",
          notes: m?.notes || "",
          paid: false,
        };
        const waText =
          typeof m?.whatsappText === "string" && m.whatsappText.trim()
            ? m.whatsappText
            : buildFallbackQuote(normalized, brandName, niche);
        normalized.whatsappText = waText;
        normalized.whatsappUrl =
          typeof m?.whatsappUrl === "string" && m.whatsappUrl.trim()
            ? m.whatsappUrl
            : buildWaUrl(waText);
        setCard(normalized);
        setShowQuote(true);
        setCopied(false);
        setShowPayForm(false);
        setPayErr(null);
        if (normalized.customerEmail) setPayEmail(normalized.customerEmail);
      } catch {}
    };
    room.on(RoomEvent.DataReceived, onData);
    return () => {
      room.off(RoomEvent.DataReceived, onData);
    };
  }, [room, brandName, niche]);

  useEffect(() => {
    if (!card || !card.reference || card.paid) return;
    const poll = setInterval(async () => {
      try {
        const r = await fetch(
          "/api/paystack/verify?reference=" +
            encodeURIComponent(card.reference!)
        );
        const d = await r.json();
        if (d?.verified) {
          setCard((prev) => (prev ? { ...prev, paid: true } : null));
          room.localParticipant.publishData(
            new TextEncoder().encode(
              JSON.stringify({
                type: "payment_confirmed",
                reference: card.reference,
                productName: card.productName,
                amountNGN: card.amountNGN,
              })
            ),
            { reliable: true }
          );
        }
      } catch {}
    }, 3500);
    return () => clearInterval(poll);
  }, [card, room]);

  const handleCopy = async () => {
    if (!card?.whatsappText) return;
    try {
      await navigator.clipboard.writeText(card.whatsappText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  const handleInitPaystack = async () => {
    if (!card || card.amountNGN <= 0) return;
    const email = payEmail.trim();
    if (!email.includes("@") || !email.includes(".")) {
      setPayErr("Enter a valid email for your Paystack receipt.");
      return;
    }
    setPayBusy(true);
    setPayErr(null);
    try {
      const r = await fetch("/api/paystack/initialize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: card.productId || card.quoteId || niche + "-quote",
          productName: card.productName,
          amountNGN: card.amountNGN,
          niche,
          customerName: card.customerName || "Customer",
          email,
          customerPhone: card.customerPhone || "",
          city: card.city || "Nigeria",
          source: "voice_agent_modal",
        }),
      });
      const d = await r.json();
      if (!r.ok || !d?.authorization_url) {
        throw new Error(d?.error || "Could not start Paystack payment.");
      }
      setCard((prev) => {
        if (!prev) return null;
        const baseText =
          prev.whatsappText || buildFallbackQuote(prev, brandName, niche);
        const updatedText = baseText.includes(d.authorization_url)
          ? baseText
          : baseText + "\nPay via Paystack: " + d.authorization_url;
        return {
          ...prev,
          customerEmail: email,
          authorization_url: d.authorization_url,
          reference: d.reference || prev.reference || "",
          whatsappText: updatedText,
          whatsappUrl: buildWaUrl(updatedText, prev.whatsappUrl),
        };
      });
      setShowPayForm(false);
    } catch (e: unknown) {
      setPayErr(e instanceof Error ? e.message : "Paystack error.");
    } finally {
      setPayBusy(false);
    }
  };

  const statusTxt = joined
    ? "Live Call with " + info.name
    : missed
      ? info.name + " Did Not Answer"
      : connected
        ? "Calling " + info.name + "..."
        : "Connecting Audio...";
  const mm = String(Math.floor(secs / 60)).padStart(2, "0");
  const ss = String(secs % 60).padStart(2, "0");
  const badgeText = card
    ? card.paid
      ? "Paid"
      : card.quoteId
        ? "Quote " + card.quoteId
        : card.authorization_url
          ? "Paystack Ready"
          : "Order Quote"
    : "";
  const waHref = card
    ? card.whatsappUrl ||
      buildWaUrl(
        card.whatsappText || buildFallbackQuote(card, brandName, niche)
      )
    : "";

  return (
    <div className="bg-[#0B141A] text-white rounded-2xl overflow-hidden flex flex-col justify-between min-h-[470px] max-h-[90vh] overflow-y-auto p-5">
      <div className="text-center space-y-1">
        <div
          className={
            "text-[11px] font-mono uppercase tracking-widest " + info.badge
          }
        >
          {statusTxt}
        </div>
        <h3 className="text-xl font-bold pt-1">
          {info.name} &bull; {brandName}
        </h3>
        <p className="text-xs text-slate-400">{info.role}</p>
        <p className="font-mono text-sm text-emerald-300 pt-1">
          {joined ? mm + ":" + ss : missed ? "No Answer" : "Ringing..."}
        </p>
      </div>

      <div className="flex flex-col items-center my-4 space-y-3">
        <div
          className={
            "w-14 h-14 rounded-full border-2 flex items-center justify-center text-xl font-extrabold " +
            info.ring +
            (!joined && !missed ? " animate-pulse" : "")
          }
        >
          {info.init}
        </div>

        {missed && !joined ? (
          <div className="bg-amber-500/10 border border-amber-400/30 rounded-xl p-4 text-center space-y-2 max-w-xs">
            <p className="text-xs text-amber-200 font-semibold">
              No voice worker picked up yet.
            </p>
            <p className="text-[11px] text-slate-300">
              The live worker may be waking from sleep or offline. Wait a moment
              and tap Retry Call.
            </p>
          </div>
        ) : card ? (
          <div className="w-full bg-white text-[#111827] rounded-xl p-4 space-y-3">
            <div className="flex justify-between items-center gap-2">
              <span className="text-[11px] font-bold uppercase text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full">
                {badgeText}
              </span>
              {card.amountNGN > 0 && (
                <span className="text-sm font-extrabold">
                  &#8358;{card.amountNGN.toLocaleString("en-NG")}
                </span>
              )}
            </div>

            <div className="space-y-0.5">
              <p className="text-xs font-bold leading-snug">
                {card.productName}
              </p>
              {card.buildingSummary && (
                <p className="text-[11px] text-slate-600 leading-snug">
                  {card.buildingSummary}
                </p>
              )}
            </div>

            {card.whatsappText && (
              <div className="space-y-1.5">
                <div className="flex justify-between items-center text-[11px]">
                  <button
                    type="button"
                    onClick={() => setShowQuote((s) => !s)}
                    className="font-semibold text-slate-700 underline"
                  >
                    {showQuote ? "Hide WhatsApp Quote" : "View WhatsApp Quote"}
                  </button>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="font-semibold text-emerald-700 hover:underline"
                  >
                    {copied ? "Copied!" : "Copy Text"}
                  </button>
                </div>
                {showQuote && (
                  <pre className="whitespace-pre-wrap break-words text-[10px] leading-relaxed font-mono bg-slate-50 border border-slate-200 rounded-lg p-2.5 max-h-36 overflow-y-auto text-slate-800">
                    {card.whatsappText}
                  </pre>
                )}
              </div>
            )}

            {card.paid ? (
              <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-2.5 text-center text-xs font-semibold text-emerald-800">
                Payment confirmed via Paystack.
              </div>
            ) : (
              <div className="space-y-2">
                {card.authorization_url ? (
                  <a
                    href={card.authorization_url}
                    target="_blank"
                    rel="noreferrer"
                    className="block w-full text-center py-2.5 rounded-lg bg-emerald-600 text-white text-xs font-bold"
                  >
                    Pay with Paystack
                    {card.amountNGN > 0
                      ? " (\u20A6" +
                        card.amountNGN.toLocaleString("en-NG") +
                        ")"
                      : ""}{" "}
                    &rarr;
                  </a>
                ) : card.amountNGN > 0 ? (
                  showPayForm ? (
                    <div className="space-y-1.5 bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                      <input
                        type="email"
                        value={payEmail}
                        onChange={(e) => setPayEmail(e.target.value)}
                        placeholder="Email for Paystack receipt"
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white text-black"
                      />
                      {payErr && (
                        <p className="text-[11px] text-red-600">{payErr}</p>
                      )}
                      <button
                        type="button"
                        disabled={payBusy}
                        onClick={handleInitPaystack}
                        className="w-full py-2 rounded-md bg-emerald-600 text-white text-xs font-bold disabled:opacity-60"
                      >
                        {payBusy ? "Generating..." : "Open Paystack Link"}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowPayForm(true)}
                      className="block w-full text-center py-2.5 rounded-lg bg-emerald-600 text-white text-xs font-bold"
                    >
                      Complete Order on Paystack &rarr;
                    </button>
                  )
                ) : null}
              </div>
            )}

            <a
              href={waHref}
              target="_blank"
              rel="noreferrer"
              className="block w-full text-center py-2.5 rounded-lg bg-[#128C7E] text-white text-xs font-bold"
            >
              {card.paid
                ? "Send Quote Receipt on WhatsApp \u2192"
                : "Complete on WhatsApp with Quote \u2192"}
            </a>
          </div>
        ) : (
          <div className="bg-white/5 border border-white/10 rounded-xl p-3.5 text-center max-w-xs">
            <p className="text-xs text-slate-200 leading-relaxed">
              &ldquo;{info.greeting}&rdquo;
            </p>
          </div>
        )}
      </div>

      <div className="flex justify-center gap-3 pt-1">
        {missed && !joined && (
          <button
            type="button"
            onClick={onRetry}
            className="px-5 py-3 rounded-full bg-emerald-600 text-white text-xs font-bold"
          >
            Retry Call
          </button>
        )}
        <button
          type="button"
          onClick={() =>
            localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled)
          }
          className={
            "px-5 py-3 rounded-full text-xs font-semibold " +
            (isMicrophoneEnabled
              ? "bg-white/10 text-white"
              : "bg-amber-500 text-black")
          }
        >
          {isMicrophoneEnabled ? "Mute" : "Unmute"}
        </button>
        <button
          type="button"
          onClick={onEndCall}
          className="px-6 py-3 rounded-full bg-red-600 text-white text-xs font-bold"
        >
          End Call
        </button>
      </div>
    </div>
  );
}

export default function VoiceAgentModal({
  isOpen,
  onClose,
  niche,
  brandName,
  productContext,
}: Props) {
  const [conn, setConn] = useState<Conn | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    if (!isOpen) {
      setConn(null);
      setError(null);
      return;
    }
    let off = false;
    setConn(null);
    setError(null);
    fetch("/api/livekit-token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ niche, brandName, productContext }),
    })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d?.error || "Token error");
        return d;
      })
      .then((d) => {
        if (!off) {
          setConn({
            token: d.token,
            serverUrl: d.serverUrl || process.env.NEXT_PUBLIC_LIVEKIT_URL || "",
            agentName: d.agentName || "auto-dispatch",
          });
        }
      })
      .catch((e: unknown) => {
        if (!off) {
          setError(e instanceof Error ? e.message : "Could not connect.");
        }
      });
    return () => {
      off = true;
    };
  }, [isOpen, niche, brandName, productContext, retryKey]);

  if (!isOpen) return null;
  const info = INFO[niche];
  const retry = () => setRetryKey((k) => k + 1);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        onClick={onClose}
        className="absolute inset-0 bg-black/75 backdrop-blur-sm"
      />
      <div className="relative max-w-md w-full rounded-2xl overflow-hidden border border-white/15 bg-[#0B141A]">
        {error && (
          <div className="p-6 text-center space-y-3">
            <p className="text-xs text-red-400">{error}</p>
            <div className="flex justify-center gap-2">
              <button
                type="button"
                onClick={retry}
                className="px-4 py-2 bg-emerald-600 text-white text-xs rounded-lg font-semibold"
              >
                Retry
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 bg-white/10 text-white text-xs rounded-lg"
              >
                Close
              </button>
            </div>
          </div>
        )}
        {!error && !conn && (
          <div className="py-20 text-center text-white space-y-3">
            <div
              className={
                "w-16 h-16 mx-auto rounded-full border-2 animate-pulse flex items-center justify-center text-2xl font-bold " +
                info.ring
              }
            >
              {info.init}
            </div>
            <p className={"text-xs font-mono uppercase " + info.badge}>
              Dialing {info.name} ({brandName})...
            </p>
          </div>
        )}
        {conn && (
          <LiveKitRoom
            serverUrl={conn.serverUrl}
            token={conn.token}
            connect={true}
            audio={true}
            video={false}
            onDisconnected={onClose}
          >
            <RoomAudioRenderer />
            <CallScreen
              brandName={brandName}
              niche={niche}
              onEndCall={onClose}
              onRetry={retry}
            />
          </LiveKitRoom>
        )}
      </div>
    </div>
  );
}
