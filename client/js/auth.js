document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('[data-password-toggle]').forEach((button) => {
    button.addEventListener('click', () => {
      const input = document.getElementById(button.dataset.passwordToggle);
      if (!input) return;
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      button.textContent = show ? 'Hide' : 'Show';
      button.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    });
  });

  const loginForm = document.querySelector('[data-login-form]');
  loginForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!loginForm.reportValidity()) return;
    const submit = loginForm.querySelector('[type="submit"]');
    submit.disabled = true;
    const status = loginForm.querySelector('[data-form-status]');
    status.textContent = 'Signing in…';
    status.classList.remove('is-success');
    try {
      await PortalAPI.post('/auth/login', {
        email: loginForm.elements.email.value.trim(),
        password: loginForm.elements.password.value
      });
      await PortalAPI.get('/auth/csrf');
      const profile = await PortalAPI.get('/auth/me');
      window.location.assign(profile?.user?.role === 'admin' ? 'admin-dashboard.html' : 'my-dashboard.html');
    } catch (error) {
      status.textContent = error.message;
    } finally {
      submit.disabled = false;
    }
  });

  const registerForm = document.querySelector('[data-register-form]');
  registerForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const password = registerForm.elements.password;
    const confirm = registerForm.elements.confirmPassword;
    confirm.setCustomValidity(confirm.value === password.value ? '' : 'Passwords do not match.');
    if (!registerForm.reportValidity()) return;
    const submit = registerForm.querySelector('[type="submit"]');
    submit.disabled = true;
    const status = registerForm.querySelector('[data-form-status]');
    status.textContent = 'Creating your account…';
    status.classList.remove('is-success');
    try {
      await PortalAPI.post('/auth/register', {
        fullName: registerForm.elements.fullName.value.trim(),
        email: registerForm.elements.email.value.trim(),
        password: password.value
      });
      status.textContent = 'Account created. You can now sign in.';
      status.classList.add('is-success');
      registerForm.reset();
      window.setTimeout(() => window.location.assign('login.html'), 900);
    } catch (error) {
      status.textContent = error.message;
    } finally {
      submit.disabled = false;
    }
  });
});
