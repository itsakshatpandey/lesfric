import { chromium } from 'playwright-core';
import type { PdfExporter } from '../ports/pdf-exporter.js';

/** Prints HTML with the installed browser, with scripts and the network off. */
export class ChromePdfExporter implements PdfExporter {
  constructor(private readonly channel: string) {}

  async fromHtml(html: string): Promise<Uint8Array> {
    const browser = await chromium.launch({ channel: this.channel });
    try {
      const context = await browser.newContext({ javaScriptEnabled: false });
      await context.route('**/*', (route) =>
        route.request().url().startsWith('data:') ? route.continue() : route.abort(),
      );
      const page = await context.newPage();
      await page.setContent(html, { waitUntil: 'load' });
      return await page.pdf({
        format: 'A4',
        margin: { top: '16mm', bottom: '18mm', left: '16mm', right: '16mm' },
      });
    } finally {
      await browser.close();
    }
  }
}
