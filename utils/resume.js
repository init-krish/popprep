// Pick the part of the resume that shares the most words with the current topic.
// PDF text often has no blank lines, so it is cut into blocks of about 600 characters.
function pickExcerpt(about, topic) {
  const lines = String(about || '').split('\n').map(l => l.trim()).filter(Boolean);
  const chunks = [];
  for (const line of lines) {
    const last = chunks.length - 1;
    if (last >= 0 && chunks[last].length + line.length < 600) chunks[last] += ` ${line}`;
    else chunks.push(line);
  }
  if (!chunks.length) return '';
  const words = new Set(String(topic || '').toLowerCase().match(/[a-z0-9+#]{3,}/g) || []);
  const score = c => (c.toLowerCase().match(/[a-z0-9+#]{3,}/g) || []).filter(w => words.has(w)).length;
  return chunks.reduce((best, c) => score(c) > score(best) ? c : best, chunks[0]).slice(0, 900);
}
module.exports = { pickExcerpt };
