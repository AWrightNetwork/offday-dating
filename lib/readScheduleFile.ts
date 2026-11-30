'use client';
import { itemsToLines, type TextItem } from './pdfLines';

const MAX_BYTES = 15 * 1024 * 1024;

/** Reads a schedule file in the browser and returns its text. Nothing is uploaded. */
export async function readScheduleFile(file: File): Promise<string> {
  if (file.size > MAX_BYTES) throw new Error('That file is over 15 MB.');
  const name = file.name.toLowerCase();
  if (file.type === 'application/pdf' || name.endsWith('.pdf')) {
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
    const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }).promise;
    const lines: string[] = [];
    for (let i = 1; i <= Math.min(doc.numPages, 60); i++) {
      const content = await (await doc.getPage(i)).getTextContent();
      lines.push(...itemsToLines(content.items as TextItem[]));
    }
    await doc.destroy();
    if (!lines.join('').trim()) throw new Error('This PDF has no readable text (it may be a scanned image). Try copying the text instead.');
    return lines.join('\n');
  }
  if (/\.(txt|csv|tsv|md)$/.test(name) || file.type.startsWith('text/')) {
    return (await file.text()).replace(/[,\t]/g, '   ');
  }
  throw new Error('Upload a PDF, .txt or .csv file. For Excel or Word, save as PDF first.');
}
