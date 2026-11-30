declare module 'pdf-parse/lib/pdf-parse.js' {
  interface PdfTextContent {
    items: unknown[];
  }

  interface PdfPage {
    getTextContent(): Promise<PdfTextContent>;
  }

  interface PdfParseOptions {
    pagerender?: (page: PdfPage) => Promise<string>;
    max?: number;
  }

  interface PdfParseResult {
    numpages: number;
    text: string;
  }

  function pdfParse(data: Buffer, options?: PdfParseOptions): Promise<PdfParseResult>;
  export default pdfParse;
}
