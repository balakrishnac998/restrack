import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import mammoth from 'mammoth';
import { AppError, ErrorCode } from '@/shared/errors';
import { normalizeWhitespace } from '@/shared/utils/text';
import { ResumeExtension, ResumeMime } from './resumeFormats';

GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const LINE_BREAK = '\n';
const PAGE_BREAK = '\n\n';

const tidyLines = (text: string): string =>
  text.split(LINE_BREAK).map(normalizeWhitespace).filter(Boolean).join(LINE_BREAK);

const pdfText = async (file: File): Promise<string> => {
  const loadingTask = getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  try {
    const document = await loadingTask.promise;
    const pages: string[] = [];
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const content = await (await document.getPage(pageNumber)).getTextContent();
      pages.push(
        tidyLines(
          content.items
            .map((item) => ('str' in item ? `${item.str}${item.hasEOL ? LINE_BREAK : ' '}` : ''))
            .join(''),
        ),
      );
    }
    return pages.join(PAGE_BREAK);
  } finally {
    await loadingTask.destroy();
  }
};

const docxText = async (file: File): Promise<string> =>
  tidyLines((await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value);

export const extractResumeText = async (file: File): Promise<string> => {
  const name = file.name.toLowerCase();
  if (file.type === ResumeMime.Pdf || name.endsWith(ResumeExtension.Pdf)) return pdfText(file);
  if (file.type === ResumeMime.Docx || name.endsWith(ResumeExtension.Docx)) return docxText(file);
  if (file.type === ResumeMime.Text || name.endsWith(ResumeExtension.Text)) return file.text();
  throw new AppError(ErrorCode.Validation, `Unsupported resume format: ${file.name}`);
};
