// localStorage / sessionStorage that never throws (private mode, full disk, blocked storage).
function wrap(getStore) {
  return {
    get(key, fallback) {
      try {
        const raw = getStore().getItem(key)
        return raw == null ? fallback : JSON.parse(raw)
      } catch { return fallback }
    },
    set(key, value) {
      try { getStore().setItem(key, JSON.stringify(value)) } catch { /* ignore */ }
    },
    remove(key) {
      try { getStore().removeItem(key) } catch { /* ignore */ }
    }
  }
}

export const local = wrap(() => localStorage)
export const session = wrap(() => sessionStorage)
