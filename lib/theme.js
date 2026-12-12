// Theme handling, same behaviour as the prototype: dark by default,
// light, or match the phone.
export function lsTheme() {
  try { return localStorage.getItem('ol_theme') } catch (e) { return null }
}

export function resolveTheme(t) {
  if (t === 'system') {
    return window.matchMedia && matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'
  }
  return t === 'light' ? 'light' : 'dark'
}

export function applyTheme(t) {
  const m = resolveTheme(t)
  document.documentElement.setAttribute('data-theme', m)
  return m
}

export function saveThemeLocal(t) {
  try { localStorage.setItem('ol_theme', t) } catch (e) {}
}

// Light theme menu style, chosen by the member:
// 'logo'  = the logo area stays dark, the menu below is light (default)
// 'light' = the whole menu is light
export function lsMenu() {
  try { return localStorage.getItem('ol_menu') === 'light' ? 'light' : 'logo' } catch (e) { return 'logo' }
}
export function applyMenu(m) {
  document.documentElement.setAttribute('data-menu', m === 'light' ? 'light' : 'logo')
}
export function saveMenuLocal(m) {
  try { localStorage.setItem('ol_menu', m) } catch (e) {}
}
