import type { Notifier } from '../ports.js';
import type { Http } from './http.js';

/** Phone notifications through ntfy.sh. A topic is readable by anyone who knows it. */
export class Ntfy implements Notifier {
  constructor(private readonly http: Http) {}

  async send(topic: string, title: string, message: string, url?: string): Promise<void> {
    await this.http.text('https://ntfy.sh/', {
      service: 'ntfy',
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ topic, title, message, ...(url && { click: url }) }),
    });
  }
}
