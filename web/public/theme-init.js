// Runs before the page paints, so a pinned Light or Dark theme does not flash the other one first.
// (A separate file, not inline, because the Content-Security-Policy allows scripts from this site only.)
try {
  var t = localStorage.getItem("alfred.theme");
  if (t === "light" || t === "dark") document.documentElement.dataset.theme = t;
} catch (e) {
  /* storage blocked: follow the system */
}
