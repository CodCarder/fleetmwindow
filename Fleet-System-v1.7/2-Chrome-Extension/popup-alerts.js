document.getElementById('openalerts').addEventListener('click', () => {
  chrome.tabs.create({ url: chrome.runtime.getURL('alerts.html') });
});
