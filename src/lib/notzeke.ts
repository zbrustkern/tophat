// Each app keeps its own verifier in the initiating tab. Only the SHA-256
// challenge is sent to NotZeke. Neither value goes in query strings.
const key = 'notzeke.verifier';
const encode = (bytes: Uint8Array) => btoa(String.fromCharCode(...Array.from(bytes)))
  .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export async function startSignIn(issuer: string) {
  const verifier = encode(crypto.getRandomValues(new Uint8Array(32)));
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  sessionStorage.setItem(key, verifier);
  location.assign(issuer + '/account?app=tophat#' + encode(new Uint8Array(digest)));
}

export async function redeem() {
  const code = location.hash.slice(1);
  history.replaceState(history.state, '', location.pathname);
  const verifier = sessionStorage.getItem(key);
  sessionStorage.removeItem(key);
  if (!verifier || !/^[A-Za-z0-9_-]{43}$/.test(code)) throw new Error('Restart sign-in.');
  const result = await fetch('/api/notzeke', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, verifier }), cache: 'no-store', redirect: 'error',
  });
  if (!result.ok) throw new Error('Sign-in failed.');
  return result.json();
}
