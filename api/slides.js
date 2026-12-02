// Each presenter's strategy slide (a compressed JPEG made in the browser), kept in the same Redis database as the feedback.
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const KEY = "portugal-2027-slides";
const MAX = 900000; // characters of base64, keeps each write under the database's 1 MB request limit

async function redis(...cmd) {
  const r = await fetch(URL_, { method: "POST", headers: { Authorization: `Bearer ${TOKEN}` }, body: JSON.stringify(cmd) });
  if (!r.ok) throw new Error("database error " + r.status);
  return (await r.json()).result;
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (!URL_ || !TOKEN) return res.status(500).json({ error: "Database not connected yet" });
  try {
    const network = String((req.method === "GET" ? req.query.network : null) || "").slice(0, 20);
    if (req.method === "GET") {
      if (!network) return res.status(200).json((await redis("HKEYS", KEY)) || []);
      if (!/^[a-z]+$/.test(network)) return res.status(400).json({ error: "Bad network" });
      const v = await redis("HGET", KEY, network);
      return res.status(200).json(v ? JSON.parse(v) : null);
    }
    if (req.method === "POST") {
      const b = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
      const net = String(b.network || "").slice(0, 20);
      if (!/^[a-z]+$/.test(net)) return res.status(400).json({ error: "Missing network" });
      if (b.remove) { await redis("HDEL", KEY, net); return res.status(200).json(null); }
      const data = String(b.data || "");
      if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(data)) return res.status(400).json({ error: "Not a JPEG image" });
      if (data.length > MAX) return res.status(413).json({ error: "Image too large" });
      const rec = { data, at: Date.now() };
      await redis("HSET", KEY, net, JSON.stringify(rec));
      return res.status(200).json(rec);
    }
    res.setHeader("Allow", "GET, POST");
    return res.status(405).end();
  } catch (e) {
    return res.status(500).json({ error: "Could not reach the slides database" });
  }
}
