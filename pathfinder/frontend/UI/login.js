const SESSION_KEY = 'pathfinder-authenticated';
const SUPABASE_URL = 'https://gnpurfdfxfhzhisiqqez.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_38ZHMsAA0_iPSa6ex9YKuQ_CCTmNjMW';
const ACCESS_TOKEN_KEY = 'pathfinder-supabase-access-token';
const REFRESH_TOKEN_KEY = 'pathfinder-supabase-refresh-token';
const TOKEN_EXPIRY_KEY = 'pathfinder-supabase-token-expiry';
const form = document.getElementById('login-form');
const email = document.getElementById('email');
const password = document.getElementById('password');
const togglePassword = document.getElementById('toggle-password');
const message = document.getElementById('form-message');

// Always allow a fresh individual sign-in from the login page.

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
        email: address,
        password: password.value,
      }),
    });
    const data = await response.json().catch(() => ({}));

    if (!response.ok || !data.access_token) {
      showMessage('Sign-in failed. Check your email and password.');
      return;
    }

    const profileResponse = await fetch(
      `${SUPABASE_URL}/rest/v1/profiles?id=eq.${encodeURIComponent(data.user.id)}&select=id,full_name,role,student_number,class_year,graduation_term`,
      { headers: { apikey: SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${data.access_token}` } }
    );
    const profiles = await profileResponse.json().catch(() => []);
    if (!profileResponse.ok || !Array.isArray(profiles) || profiles.length !== 1 || profiles[0].role !== 'student') {
      showMessage('No authorized student profile was found. Contact the PathFinder team.');
      return;
    }
    sessionStorage.removeItem(ACCESS_TOKEN_KEY);
    sessionStorage.removeItem(REFRESH_TOKEN_KEY);
    sessionStorage.removeItem(TOKEN_EXPIRY_KEY);
    sessionStorage.setItem('pathfinder-auth-version', '2');
    sessionStorage.setItem(SESSION_KEY, 'true');
    sessionStorage.setItem(ACCESS_TOKEN_KEY, data.access_token);
    if (data.refresh_token) sessionStorage.setItem(REFRESH_TOKEN_KEY, data.refresh_token);
    if (Number.isFinite(data.expires_at)) {
      sessionStorage.setItem(TOKEN_EXPIRY_KEY, String(data.expires_at));
    } else if (Number.isFinite(data.expires_in)) {
      sessionStorage.setItem(TOKEN_EXPIRY_KEY, String(Math.floor(Date.now() / 1000) + data.expires_in));
    }
    window.location.replace(location.hostname.endsWith('.github.io') ? 'dashboard.html' : 'index.html');
  } catch (error) {
    showMessage('Unable to sign in right now. Check your connection and try again.');
  } finally {
    submitButton.disabled = false;
    submitButton.innerHTML = 'Sign In <span aria-hidden="true">→</span>';
  }
});

document.getElementById('forgot-password').addEventListener('click', async () => {
  const address = email.value.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
    setError(email, 'Enter your registered college email first.');
    email.focus();
    return;
  }
  const button = document.getElementById('forgot-password');
  button.disabled = true;
  message.hidden = true;
  try {
    const redirect = 'https://muhlenberg-pathfinder.onrender.com/reset-password.html';
    const response = await fetch(SUPABASE_URL + '/auth/v1/recover?redirect_to=' + encodeURIComponent(redirect), {
      method: 'POST',
      headers: { apikey: SUPABASE_PUBLISHABLE_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: address })
    });
    if (!response.ok) {
      showMessage('Unable to send a recovery email right now. Please try again later or contact the PathFinder team.');
      return;
    }
    showMessage('If an eligible account exists, a password reset link will be sent. Check your inbox and spam folder.');
  } catch {
    showMessage('Unable to request password recovery right now. Check your connection and try again.');
  } finally { button.disabled = false; }
});
