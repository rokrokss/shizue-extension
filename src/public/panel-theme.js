// Classic, parser-blocking script: apply the last panel theme before React/CSS
// loads. Keep it external because extension CSP does not allow inline scripts.
(() => {
  const cacheKey = 'shizue.panel.theme';
  const darkSystem = matchMedia('(prefers-color-scheme: dark)');
  // Anything else, as when the user never picked, is "system": go with the computer.
  const known = (value) => (value === 'dark' || value === 'light' ? value : 'system');
  let choice;
  const draw = () => {
    const look = choice === 'system' ? (darkSystem.matches ? 'dark' : 'light') : choice;
    const root = document.documentElement;
    root.style.colorScheme = look;
    root.setAttribute('data-sz-look', look);
  };
  const apply = (theme) => {
    choice = known(theme);
    draw();
    try { localStorage.setItem(cacheKey, choice); } catch { /* Storage can be unavailable. */ }
  };

  let cached;
  try { cached = localStorage.getItem(cacheKey); } catch { /* Go with the computer until storage answers. */ }
  apply(cached);
  darkSystem.addEventListener('change', draw);

  let revision = 0;
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !changes.THEME) return;
    revision++;
    apply(changes.THEME.newValue);
  });
  const initialRevision = revision;
  chrome.storage.local.get('THEME').then((stored) => {
    if (revision === initialRevision) apply(stored.THEME);
  }).catch(() => { /* Keep the cached background if the storage read fails. */ });
})();
