export interface PdfExporter {
  fromHtml(html: string): Promise<Uint8Array>;
}
