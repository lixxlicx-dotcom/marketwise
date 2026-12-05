// API key diambil dari Environment Variable di Vercel. Jangan tulis key di sini.
const GITHUB = "https://lixxlicx-dotcom.github.io";
const hits = new Map();

module.exports = async (req, res) => {
  const origin = req.headers.origin || "";
  if (origin !== GITHUB && origin !== "https://" + req.headers.host) return res.status(403).json({ error: "Ditolak" });
  res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Hanya POST" });

  const ip = req.headers["x-forwarded-for"] || "x", now = Date.now();
  const recent = (hits.get(ip) || []).filter(t => now - t < 60000);
  if (recent.length >= 5) return res.status(429).json({ error: "Tunggu 1 menit." });
  hits.set(ip, [...recent, now]);

  try {
    const question = String((req.body && req.body.question) || "").trim();
    if (!question || question.length > 500) return res.status(400).json({ error: "Pertanyaan 1-500 huruf." });
    const r = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + process.env.OPENAI_API_KEY },
      body: JSON.stringify({
        model: process.env.MODEL || "gpt-6-luna",
        instructions: "Kamu MARKETWISE AI, asisten belajar trading forex dan kripto. Jawab singkat dalam bahasa penanya. Jelaskan istilah, indikator, dan manajemen risiko. Jangan menyuruh beli atau jual, jangan menjanjikan keuntungan, dan katakan jika tidak tahu harga atau berita terbaru. Tolak topik di luar trading.",
        input: question,
        max_output_tokens: 1000
      })
    });
    const data = await r.json();
    if (!r.ok) return res.status(502).json({ error: "AI gagal (kode " + r.status + ")" });
    const answer = (data.output || []).flatMap(o => o.content || []).filter(c => c.type === "output_text").map(c => c.text).join("\n");
    return answer ? res.status(200).json({ answer }) : res.status(502).json({ error: "Jawaban kosong." });
  } catch (e) {
    return res.status(500).json({ error: "Server gagal." });
  }
};
