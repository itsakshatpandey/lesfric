import { chromium } from 'playwright-core';
import type { PdfExporter } from '../ports.js';

/** Prints HTML with the installed browser, with scripts and the network off. */
export class ChromePdf implements PdfExporter {
  constructor(private readonly channel: string) {}

  async fromHtml(html: string): Promise<Uint8Array> {
    const browser = await chromium.launch({ channel: this.channel });
    try {
      const context = await browser.newContext({ javaScriptEnabled: false });
      await context.route('**/*', (route) => route.abort());
      const page = await context.newPage();
      await page.setContent(html, { waitUntil: 'load' });
      return await page.pdf({ preferCSSPageSize: true });
    } finally {
      await browser.close();
    }
  }
}
