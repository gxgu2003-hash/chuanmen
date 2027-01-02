// How often the 3D picture is drawn, so that a phone stays cool and nothing stutters (main.js, plaza.js, setup.js). As fast as the screen allows while somebody
// touches, walks or flies; about 30 times a second when only the little things move; a few times under a window that covers the room. The shadows are
// drawn less often than the picture, they are half of the work. Too slow all the same: fewer pixels, step by step, and this visit remembers it.
const KEY = 'cm-pace', BUSY = 10, CALM = 31, COVERED = 120, SLOW = 24; // ms between two pictures; the last one: slower than that is too slow
export function createPace(renderer, { resize = () => {} } = {}) {
  const most = Math.min(devicePixelRatio || 1, 2), least = Math.min(most, 1.2); let ratio = most, drawn = 0, shade = -1e9, touched = -1e9, sum = 0, n = 0, wasBusy = false;
  try { const was = +sessionStorage.getItem(KEY); if (was >= least && was < most) ratio = was; } catch { /* private window */ }
  renderer.setPixelRatio(ratio); renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;
  const touch = () => { touched = performance.now(); };
  for (const e of ['pointerdown', 'pointermove', 'wheel', 'keydown', 'touchmove']) addEventListener(e, touch, { passive: true, capture: true });
  function watch(ms) { // only what was drawn at full speed tells how fast this device is
    if (ms > 250 || ratio <= least) return; sum += ms; if (++n < 45) return;
    const slow = sum / n > SLOW; sum = n = 0; if (!slow) return;
    ratio = Math.max(least, ratio * 0.85); renderer.setPixelRatio(ratio); resize(); try { sessionStorage.setItem(KEY, String(ratio)); } catch { /* full */ }
  }
  return {
    // Is it time for the next picture? moving: somebody walks, the camera flies …
    due(now, moving = false) {
      const busy = moving || now - touched < 700, covered = !!document.querySelector('.lg, .invite:not([hidden])'), ms = now - drawn;
      if (ms < (covered ? COVERED : busy ? BUSY : CALM)) return false;
      if (busy && wasBusy && !covered) watch(ms); else sum = n = 0;
      wasBusy = busy && !covered; drawn = now;
      if (now - shade >= (busy ? 32 : 120)) { shade = now; renderer.shadowMap.needsUpdate = true; }
      return true;
    },
    get ratio() { return ratio; },
  };
}
