// Building a round can take a second. A game with a `warm` generator does it
// behind its cover, one step whenever the page has nothing else to do, so a
// tap never waits for more than one step. `covered` says whether the cover
// still shows: Play stops the work, and the round does what is left.
export function warmUp(covered) {
  let work = null;
  let queued = false;

  function queue() {
    if (queued || !work || document.hidden) return;
    queued = true;
    if (globalThis.requestIdleCallback) requestIdleCallback(step, { timeout: 500 });
    else setTimeout(step, 16);
  }

  async function step() {
    queued = false;
    if (!covered()) work = null;
    if (!work || document.hidden) return;
    const current = work;
    try {
      const { done, value } = current.next();
      if (done) work = null;
      await value;
    } catch (error) {
      // Play tries again, and tells the player if it fails too.
      console.warn('Could not prepare the round early.', error);
      if (work === current) work = null;
    }
    queue();
  }

  document.addEventListener('visibilitychange', queue);
  return function start(steps) {
    if (!covered()) return;
    work = steps;
    queue();
  };
}
