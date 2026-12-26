// Supabase Edge Function: room photo -> room plan with Claude (the online twin of read_room.py).
// The prompt is in ../_shared/read-room.json. Both servers must check the request the same way.
// The Anthropic key is a Supabase secret (ANTHROPIC_API_KEY) and never reaches the browser.
// Only members of the village may call it.
// Deploy:  supabase secrets set ANTHROPIC_API_KEY=...   then   supabase functions deploy read-room
import Anthropic from "npm:@anthropic-ai/sdk@^1.25.0";
import { createClient } from "npm:@supabase/supabase-js@2";
import spec from "../_shared/read-room.json" with { type: "json" };

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const B64 = /^[A-Za-z0-9+/]+={0,2}$/, TYPE = /^[a-z0-9_]{1,24}$/;
type Kind = { type: string; name: string; size: number[]; wall?: boolean; top?: boolean };

function check(body: any): string | { image: string; kinds: Kind[] } {
  if (!body || typeof body !== "object") return "bad_request";
  const { image, catalog: kinds } = body;
  if (typeof image !== "string" || image.length <= 1000 || image.length >= 2_000_000 || !B64.test(image)) return "bad_image";
  if (!Array.isArray(kinds) || kinds.length < 1 || kinds.length > 80) return "bad_catalog";
  for (const k of kinds) {
    const ok = k && typeof k.type === "string" && TYPE.test(k.type) && typeof k.name === "string" && k.name.length > 0 &&
      k.name.length <= 16 && !k.name.includes("\n") && Array.isArray(k.size) && k.size.length === 3 &&
      k.size.every((v: unknown) => typeof v === "number" && v >= 0 && v <= 10);
    if (!ok) return "bad_catalog";
  }
  return { image, kinds };
}

function build(image: string, kinds: Kind[]) {
  const lines = kinds.map((k) => `- ${k.type}: ${k.name}, ${k.size[0]} x ${k.size[1]} x ${k.size[2]}` +
    (k.wall ? ", hangs on a wall" : "") + (k.top ? ", can stand on furniture" : "")).join("\n");
  const system = spec.system.join("\n").replace("{{CATALOG}}", lines).replace("{{MAX}}", String(spec.max_items));
  const schema = structuredClone(spec.schema) as any;
  schema.properties.items.items.properties.type.enum = kinds.map((k) => k.type);
  const r = spec.request;
  return {
    model: r.model, max_tokens: r.max_tokens, betas: r.betas, fallbacks: r.fallbacks,
    output_config: { effort: r.effort, format: { type: "json_schema", schema } },
    system,
    messages: [{ role: "user", content: [
      { type: "image", source: { type: "base64", media_type: "image/jpeg", data: image } },
      { type: "text", text: spec.ask },
    ] }],
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return reply(405, { error: "bad_request" });
  const key = Deno.env.get("ANTHROPIC_API_KEY");
  if (!key) return reply(501, { error: "no_key" });

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  const { data: member } = await sb.rpc("is_member");
  if (member !== true) return reply(403, { error: "not_member" });

  let got;
  try { got = check(await req.json()); } catch { got = "bad_request"; }
  if (typeof got === "string") return reply(400, { error: got });

  try {
    const client = new Anthropic({ apiKey: key });
    const msg = await client.beta.messages.create(build(got.image, got.kinds) as any);
    console.log(`read-room: ${msg.stop_reason}, ${msg.usage.input_tokens} in / ${msg.usage.output_tokens} out tokens`);
    if (msg.stop_reason !== "end_turn") return reply(502, { error: msg.stop_reason }); // refusal, max_tokens, schema_enforcement_failed
    const text = [...msg.content].reverse().find((b: any) => b.type === "text") as any;
    try { return reply(200, { plan: JSON.parse(text?.text ?? "") }); } catch { return reply(502, { error: "schema_enforcement_failed" }); }
  } catch (e) {
    console.error("read-room:", e);
    if (e instanceof Anthropic.AuthenticationError) return reply(502, { error: "bad_key" });
    if (e instanceof Anthropic.RateLimitError) return reply(502, { error: "busy" });
    if (e instanceof Anthropic.APIError) return reply(502, { error: /usage limit/i.test(String(e.message)) ? "limit" : "api" });
    return reply(502, { error: "api" });
  }
});
