let timer: ReturnType<typeof setTimeout> | undefined;

/**
 * VS Code webviews sometimes keep a ghost of an old frame after a big layout
 * change or when a hidden view is shown again. Promoting the root element for
 * two frames makes Chromium paint the whole view again.
 */
export function forceRepaint() {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (timer) {
    clearTimeout(timer);
  }
  root.classList.remove("aiv-repaint");
  // Read the layout so the next class change starts a new style pass.
  void root.offsetWidth;
  root.classList.add("aiv-repaint");
  timer = setTimeout(() => {
    root.classList.remove("aiv-repaint");
    timer = undefined;
  }, 150);
}
