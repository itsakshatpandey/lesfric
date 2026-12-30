// Fills empty fields of an application form. It never clicks submit, next or apply,
// never ticks a box, and never overwrites what is already there.
(() => {
  const SENSITIVE =
    /salary|compensation|\bctc\b|notice|visa|sponsor|authori[sz]|relocat|gender|\brace\b|ethnic|religio|caste|disab|veteran|\bage\b|date of birth|\bdob\b|criminal|convict|relative|how did you hear|agree|consent|certify|acknowledge/i;
  const SKIPPED = [
    'hidden',
    'password',
    'submit',
    'button',
    'reset',
    'image',
    'search',
    'checkbox',
  ];
  const FILLED = '2px solid #8a8a8a';
  const NEEDS = '2px dashed #6b6b6b';

  const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
  const tidy = (text) =>
    (text ?? '')
      .replace(/[*✱]|\(required\)|\(optional\)/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  const same = (a, b) => tidy(a).toLowerCase() === tidy(b).toLowerCase();

  /** Equal, or sharing at least 80% of their words. */
  function sameQuestion(a, b) {
    const words = (t) => new Set(t.toLowerCase().match(/[a-z0-9]+/g) ?? []);
    const x = words(a);
    const y = words(b);
    if (!x.size || !y.size) return false;
    const shared = [...x].filter((w) => y.has(w)).length;
    return shared / Math.max(x.size, y.size) >= 0.8;
  }

  const visible = (el) =>
    el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';

  /** The question a field, or a group of radios, belongs to: the closest text above it. */
  function around(el) {
    let node = el.parentElement;
    for (let up = 0; node && up < 5; up++, node = node.parentElement) {
      const found = node.querySelector('legend, label, .application-label, [class*="label" i]');
      if (
        found &&
        !found.contains(el) &&
        !found.querySelector('input') &&
        tidy(found.textContent)
      ) {
        return found.textContent;
      }
    }
    return '';
  }

  const ownLabel = (el) => (el.labels?.length ? el.labels[0].textContent : '');

  function labelOf(el) {
    const by = el.getAttribute('aria-labelledby');
    const named = by
      ?.split(' ')
      .map((id) => document.getElementById(id)?.textContent ?? '')
      .join(' ');
    return tidy(
      ownLabel(el) || tidy(named) || el.getAttribute('aria-label') || around(el) || el.placeholder,
    );
  }

  const required = (el) =>
    el.required ||
    el.getAttribute('aria-required') === 'true' ||
    /[*✱]|required/i.test(ownLabel(el) || around(el));

  /** Facts that fields ask for by a well-known name. */
  function known(pack, el, label) {
    const c = pack.contact;
    const school = pack.education?.[0];
    const link = (rx) => c.links.find((l) => rx.test(`${l.label} ${l.url}`))?.url;
    const full = `${c.firstName} ${c.lastName}`.trim();
    const byName = {
      first_name: c.firstName,
      last_name: c.lastName,
      email: c.email,
      phone: c.phone,
      name: full,
      _systemfield_name: full,
      _systemfield_email: c.email,
      'urls[LinkedIn]': link(/linkedin/i),
      'urls[GitHub]': link(/github/i),
      'urls[Portfolio]': link(/portfolio|website/i),
    };
    const direct = byName[el.name] || byName[el.id];
    if (direct) return direct;
    const byLabel = [
      [/^(legal )?(first|given) name$/i, c.firstName],
      [/^(legal )?(last|family) name$|^surname$/i, c.lastName],
      [/^(full |your )?name$/i, full],
      [/^e-?mail( address)?$/i, c.email],
      [/^(mobile |contact )?(phone|mobile)( number)?$/i, c.phone],
      [/^linkedin( (profile|url|link))*$/i, link(/linkedin/i)],
      [/^github( (profile|url|link))*$/i, link(/github/i)],
      [/^(website|portfolio)( (url|link))?$/i, link(/portfolio|website/i)],
      [/^(current )?(city|location)( \(city\))?$/i, c.city],
      [/^(school|university|college)( name)?$/i, school?.school],
      [/^degree$/i, school?.degree],
    ];
    return byLabel.find(([rx]) => rx.test(label))?.[1];
  }

  function answerFor(pack, el, label) {
    const own = pack.answers.find((a) => a.field && (a.field === el.name || a.field === el.id));
    if (own) return own.answer;
    // A question about pay, permission or identity only takes an answer given for that question.
    if (!SENSITIVE.test(label)) {
      const fact = known(pack, el, label);
      if (fact) return fact;
    }
    return pack.answers.find((a) => sameQuestion(a.question, label))?.answer;
  }

  function setText(el, value) {
    const kind = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement : HTMLInputElement;
    Object.getOwnPropertyDescriptor(kind.prototype, 'value').set.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  const isCombo = (el) =>
    el.getAttribute('role') === 'combobox' || el.classList.contains('select__input');
  const chosen = (el) =>
    el.closest('.select__control')?.querySelector('.select__single-value, .select__multi-value');

  async function pick(el, value) {
    el.focus();
    setText(el, value);
    for (let waited = 0; waited < 1500; waited += 100) {
      await sleep(100);
      const list = document.getElementById(
        el.getAttribute('aria-controls') || el.getAttribute('aria-owns') || '',
      );
      const option = [...(list ?? document).querySelectorAll('[role="option"]')].find(
        (o) => visible(o) && same(o.textContent, value),
      );
      if (option) {
        for (const type of ['mousedown', 'mouseup', 'click']) {
          option.dispatchEvent(new MouseEvent(type, { bubbles: true }));
        }
        return true;
      }
    }
    setText(el, '');
    el.blur();
    return false;
  }

  const isResume = (el) => {
    const about = `${el.name} ${el.id} ${labelOf(el)} ${around(el)}`;
    return (
      /resume|résumé|\bcv\b|_cv/i.test(about) &&
      !/cover/i.test(`${el.name} ${el.id} ${labelOf(el)}`)
    );
  };

  function attach(el, pdf) {
    const bytes = Uint8Array.from(atob(pdf.base64), (c) => c.charCodeAt(0));
    const box = new DataTransfer();
    box.items.add(new File([bytes], pdf.name, { type: 'application/pdf' }));
    el.files = box.files;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  /** A file input is usually hidden behind a button, so the outline goes on what can be seen. */
  const outline = (el, style) => {
    let target = el.closest('.select__control') ?? el;
    while (target.parentElement && (!visible(target) || target.offsetWidth < 20)) {
      target = target.parentElement;
    }
    // Important, because these sites' stylesheets switch outlines off on their own controls.
    target.style.setProperty('outline', style, 'important');
    // Drawn inside a drop-down, whose wrapper cuts off anything outside it.
    const inside = target.classList.contains('select__control');
    target.style.setProperty('outline-offset', inside ? '-3px' : '2px', 'important');
  };

  async function fill(pack) {
    let filled = 0;
    const marked = [];
    const done = (el) => {
      filled++;
      outline(el, FILLED);
    };
    const left = (el) => {
      if (!required(el)) return;
      marked.push(el);
      outline(el, NEEDS);
    };

    // The file goes first: some forms read it and fill fields themselves.
    const file = [...document.querySelectorAll('input[type="file"]')].find(
      (el) => !el.disabled && isResume(el),
    );
    if (file && pack.pdf && !file.files.length) {
      attach(file, pack.pdf);
      done(file);
      await sleep(2500);
    } else if (file && !file.files.length) {
      left(file);
    }

    const radios = new Map();
    for (const el of document.querySelectorAll('input, textarea, select')) {
      if (el.disabled || el.readOnly || el.type === 'file') continue;
      if (el.type === 'checkbox') {
        if (!el.checked && el.required && visible(el)) left(el);
        continue;
      }
      if (el.type === 'radio') {
        const group = radios.get(el.name) ?? [];
        radios.set(el.name, [...group, el]);
        continue;
      }
      if (SKIPPED.includes(el.type) || !visible(el) || el.getAttribute('aria-hidden') === 'true') {
        continue;
      }
      const label = labelOf(el);
      if (el instanceof HTMLSelectElement) {
        if (el.value && el.selectedIndex > 0) continue;
        const answer = answerFor(pack, el, label);
        const option = answer && [...el.options].find((o) => o.value && same(o.text, answer));
        if (option) {
          el.value = option.value;
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
          done(el);
        } else left(el);
        continue;
      }
      if (el.value || (isCombo(el) && chosen(el))) continue;
      const answer = answerFor(pack, el, label);
      if (!answer) left(el);
      else if (isCombo(el)) {
        if (await pick(el, answer)) done(el);
        else left(el);
      } else {
        setText(el, answer);
        el.dispatchEvent(new FocusEvent('blur'));
        el.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
        if (el.value) done(el);
        else left(el);
      }
    }

    for (const group of radios.values()) {
      if (group.some((r) => r.checked)) continue;
      const question =
        tidy(group[0].closest('fieldset')?.querySelector('legend')?.textContent) ||
        tidy(around(group[0].closest('ul, fieldset') ?? group[0]));
      const answer = answerFor(pack, group[0], question);
      const option = answer && group.find((r) => same(ownLabel(r) || r.value, answer));
      if (option) {
        option.click();
        done(option.parentElement);
      } else if (required(group[0])) {
        marked.push(group[0].parentElement);
        outline(group[0].parentElement, NEEDS);
      }
    }
    // A form can set one field from another, such as the country from the phone number.
    await sleep(500);
    const need = marked.filter((el) => {
      if (!isCombo(el) || !chosen(el)) return true;
      outline(el, '');
      return false;
    }).length;
    return { filled, need };
  }

  const hasForm = () =>
    !!document.querySelector('input[type="file"]') ||
    [...document.querySelectorAll('input:not([type="hidden"]), textarea')].filter(visible).length >=
      3;

  let closed = false;

  function panel(pack) {
    const host = document.createElement('div');
    host.id = 'lesfric-reach';
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `
      <style>
        div { position: fixed; right: 16px; bottom: 16px; z-index: 2147483647; width: 260px;
          padding: 14px; border-radius: 16px; background: #141414; color: #f5f5f5;
          box-shadow: 0 8px 30px rgba(0,0,0,.35); font: 13px/1.45 system-ui, sans-serif; }
        b { display: block; padding-right: 24px; }
        p { margin: 6px 0 10px; color: #bdbdbd; }
        button { font: inherit; cursor: pointer; border-radius: 999px; padding: 6px 14px;
          border: 1px solid #555; background: transparent; color: #f5f5f5; margin: 0 6px 0 0; }
        button.main { background: #f5f5f5; border-color: #f5f5f5; color: #141414; }
        button.close { position: absolute; top: 8px; right: 4px; border: none; }
        button:disabled { opacity: .5; cursor: default; }
      </style>
      <div>
        <b></b>
        <p role="status">Check every field before you submit. Reach never submits.</p>
        <button class="main" data-act="fill">Fill</button>
        <button data-act="done">I submitted it</button>
        <button class="close" data-act="close" aria-label="Close">×</button>
      </div>`;
    // Text from the pack is only ever set as text.
    root.querySelector('b').textContent = `${pack.title} · ${pack.company}`;
    const say = (text) => {
      root.querySelector('p').textContent = text;
    };
    root.addEventListener('click', async (event) => {
      const button = event.target.closest('button');
      if (!button) return;
      if (button.dataset.act === 'close') {
        closed = true;
        host.remove();
      }
      if (button.dataset.act === 'done') chrome.runtime.sendMessage({ type: 'done' });
      if (button.dataset.act === 'fill') {
        button.disabled = true;
        say('Filling…');
        try {
          const { filled, need } = await fill(pack);
          say(`Filled ${filled}. ${need} need${need === 1 ? 's' : ''} you.`);
        } catch (err) {
          say(`Couldn't fill this form: ${err.message}`);
        }
        button.disabled = false;
      }
    });
    document.documentElement.append(host);
    return host;
  }

  // The Android app runs this file inside its own browser, with the pack in hand and no panel.
  if (typeof lesfricPack !== 'undefined') {
    fill(lesfricPack).then(
      (result) => (window.lesfricResult = result),
      (err) => (window.lesfricResult = { error: err.message }),
    );
    return;
  }

  // Forms often appear after the page has loaded, and some pages rebuild themselves once they
  // have, which would take the panel with them. So wait a little, and keep watching.
  let host = null;
  async function look() {
    if (host) {
      // Put back a panel the page removed. Closing it is remembered in `closed`.
      if (!host.isConnected && !closed) document.documentElement.append(host);
      return;
    }
    if (!hasForm()) return;
    const parent = window === window.top ? null : document.referrer;
    const reply = await chrome.runtime.sendMessage({ type: 'get', parent });
    if (!host && reply?.pack) host = panel(reply.pack);
  }
  const watch = () => {
    const timer = setInterval(() => {
      // This fails for good once the extension is reloaded.
      look().catch(() => clearInterval(timer));
    }, 1000);
  };
  if (document.readyState === 'complete') setTimeout(watch, 500);
  else window.addEventListener('load', () => setTimeout(watch, 500), { once: true });
})();
