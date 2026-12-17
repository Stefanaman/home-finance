// Optional fingerprint lock, per device. Uses the device's own check (fingerprint, face, Windows Hello)
// through WebAuthn. No password is involved. It keeps casual eyes out of an unlocked phone or PC;
// the data itself is protected by Google sign-in and the Sheet's sharing.

const KEY = 'hf-lock-cred';
const UNLOCKED = 'hf-unlocked-at';
const RELOCK_AFTER_MS = 5 * 60 * 1000;

const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const rand = (n) => crypto.getRandomValues(new Uint8Array(n));

let hiddenAt = 0;

export const lock = {
  supported: !!(window.PublicKeyCredential && navigator.credentials && window.isSecureContext),
  enabled: () => !!localStorage.getItem(KEY),

  async enable() {
    if (!this.supported) throw new Error('This device does not offer a fingerprint check.');
    if (PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable && !(await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())) {
      throw new Error('Set up a fingerprint, face or PIN on this device first.');
    }
    const cred = await navigator.credentials.create({
      publicKey: {
        challenge: rand(32),
        rp: { name: 'Home finance' },
        user: { id: rand(16), name: 'home-finance', displayName: 'Home finance' },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
        timeout: 60000,
      },
    });
    localStorage.setItem(KEY, b64(cred.rawId));
    sessionStorage.setItem(UNLOCKED, Date.now());
  },

  disable() { localStorage.removeItem(KEY); },

  async check() {
    await navigator.credentials.get({
      publicKey: {
        challenge: rand(32),
        allowCredentials: [{ type: 'public-key', id: unb64(localStorage.getItem(KEY)) }],
        userVerification: 'required',
        timeout: 60000,
      },
    });
    sessionStorage.setItem(UNLOCKED, Date.now());
  },

  isUnlocked() { return !this.enabled() || !!sessionStorage.getItem(UNLOCKED); },

  // Shows the lock screen until the check passes.
  gate() {
    if (this.isUnlocked()) return Promise.resolve();
    const el = document.getElementById('lock');
    el.hidden = false;
    document.body.classList.add('locked');
    return new Promise((resolve) => {
      const btn = el.querySelector('button');
      const msg = el.querySelector('p');
      const attempt = async () => {
        btn.disabled = true;
        try {
          await this.check();
          el.hidden = true; document.body.classList.remove('locked');
          resolve();
        } catch {
          msg.textContent = 'Not unlocked. Tap to try again.';
        } finally { btn.disabled = false; }
      };
      btn.onclick = attempt;
      attempt(); // Works straight away on most devices; the button is there if the browser wants a tap first.
    });
  },
};

document.addEventListener('visibilitychange', () => {
  if (!lock.enabled()) return;
  if (document.visibilityState === 'hidden') hiddenAt = Date.now();
  else if (hiddenAt && Date.now() - hiddenAt > RELOCK_AFTER_MS) {
    sessionStorage.removeItem(UNLOCKED);
    lock.gate();
  }
});
