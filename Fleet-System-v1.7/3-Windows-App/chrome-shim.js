/* Minimal chrome.storage.local for the helper scripts, backed by the main-process store (same API the extension uses) */
module.exports = function makeChrome(ipc) {
  const listeners = new Set();
  ipc.on('store:changed', (_e, changes) => listeners.forEach(f => { try { f(changes, 'local'); } catch (e) {} }));
  const call = (ch, arg, cb) => { const p = ipc.invoke(ch, arg); if (typeof cb === 'function') { p.then(cb); return undefined; } return p; };
  return {
    storage: {
      local: {
        get: (keys, cb) => call('store:get', keys === undefined ? null : keys, cb),
        set: (obj, cb) => call('store:set', obj, cb),
        remove: (keys, cb) => call('store:remove', keys, cb)
      },
      onChanged: { addListener: f => listeners.add(f), removeListener: f => listeners.delete(f) }
    },
    runtime: { getURL: p => p }
  };
};
