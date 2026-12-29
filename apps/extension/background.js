// Holds one application pack in memory for two hours. Nothing is written to disk.
const LIFE = 2 * 60 * 60 * 1000;

/** Hosts that are two names for one application site. */
const site = (host) =>
  host
    .replace(/^boards\.greenhouse\.io$/, 'job-boards.greenhouse.io')
    .replace(/^account\.amazon\.jobs$/, 'www.amazon.jobs');

const hostOf = (url) => {
  try {
    return site(new URL(url).host);
  } catch {
    return '';
  }
};

async function stored() {
  const { pack } = await chrome.storage.session.get('pack');
  if (pack && Date.now() - pack.at > LIFE) {
    await chrome.storage.session.remove('pack');
    return null;
  }
  return pack ?? null;
}

async function handle(message, sender) {
  if (message.type === 'put') {
    const pack = message.pack;
    // The way back must lead to the lesfric page that sent it.
    if (!pack?.applyUrl || new URL(pack.returnUrl).origin !== new URL(sender.url).origin) {
      return { ok: false };
    }
    await chrome.storage.session.set({ pack: { ...pack, at: Date.now() } });
    return { ok: true };
  }
  const pack = await stored();
  if (!pack) return { pack: null };
  if (message.type === 'get') {
    // A form can sit in a frame on the company's own careers page.
    const hosts = [hostOf(sender.url), message.parent ? hostOf(message.parent) : ''];
    return { pack: hosts.includes(hostOf(pack.applyUrl)) ? pack : null };
  }
  if (message.type === 'done') {
    const back = new URL(pack.returnUrl);
    back.searchParams.set('applied', '1');
    await chrome.tabs.create({ url: back.href });
    return { ok: true };
  }
  return { ok: false };
}

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  handle(message, sender).then(reply, () => reply({ ok: false, pack: null }));
  return true;
});
