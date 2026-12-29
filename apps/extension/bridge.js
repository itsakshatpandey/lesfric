// Runs only on lesfric. Takes the application pack the page offers and keeps it for the form.
window.addEventListener('message', (event) => {
  if (event.source !== window || event.origin !== location.origin) return;
  const data = event.data;
  if (data?.source !== 'lesfric' || data.type !== 'reach:pack') return;
  chrome.runtime.sendMessage({ type: 'put', pack: data.pack }, (reply) => {
    if (chrome.runtime.lastError || !reply?.ok) return;
    window.postMessage({ source: 'lesfric-ext', type: 'reach:ready' }, location.origin);
  });
});
