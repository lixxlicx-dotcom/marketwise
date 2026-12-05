// API key diambil dari Environment Variable di Vercel. Jangan tulis key di sini.
const GITHUB = "https://lixxlicx-dotcom.github.io";
const hits = new Map();
// AI hanya mencari di situs ini. Tambah atau hapus sesuai kebutuhan.
const SOURCES = ["reuters.com", "apnews.com", "bloomberg.com", "cnbc.com", "coindesk.com", "theblock.co", "federalreserve.gov", "bls.gov", "sec.gov", "ecb.europa.eu", "bi.go.id", "ojk.go.id", "bappebti.go.id", "antaranews.com", "kontan.co.id", "bisnis.com", "cnbcindonesia.com"];
const cut = (v, n) => String(v || "").slice(0, n);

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
    const b = req.body || {};
    const image = typeof b.image === "string" && /^data:image\/jpeg;base64,/.test(b.image) && b.image.length < 3000000 ? b.image : null;
    const question = String(b.question || "").trim() || (image ? "Jelaskan gambar ini." : "");
    if (!question || question.length > 1000) return res.status(400).json({ error: "Pertanyaan 1-1000 huruf." });

    const history = (Array.isArray(b.history) ? b.history : []).slice(-6)
      .map(m => ({ role: m && m.role === "assistant" ? "assistant" : "user", content: cut(m && m.text, 1500) }));
    const content = [{ type: "input_text", text: question }];
    if (image) content.push({ type: "input_image", image_url: image });

    const r = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + process.env.OPENAI_API_KEY },
      body: JSON.stringify({
        model: process.env.MODEL || "gpt-6-luna",
        instructions: "Kamu MARKETWISE AI, asisten serba bisa dengan keahlian pasar kripto dan forex. Jawab dalam bahasa penanya, jelas dan tidak bertele-tele. Untuk pertanyaan tentang harga, berita, atau penyebab naik/turun, wajib cari di web dulu, sebutkan tanggal dan sumbernya, bedakan fakta dari dugaan, dan katakan jika penyebabnya tidak jelas. Format jawaban: kesimpulan singkat dulu, lalu paling banyak 3 poin penyebab, masing-masing dengan tanggal dan tautan sumber. Jangan mengarang sumber. Jika tidak menemukan sumber yang mendukung, katakan terus terang. Jika ada gambar grafik, jelaskan yang benar-benar terlihat. Boleh membahas skenario naik dan turun beserta risikonya, tetapi jangan menjanjikan keuntungan, jangan memberi kepastian arah, dan jangan menyuruh beli atau jual. Waktu sekarang: " + new Date().toISOString() + ". Data di layar pengguna: " + cut(b.context, 1500),
        tools: [{ type: "web_search", filters: { allowed_domains: SOURCES } }],
        input: [...history, { role: "user", content }],
        max_output_tokens: 3000
      })
    });
    const data = await r.json();
    if (!r.ok) return res.status(502).json({ error: "AI gagal (kode " + r.status + ")" });

    const sources = [];
    const answer = (data.output || []).flatMap(o => o.content || []).filter(c => c.type === "output_text").map(c => {
      let text = c.text;
      const marks = (c.annotations || []).filter(a => a.type === "url_citation").sort((x, y) => x.end_index - y.end_index).map(a => {
        let n = sources.findIndex(s => s.url === a.url);
        if (n < 0) n = sources.push({ url: a.url, title: a.title }) - 1;
        return [a.end_index, " [" + (n + 1) + "]"];
      });
      for (const [i, m] of marks.reverse()) text = text.slice(0, i) + m + text.slice(i);
      return text;
    }).join("\n");
    return answer ? res.status(200).json({ answer, sources }) : res.status(502).json({ error: "Jawaban kosong." });
  } catch (e) {
    return res.status(500).json({ error: "Server gagal." });
  }
};
module.exports.config = { maxDuration: 60 };
