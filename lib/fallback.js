/**
 * Run a live loader, but fall back to a labelled sample when it throws or takes too long.
 * Used for the demo wallet so the first screen is never blank.
 * @template T @template S
 * @param {() => Promise<T>} live @param {() => S} sample @param {number} ms
 * @returns {Promise<{ok:true, value:T} | {ok:false, value:S, reason:"timeout"|"error", error?:unknown}>}
 */
export async function liveOrSample(live, sample, ms) {
  let timer;
  const timeout = new Promise((r) => { timer = setTimeout(() => r({ timedOut: true }), ms); });
  try {
    const res = await Promise.race([live().then((value) => ({ value })), timeout]);
    if (res.timedOut) return { ok: false, value: sample(), reason: "timeout" };
    return { ok: true, value: res.value };
  } catch (error) {
    return { ok: false, value: sample(), reason: "error", error };
  } finally { clearTimeout(timer); }
}
