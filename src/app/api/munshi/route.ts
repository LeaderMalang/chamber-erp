// Thin server proxy for AI Munshi. The browser runs the tools (the demo data lives there);
// this route only holds the API key and makes one Messages API call per step of the loop.
// The system prompt and tool list are fixed here and the conversation shape is checked, so the
// endpoint can't be used as a general proxy. Optional shared access code + per-IP limit below.

import Anthropic from "@anthropic-ai/sdk";
import { buildSeed } from "@/lib/data/seed";
import { TOOLS, systemPrompt } from "@/lib/munshi/tools";

const MODEL = "claude-opus-5-5";
const SYSTEM = systemPrompt(buildSeed());
const MAX_MESSAGES = 80;
const MAX_BODY_CHARS = 200_000; // whole conversation, tool results included
const MAX_USER_TEXT = 2_000; // one typed question
const TOOL_NAMES = new Set(TOOLS.map((t) => ("name" in t ? t.name : "")));

// Public demo link: if MUNSHI_ACCESS_CODE is set, callers must send it (the link carries ?code=…).
const ACCESS_CODE = process.env.MUNSHI_ACCESS_CODE;

// Best-effort per-IP limit (per server instance). The real ceiling is the spend limit on the API key.
const WINDOW_MS = 10 * 60_000;
const MAX_PER_WINDOW = 60;
const hits = new Map<string, number[]>();
function rateLimited(ip: string) {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5_000) hits.clear();
  return recent.length > MAX_PER_WINDOW;
}

let client: Anthropic | null = null;
function getClient() {
  if (!client) client = new Anthropic(); // resolves ANTHROPIC_API_KEY (or an `ant auth login` profile locally)
  return client;
}

type Block = { type?: unknown; [k: string]: unknown };
const ASSISTANT_TYPES = new Set(["text", "thinking", "redacted_thinking", "tool_use", "fallback"]);

/** Only the shape AI Munshi itself produces: user text / tool results, assistant turns echoed back unchanged. */
function validConversation(raw: unknown): raw is Anthropic.Beta.BetaMessageParam[] {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_MESSAGES) return false;
  let pendingToolIds = new Set<string>();
  for (let i = 0; i < raw.length; i++) {
    const msg = raw[i] as { role?: unknown; content?: unknown };
    const role = i % 2 === 0 ? "user" : "assistant";
    if (msg?.role !== role) return false;
    const blocks: Block[] = typeof msg.content === "string" ? [{ type: "text", text: msg.content }] : Array.isArray(msg.content) ? msg.content : [];
    if (blocks.length === 0) return false;
    if (role === "user") {
      for (const b of blocks) {
        if (b.type === "text") {
          if (typeof b.text !== "string" || b.text.length > MAX_USER_TEXT) return false;
        } else if (b.type === "tool_result") {
          if (typeof b.tool_use_id !== "string" || !pendingToolIds.has(b.tool_use_id)) return false;
          pendingToolIds.delete(b.tool_use_id);
        } else return false;
      }
      if (pendingToolIds.size > 0) return false; // every tool call must be answered
    } else {
      pendingToolIds = new Set();
      for (const b of blocks) {
        if (typeof b.type !== "string" || !ASSISTANT_TYPES.has(b.type)) return false;
        if (b.type === "tool_use") {
          if (typeof b.id !== "string" || typeof b.name !== "string" || !TOOL_NAMES.has(b.name)) return false;
          pendingToolIds.add(b.id);
        }
      }
    }
  }
  return raw.length % 2 === 1; // ends on a user turn
}

const offline = (reason: string, status: number) => Response.json({ offline: true, reason }, { status });

export async function POST(request: Request) {
  if (ACCESS_CODE && request.headers.get("x-munshi-code") !== ACCESS_CODE) {
    return offline("AI Munshi needs the demo access link.", 401);
  }
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (rateLimited(ip)) return offline("AI Munshi is busy (too many questions, try again in a few minutes).", 429);

  let messages: Anthropic.Beta.BetaMessageParam[];
  try {
    const text = await request.text();
    if (text.length > MAX_BODY_CHARS) return offline("This conversation is too long. Press Reset in the panel.", 413);
    const body = JSON.parse(text) as { messages?: unknown };
    if (!validConversation(body.messages)) return offline("AI Munshi could not process that conversation.", 400);
    messages = body.messages;
  } catch {
    return offline("AI Munshi could not process that conversation.", 400);
  }

  try {
    const response = await getClient().beta.messages.create({
      model: MODEL,
      max_tokens: 4000, // short chat answers; also bounds the cost of any one call
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default", // on a safety decline, the API re-runs the turn on a fallback model
      output_config: { effort: "low" }, // chat-style turns: fast answers, fewer tool round-trips
      system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
      tools: TOOLS,
      messages,
    });
    return Response.json({ content: response.content, stop_reason: response.stop_reason, stop_details: response.stop_details ?? null });
  } catch (error) {
    // The panel falls back to scripted answers over the same records, so the demo never stalls.
    if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
      return Response.json({ offline: true, reason: "AI Munshi is not connected (no valid API key on the server)." });
    }
    if (error instanceof Anthropic.RateLimitError) {
      return Response.json({ offline: true, reason: "AI Munshi is busy (rate limited)." });
    }
    if (error instanceof Anthropic.BadRequestError) {
      console.error("munshi bad request", error.message);
      return Response.json({ offline: true, reason: "AI Munshi could not process that conversation." });
    }
    if (error instanceof Anthropic.APIError) {
      console.error("munshi api error", error.status, error.message);
      return Response.json({ offline: true, reason: `AI Munshi is unavailable (${error.status ?? "network"}).` });
    }
    // Missing credentials throw before any request is made.
    console.error("munshi error", error instanceof Error ? error.message : error);
    return Response.json({ offline: true, reason: "AI Munshi is not connected (no API key on the server)." });
  }
}
