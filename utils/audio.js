// Helpers for voices that only accept short text.
function splitSpeech(text, max) {
  const pieces = [];
  let current = '';
  for (const word of String(text).replace(/\s+/g, ' ').trim().split(' ')) {
    const next = current ? `${current} ${word}` : word;
    if (next.length > max && current) {
      // prefer to break after the last sentence or comma
      const cutAt = Math.max(...['. ', '? ', '! ', ', '].map(m => current.lastIndexOf(m)));
      if (cutAt > max / 2) { pieces.push(current.slice(0, cutAt + 1)); current = `${current.slice(cutAt + 2)} ${word}`; }
      else { pieces.push(current); current = word; }
    } else current = next;
  }
  if (current) pieces.push(current.slice(0, max));
  return pieces;
}

function dataChunk(wav) {
  let at = 12;
  while (at + 8 <= wav.length) {
    const id = wav.toString('ascii', at, at + 4), size = wav.readUInt32LE(at + 4);
    if (id === 'data') return { head: wav.subarray(0, at + 8), data: wav.subarray(at + 8, Math.min(wav.length, at + 8 + size)) };
    at += 8 + size + (size % 2);
  }
  throw new Error('Unreadable audio');
}

function joinWav(wavs) {
  const parts = wavs.map(dataChunk);
  const data = Buffer.concat(parts.map(p => p.data));
  const head = Buffer.from(parts[0].head);
  head.writeUInt32LE(head.length - 8 + data.length, 4);
  head.writeUInt32LE(data.length, head.length - 4);
  return Buffer.concat([head, data]);
}

module.exports = { splitSpeech, joinWav };
