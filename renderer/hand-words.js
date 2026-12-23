// Word practice for the handwriting editor: each row is written one box per unit, and every unit appears twice
// so it gets 2 versions. Units: about 60 common English words, 125 common Thai words, 15 math and physics combos.
// ponytail: rows are word lists, not real sentences; real sentences would read nicer but are hard to keep balanced
export const SENTENCES = [
  ["ที่", "the", "ไม่", "ได้", "and", "การ", "dx", "เป็น", "of", "ใน", "มี", "to"],
  ["และ", "in", "ว่า", "จะ", "is", "ก็", "dt", "ให้", "that", "ของ", "คน", "it"],
  ["นี้", "for", "ไป", "มา", "you", "กับ", "dy", "แล้ว", "was", "อยู่", "ต้อง", "with"],
  ["ความ", "on", "ด้วย", "หรือ", "as", "จาก", "∂/∂t", "ทำ", "have", "เรา", "เขา", "be"],
  ["ผม", "at", "ฉัน", "คุณ", "by", "มาก", "∂/∂x", "ยัง", "this", "ถ้า", "แต่", "from"],
  ["ซึ่ง", "or", "โดย", "เพื่อ", "not", "เมื่อ", "x²", "อะไร", "but", "อย่าง", "เลย", "what"],
  ["ไหม", "all", "ครับ", "ค่ะ", "are", "นะ", "x³", "จึง", "were", "กัน", "ถึง", "we"],
  ["ตาม", "when", "เคย", "อีก", "there", "คือ", "Δv", "เอง", "can", "ทุก", "วัน", "an"],
  ["ปี", "your", "เวลา", "ใช้", "which", "รู้", "Δt", "ดู", "their", "คิด", "พูด", "said"],
  ["บอก", "if", "เห็น", "เรียน", "do", "งาน", "sinθ", "บ้าน", "will", "น้ำ", "ใจ", "each"],
  ["ดี", "about", "ใหม่", "เก่า", "how", "ใหญ่", "cosθ", "เล็ก", "up", "สูง", "ต่ำ", "out"],
  ["หนึ่ง", "them", "สอง", "สาม", "then", "ข้อ", "∫dx", "โจทย์", "she", "คำตอบ", "ตอบ", "many"],
  ["ถาม", "some", "หา", "ค่า", "so", "สมการ", "ℏω", "แรง", "these", "มวล", "ความเร็ว", "would"],
  ["พลังงาน", "other", "เวกเตอร์", "กราฟ", "into", "เส้น", "mc²", "จุด", "has", "มุม", "ด้าน", "more"],
  ["รูป", "her", "หน่วย", "เท่ากับ", "two", "บวก", "F=ma", "ลบ", "like", "คูณ", "หาร", "ส่วน"],
  ["ผล", "เพราะ", "ดังนั้น", "จริง", "ทั้ง", "แบบ", "วิธี", "ก่อน", "หลัง", "ระหว่าง", "ภายใน", "นอก"],
  ["ขึ้น", "ลง", "ออก", "เข้า", "จงหา", "กำหนด", "พิสูจน์"],
  ["มาก", "it", "ยัง", "ถ้า", "for", "แต่", "x²", "ซึ่ง", "you", "โดย", "เพื่อ", "was"],
  ["เมื่อ", "with", "อะไร", "อย่าง", "on", "เลย", "x³", "ไหม", "as", "ครับ", "ค่ะ", "have"],
  ["นะ", "be", "จึง", "กัน", "at", "ถึง", "Δv", "ตาม", "by", "เคย", "อีก", "this"],
  ["คือ", "from", "เอง", "ทุก", "or", "วัน", "Δt", "ปี", "not", "เวลา", "ใช้", "but"],
  ["รู้", "what", "ดู", "คิด", "all", "พูด", "sinθ", "บอก", "are", "เห็น", "เรียน", "were"],
  ["งาน", "we", "บ้าน", "น้ำ", "when", "ใจ", "cosθ", "ดี", "there", "ใหม่", "เก่า", "can"],
  ["ใหญ่", "an", "เล็ก", "สูง", "your", "ต่ำ", "∫dx", "หนึ่ง", "which", "สอง", "สาม", "their"],
  ["ข้อ", "said", "โจทย์", "คำตอบ", "if", "ตอบ", "ℏω", "ถาม", "do", "หา", "ค่า", "will"],
  ["สมการ", "each", "แรง", "มวล", "about", "ความเร็ว", "mc²", "พลังงาน", "how", "เวกเตอร์", "กราฟ", "up"],
  ["เส้น", "out", "จุด", "มุม", "them", "ด้าน", "F=ma", "รูป", "then", "หน่วย", "เท่ากับ", "she"],
  ["บวก", "many", "ลบ", "คูณ", "some", "หาร", "dx", "ส่วน", "so", "ผล", "เพราะ", "these"],
  ["ดังนั้น", "would", "จริง", "ทั้ง", "other", "แบบ", "dt", "วิธี", "into", "ก่อน", "หลัง", "has"],
  ["ระหว่าง", "more", "ภายใน", "นอก", "her", "ขึ้น", "dy", "ลง", "two", "ออก", "เข้า", "like"],
  ["จงหา", "the", "กำหนด", "พิสูจน์", "and", "ที่", "∂/∂t", "ไม่", "of", "ได้", "การ", "to"],
  ["เป็น", "in", "ใน", "มี", "is", "และ", "∂/∂x", "ว่า", "that", "จะ", "ก็", "ให้"],
  ["ของ", "คน", "นี้", "ไป", "มา", "กับ", "แล้ว", "อยู่", "ต้อง", "ความ", "ด้วย", "หรือ"],
  ["จาก", "ทำ", "เรา", "เขา", "ผม", "ฉัน", "คุณ"],
];
export const UNITS = [...new Set(SENTENCES.flat())];

// Blackbird only: the words most worth drawing for this user. A drawn word is used whole, so it carries their real joins
// and flow; the best ones to draw are those their PDFs use most, longer ones first (more joins). Skips drawn words,
// words with no letters and math notation (x_i, x^2 are drawn from letters). texts = strings -> up to n words
export function suggestWords(texts, drawn, n = 12) {
  const seg = new Intl.Segmenter('th', { granularity: 'word' }), count = new Map(), len = w => [...w].length;
  for (const t of texts) for (const { segment: w, isWordLike } of seg.segment(t)) {
    if (isWordLike && len(w) >= 2 && len(w) <= 16 && /\p{L}/u.test(w) && !/[_^]/.test(w) && !drawn[w]?.length) count.set(w, (count.get(w) || 0) + 1);
  }
  const score = ([w, c]) => c * Math.min(len(w) - 1, 5);
  return [...count].sort((a, b) => score(b) - score(a) || (a[0] < b[0] ? -1 : 1)).slice(0, n).map(([w]) => w);
}
