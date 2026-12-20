const ALLOWED_ORIGIN = "https://echo-62.github.io";
const MAX_AUDIO_BYTES = 2 * 1024 * 1024;

function corsHeaders(origin) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  };
}

function json(data, status, origin) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders(origin), "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
  });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    if (origin !== ALLOWED_ORIGIN) return new Response("Origin not allowed", { status: 403 });
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(origin) });
    if (request.method !== "POST") return json({ error: "POST audio only" }, 405, origin);

    const contentType = request.headers.get("Content-Type") || "";
    const declaredSize = Number(request.headers.get("Content-Length") || 0);
    if (!contentType.startsWith("audio/") || declaredSize > MAX_AUDIO_BYTES) {
      return json({ error: "Audio format or size is not accepted" }, 413, origin);
    }

    try {
      const bytes = new Uint8Array(await request.arrayBuffer());
      if (!bytes.length || bytes.length > MAX_AUDIO_BYTES) return json({ error: "Audio clip is empty or too large" }, 413, origin);
      const result = await env.AI.run("@cf/openai/whisper", { audio: [...bytes], language: "en" });
      return json({ text: typeof result.text === "string" ? result.text : "" }, 200, origin);
    } catch (error) {
      return json({ error: "Whisper could not transcribe this clip" }, 502, origin);
    }
  }
};

