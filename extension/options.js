const q = document.getElementById('q');
const saved = document.getElementById('saved');
chrome.storage.local.get('imgQuality').then(({ imgQuality }) => { q.value = String(imgQuality ?? 0.75); });
q.addEventListener('change', async () => {
  await chrome.storage.local.set({ imgQuality: Number(q.value) });
  saved.classList.add('on');
  setTimeout(() => saved.classList.remove('on'), 1200);
});
