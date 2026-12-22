const status = document.getElementById('status');

function show(message, isError = false) {
  status.textContent = message;
  status.className = isError ? 'error' : '';
}

async function submit(form, url, body) {
  const button = form.querySelector('button');
  button.disabled = true;
  show('Please wait…');
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (res.status === 429) return show('Too many attempts. Try again in 15 minutes.', true);
    const data = await res.json();
    show(data.message || data.error, !res.ok);
    if (res.ok) form.hidden = true;
  } catch {
    show('Something went wrong. Please try again.', true);
  } finally {
    button.disabled = false;
  }
}

const forgot = document.getElementById('forgot');
forgot?.addEventListener('submit', (e) => {
  e.preventDefault();
  submit(forgot, '/auth/forgot-password', { email: forgot.email.value });
});

const reset = document.getElementById('reset');
if (reset) {
  const password = document.getElementById('password');
  const confirm = document.getElementById('confirm');
  let token;

  const readToken = () => {
    token = new URLSearchParams(location.hash.slice(1)).get('token');
    // Remove the token from the address bar and history.
    history.replaceState(null, '', location.pathname);
    reset.hidden = !token;
    show(token ? '' : 'Open the link from your email, or request a new one.', !token);
  };
  readToken();
  // A second link opened in the same tab only changes the fragment, with no reload.
  addEventListener('hashchange', readToken);

  document.getElementById('show').addEventListener('change', (e) => {
    password.type = confirm.type = e.target.checked ? 'text' : 'password';
  });

  reset.addEventListener('submit', (e) => {
    e.preventDefault();
    if (password.value !== confirm.value) return show('Passwords do not match.', true);
    submit(reset, '/auth/reset-password', { token, password: password.value });
  });
}
