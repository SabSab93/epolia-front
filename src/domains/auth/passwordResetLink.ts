// The link secret belongs to this tab only. Never put it in router state or storage.
let pendingToken = ''
const resetPath = import.meta.env.BASE_URL + 'nouveau-mot-de-passe'

// A second e-mail link opened on the same form can be a fragment-only navigation.
export function reloadNewResetLink() {
  if (window.location.pathname === resetPath && window.location.hash) window.location.reload()
}

export function capturePasswordResetLink() {
  const { pathname, hash } = window.location
  if (pathname !== resetPath || !hash) return
  const token = new URLSearchParams(hash.slice(1)).get('token')
  window.history.replaceState(null, '', pathname)
  pendingToken = token && /^[\w-]{43}$/.test(token) ? token : ''
}

export function takePasswordResetToken() {
  const token = pendingToken
  pendingToken = ''
  return token
}
