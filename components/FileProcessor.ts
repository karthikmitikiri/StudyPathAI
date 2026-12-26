const PDF_WORKER_SRC =
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.4.120/pdf.worker.min.js';

export const extractTextFromFile = async (file: File): Promise<string> => {
  const extension = file.name.split('.').pop()?.toLowerCase() ?? '';

  if (extension === 'pdf') {
    // @ts-ignore - pdf.js is loaded from a CDN in index.html
    const pdfjsLib = window.pdfjsLib;
    if (!pdfjsLib) {
      throw new Error('PDF reader is unavailable. Check your internet connection and reload.');
    }
    if (!pdfjsLib.GlobalWorkerOptions.workerSrc) {
      pdfjsLib.GlobalWorkerOptions.workerSrc = PDF_WORKER_SRC;
    }
    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    let text = '';
    for (let i = 1; i <= pdf.numPages; i += 1) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      text += content.items.map((item: any) => item.str).join(' ') + '\n';
    }
    return text.trim();
  }

  if (extension === 'docx') {
    // @ts-ignore - mammoth is loaded from a CDN in index.html
    const mammoth = window.mammoth;
    if (!mammoth) {
      throw new Error('DOCX reader is unavailable. Check your internet connection and reload.');
    }
    const arrayBuffer = await file.arrayBuffer();
    const result = await mammoth.extractRawText({ arrayBuffer });
    return (result.value || '').trim();
  }

  if (extension === 'txt' || extension === 'md' || extension === 'text') {
    return (await file.text()).trim();
  }

  throw new Error('Unsupported file type. Please upload a PDF, DOCX, or TXT file.');
};
