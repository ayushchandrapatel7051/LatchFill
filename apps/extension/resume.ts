import type * as Reader from 'pdfjs-dist';
import type { Line } from '../../packages/profiles/resume';

export const maxResume = 5 * 1024 * 1024;
const maxPages = 8, maxText = 60_000, maxTime = 20_000;

type Piece = { str: string; transform: number[]; width: number };

/** Joins the positioned pieces of a page into lines. A wide gap becomes a tab. */
function toLines(pieces: Piece[]): Line[] {
  const lines: Line[] = [];
  let now: Line | undefined;
  let end = 0, base = 0;
  for (const { str, transform, width } of pieces) {
    const [, slant = 0, , , x = 0, y = 0] = transform;
    const size = Math.hypot(transform[2] ?? 0, transform[3] ?? 0);
    if (!str.trim() || slant || size < 1) continue;
    if (now && Math.abs(y - base) < size * 0.4 && x > end - size) {
      const gap = x - end;
      now.text += (gap > size * 0.9 ? '\t' : gap > size * 0.12 ? ' ' : '') + str;
      now.size = Math.max(now.size, size);
    } else {
      now = { text: str, x, size };
      base = y;
      lines.push(now);
    }
    end = x + width;
  }
  return lines;
}

/**
 * Reads the text and links of a PDF in a worker of its own. The file never
 * leaves the device and is not stored. Throws a message meant for the user.
 */
export async function readPdf(file: File, signal: AbortSignal): Promise<{ lines: Line[]; urls: string[] }> {
  if (file.size > maxResume) throw Error('Choose a PDF smaller than 5 MB.');
  const data = new Uint8Array(await file.arrayBuffer());
  if (!new TextDecoder('latin1').decode(data.subarray(0, 1024)).includes('%PDF-')) throw Error('This file is not a PDF.');
  const { getDocument, PDFWorker }: typeof Reader =
    await import(/* @vite-ignore */ chrome.runtime.getURL('pdf/reader.mjs'));
  signal.throwIfAborted();
  const port = new Worker(chrome.runtime.getURL('pdf/worker.mjs'), { type: 'module' });
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const stopped = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(Error('This PDF took too long to read.')), maxTime);
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
      port.addEventListener('error', () => reject(Error('This PDF could not be read.')), { once: true });
    });
    return await Promise.race([stopped, read()]);
  } catch (error) {
    const name = error instanceof Error ? error.name : '';
    if (name === 'PasswordException') throw Error('This PDF needs a password. Save a copy without one and try again.');
    if (name === 'Error' || name === 'AbortError') throw error;
    throw Error('This PDF could not be read.');
  } finally {
    clearTimeout(timer);
    port.terminate();
  }

  async function read() {
    // Text only: no fonts, images, forms, scripts or WebAssembly.
    const pdf = await getDocument({
      data, worker: PDFWorker.create({ port }), verbosity: 0, useWasm: false, useWorkerFetch: false,
      useSystemFonts: false, disableFontFace: true, enableXfa: false, maxImageSize: 0,
    }).promise;
    const lines: Line[] = [];
    const urls = new Set<string>();
    for (let n = 1; n <= Math.min(pdf.numPages, maxPages); n++) {
      const page = await pdf.getPage(n);
      const { items } = await page.getTextContent();
      lines.push(...toLines(items.filter(item => 'str' in item)));
      for (const link of await page.getAnnotations()) {
        if (link.subtype === 'Link' && typeof link.url === 'string' && link.url.length <= 256) urls.add(link.url);
      }
      if (lines.reduce((sum, line) => sum + line.text.length, 0) > maxText) break;
    }
    if (!lines.length) throw Error('No readable text was found. This PDF may be a scan or a picture.');
    return { lines, urls: [...urls].slice(0, 100) };
  }
}
