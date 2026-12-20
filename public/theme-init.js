// Applies the saved light/dark theme before first paint. Kept as a file, not
// inline, so the Content-Security-Policy needs no inline-script exception.
try {
  var t = localStorage.getItem('glilot-theme');
  if (t === 'dark' || (!t && window.matchMedia('(prefers-color-scheme: dark)').matches)) document.documentElement.classList.add('dark');
} catch (e) {}
