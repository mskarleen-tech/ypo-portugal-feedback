// Facilitator notes for each presenter, kept in the same Redis database as the feedback.
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const KEY = "portugal-2027-host-notes";

async function redis(...cmd) {
  const r = await fetch(URL_, { method: "POST", headers: { Authorization: `Bearer ${TOKEN}` }, body: JSON.stringify(cmd) });
  if (!r.ok) throw new Error("database error " + r.status);
  return (await r.json()).result;
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (!URL_ || !TOKEN) return res.status(500).json({ error: "Database not connected yet" });
  try {
    if (req.method === "GET") {
      const flat = (await redis("HGETALL", KEY)) || [];
      const out = {};
      for (let i = 0; i < flat.length; i += 2) { try { out[flat[i]] = JSON.parse(flat[i + 1]); } catch {} }
      return res.status(200).json(out);
    }
    if (req.method === "POST") {
      const b = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
      const network = String(b.network || "").slice(0, 20);
      if (!/^[a-z]+$/.test(network)) return res.status(400).json({ error: "Missing network" });
      const rec = { text: String(b.text || "").slice(0, 5000), at: Date.now() };
      await redis("HSET", KEY, network, JSON.stringify(rec));
      return res.status(200).json(rec);
    }
    res.setHeader("Allow", "GET, POST");
    return res.status(405).end();
  } catch (e) {
    return res.status(500).json({ error: "Could not reach the notes database" });
  }
}
