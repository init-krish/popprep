const { pipeline } = require('@xenova/transformers');

let embedder = null;

async function initModel() {
  if (!embedder) {
    console.log('⏳ Loading local semantic embedding model...');
    embedder = await pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2');
    console.log('✅ Semantic model loaded!');
  }
}

async function getEmbedding(text) {
  if (!embedder) await initModel();
  // Generate normalized mean-pooled embeddings
  const output = await embedder(text, { pooling: 'mean', normalize: true });
  return Array.from(output.data);
}

function cosineSimilarity(vecA, vecB) {
  let dotProduct = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < vecA.length; i++) {
    dotProduct += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

function chunkText(text) {
  if (!text) return [];
  // Split by double newlines for paragraphs, or bullet points
  const chunks = text.split(/\n\s*\n/).map(c => c.trim()).filter(c => c.length > 20);
  return chunks.length ? chunks : [text.trim()];
}

module.exports = {
  initModel,
  getEmbedding,
  cosineSimilarity,
  chunkText
};
