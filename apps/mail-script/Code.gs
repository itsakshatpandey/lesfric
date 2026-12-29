// Sends job-related mail from the last two days to your lesfric, so Reach can suggest
// status changes and pick up LinkedIn job alerts. It only reads mail; it changes nothing.

const QUERY = [
  'newer_than:2d',
  '{',
  'from:jobalerts-noreply@linkedin.com from:jobs-noreply@linkedin.com',
  'from:naukri.com from:indeed.com',
  'from:greenhouse.io from:greenhouse-mail.io from:lever.co from:ashbyhq.com',
  'from:myworkday.com from:hackerrank.com from:codesignal.com',
  'subject:application subject:interview subject:assessment',
  '}',
].join(' ');

const BATCH = 20;
const REMEMBERED = 300;

/** Run this once by hand: it asks for permission and sets up the hourly run. */
function setup() {
  ScriptApp.getProjectTriggers().forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('send').timeBased().everyHours(1).create();
  send();
}

function send() {
  const props = PropertiesService.getScriptProperties();
  const url = props.getProperty('REACH_URL');
  const key = props.getProperty('REACH_KEY');
  if (!url || !key) throw new Error('Set REACH_URL and REACH_KEY under Script Properties');
  if (!url.startsWith('https://')) throw new Error('REACH_URL must start with https://');

  let sent = JSON.parse(props.getProperty('SENT') || '[]');
  const seen = new Set(sent);
  const messages = [];
  const cutoff = Date.now() - 2 * 24 * 60 * 60 * 1000;
  GmailApp.search(QUERY, 0, 100).forEach((thread) => {
    thread.getMessages().forEach((m) => {
      const id = m.getId();
      if (seen.has(id) || m.getDate().getTime() < cutoff) return;
      messages.push({
        id: id,
        from: m.getFrom().slice(0, 300),
        subject: m.getSubject().slice(0, 500),
        at: m.getDate().toISOString(),
        text: m.getPlainBody().slice(0, 12000),
      });
    });
  });

  for (let i = 0; i < messages.length; i += BATCH) {
    const batch = messages.slice(i, i + BATCH);
    const reply = UrlFetchApp.fetch(url.replace(/\/+$/, '') + '/api/v1/reach/mail', {
      method: 'post',
      contentType: 'application/json',
      headers: { 'x-reach-key': key },
      payload: JSON.stringify({ messages: batch }),
      followRedirects: false,
      muteHttpExceptions: true,
    });
    const status = reply.getResponseCode();
    if (status >= 300) throw new Error('lesfric answered ' + status);
    // Remembered batch by batch, so a later failure doesn't send these again.
    sent = sent.concat(batch.map((m) => m.id)).slice(-REMEMBERED);
    props.setProperty('SENT', JSON.stringify(sent));
  }
}
