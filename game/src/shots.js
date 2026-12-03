// Screenshot scenes: ?shot=start|play|end&seed=1 renders a deterministic
// frame (no input, fixed sim steps) for the dossier screenshots.
export function shotFromUrl() {
  const q = new URLSearchParams(location.search);
  return q.get('shot');
}
