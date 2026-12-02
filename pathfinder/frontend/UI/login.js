const SESSION_KEY = 'pathfinder-authenticated';
const SIGN_IN_EMAIL = 'demo@muhlenberg.edu';
const SIGN_IN_PASSWORD = 'PathfinderDemo1!';
const SUPABASE_URL = 'https://gnpurfdfxfhzhisiqqez.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_38ZHMsAA0_iPSa6ex9YKuQ_CCTmNjMW';
const ACCESS_TOKEN_KEY = 'pathfinder-supabase-access-token';
const REFRESH_TOKEN_KEY = 'pathfinder-supabase-refresh-token';
const TOKEN_EXPIRY_KEY = 'pathfinder-supabase-token-expiry';
const SUPABASE_LOGIN_EMAIL = 'hplaskoff@muhlenberg.edu';
const SUPABASE_LOGIN_PASSWORD = 'pathfinder2026';
const form = document.getElementById('login-form');
const email = document.getElementById('email');
const password = document.getElementById('password');
const togglePassword = document.getElementById('toggle-password');
const message = document.getElementById('form-message');

if (sessionStorage.getItem(SESSION_KEY) === 'true') {
  window.location.replace('index.html');
}

function setError(field, error) {
  document.getElementById(`${field.id}-error`).textContent = error;
  field.setAttribute('aria-invalid', String(Boolean(error)));
}
function showMessage(text) {
  message.textContent = text;
  message.hidden = false;
}

togglePassword.addEventListener('click', () => {
  const visible = password.type === 'password';
  password.type = visible ? 'text' : 'password';
  togglePassword.classList.toggle('is-visible', visible);
  togglePassword.setAttribute('aria-label', visible ? 'Hide password' : 'Show password');
  togglePassword.setAttribute('aria-pressed', String(visible));
});

email.addEventListener('input', () => setError(email, ''));
password.addEventListener('input', () => setError(password, ''));

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  message.hidden = true;
  const address = email.value.trim().toLowerCase();
  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address);
  setError(email, !address ? 'Please enter your email address.' : !validEmail ? 'Enter a valid email address.' : '');
  setError(password, password.value ? '' : 'Please enter the password.');
  if (!validEmail || !password.value) return;

  if (address !== SIGN_IN_EMAIL || password.value !== SIGN_IN_PASSWORD) {
    showMessage('The email address or password is incorrect.');
    return;
  }

  const submitButton = form.querySelector('[type="submit"]');
  submitButton.disabled = true;
  submitButton.textContent = 'Signing in...';

  try {
    const response = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email: SUPABASE_LOGIN_EMAIL,
        password: SUPABASE_LOGIN_PASSWORD,
      }),
    });
    const data = await response.json().catch(() => ({}));

    if (!response.ok || !data.access_token) {
      showMessage('PathFinder could not start the HAL session. Please try again.');
      return;
    }

    sessionStorage.setItem(SESSION_KEY, 'true');
    sessionStorage.setItem(ACCESS_TOKEN_KEY, data.access_token);
    if (data.refresh_token) sessionStorage.setItem(REFRESH_TOKEN_KEY, data.refresh_token);
    if (Number.isFinite(data.expires_at)) {
      sessionStorage.setItem(TOKEN_EXPIRY_KEY, String(data.expires_at));
    } else if (Number.isFinite(data.expires_in)) {
      sessionStorage.setItem(TOKEN_EXPIRY_KEY, String(Math.floor(Date.now() / 1000) + data.expires_in));
    }
    window.location.replace('index.html');
  } catch (error) {
    showMessage('Unable to connect to HAL right now. Check your connection and try again.');
  } finally {
    submitButton.disabled = false;
    submitButton.innerHTML = 'Sign In <span aria-hidden="true">→</span>';
  }
});

document.getElementById('forgot-password').addEventListener('click', () => {
  showMessage('Password reset is not available. Contact the Muhlenberg IT department for assistance.');
});
