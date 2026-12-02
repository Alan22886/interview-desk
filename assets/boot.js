try {
  const theme = localStorage.getItem('interview-desk-theme');
  if (['light', 'dark', 'stealth'].includes(theme)) document.documentElement.dataset.theme = theme;
} catch {}
