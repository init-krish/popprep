// Reads a PDF or text resume in the browser. The file itself is never uploaded.
const Resume = (() => {
  const LIB = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build';
  const MAX_CHARS = 8000;

  async function pdfText(file) {
    const pdfjs = await import(`${LIB}/pdf.min.mjs`);
    pdfjs.GlobalWorkerOptions.workerSrc = `${LIB}/pdf.worker.min.mjs`;
    const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
    try {
      const doc = await task.promise;
      const pages = [];
      for (let n = 1; n <= Math.min(doc.numPages, 5); n++) {
        const content = await (await doc.getPage(n)).getTextContent();
        pages.push(content.items.map(i => i.str + (i.hasEOL ? '\n' : ' ')).join(''));
      }
      return { text: pages.join('\n\n'), pages: doc.numPages };
    } finally { task.destroy(); }
  }

  async function read(file) {
    if (!file) throw new Error('No file chosen.');
    if (file.size > 5 * 1024 * 1024) throw new Error('That file is over 5 MB. Try a smaller one.');
    const isPdf = /\.pdf$/i.test(file.name) || file.type === 'application/pdf';
    const isText = /\.(txt|md)$/i.test(file.name) || file.type.startsWith('text/');
    if (!isPdf && !isText) throw new Error('Please use a PDF or a .txt file.');
    let result;
    try { result = isPdf ? await pdfText(file) : { text: await file.text(), pages: 0 }; }
    catch (e) {
      throw new Error(e.name === 'PasswordException' ? 'That PDF is password protected.' : 'I could not read that file. Try another copy, or paste the text.');
    }
    const text = result.text.replace(/\u0000/g, '').replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    if (text.length < 40) throw new Error('No text found. A scanned or photo PDF will not work, so paste the text instead.');
    return { text: text.slice(0, MAX_CHARS), pages: result.pages, trimmed: text.length > MAX_CHARS };
  }
  return { read };
})();
