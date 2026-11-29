// The waitlist form on the home page. It sends one request, to /api/waitlist on this site, with three fields:
// the email address, the consent tick, and the hidden honeypot field (empty for people).
// It reads nothing else on the page, stores nothing, and is the only file allowed to call fetch (see eslint.config.js).
'use strict';

(function () {
  var form = document.getElementById('waitlist');
  var done = document.getElementById('waitlist-done');
  if (!form || !done) return;
  var email = form.elements.namedItem('email');
  var consent = form.elements.namedItem('consent');
  var website = form.elements.namedItem('website');
  var emailError = document.getElementById('waitlist-email-error');
  var consentError = document.getElementById('waitlist-consent-error');
  var status = document.getElementById('waitlist-status');
  var button = form.querySelector('button[type="submit"]');
  var label = button.textContent.trim();

  var TEXT = {
    empty: 'Please type your email address.',
    email: 'Please check the email address. It should look like name@example.com.',
    consent: 'Please tick the box, so we know you agree to the emails.',
    sending: 'Adding you…',
    busy: 'There have been many tries from this connection. Please wait a few minutes and try again.',
    offline: 'You seem to be offline. Your email address is still in the box. Please try again when you are connected.',
    server: 'Sorry, something went wrong on our side. Your email address is still in the box, so you can try again in a few minutes.',
  };
  // For comfort only. The server checks the address properly.
  var EMAIL = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
  var sending = false;

  form.hidden = false;

  function setError(input, el, text) {
    el.textContent = text;
    if (text) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  }

  function checkEmail() {
    var value = email.value.trim();
    var text = value === '' ? TEXT.empty : EMAIL.test(value) ? '' : TEXT.email;
    setError(email, emailError, text);
    return !text;
  }

  function checkConsent() {
    setError(consent, consentError, consent.checked ? '' : TEXT.consent);
    return consent.checked;
  }

  // After a first error, clear it as soon as the field is right.
  email.addEventListener('input', function () {
    if (email.hasAttribute('aria-invalid')) checkEmail();
  });
  consent.addEventListener('change', function () {
    if (consent.hasAttribute('aria-invalid')) checkConsent();
  });

  function finish() {
    sending = false;
    button.removeAttribute('aria-disabled');
    button.textContent = label;
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    if (sending) return;
    status.textContent = '';
    var emailOk = checkEmail();
    var consentOk = checkConsent();
    if (!emailOk || !consentOk) {
      (emailOk ? consent : email).focus();
      return;
    }
    if (navigator.onLine === false) {
      status.textContent = TEXT.offline;
      return;
    }

    sending = true;
    button.setAttribute('aria-disabled', 'true');
    button.textContent = TEXT.sending;
    var controller = new AbortController();
    var timer = setTimeout(function () {
      controller.abort();
    }, 15000);

    fetch('/api/waitlist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email.value.trim(), consent: consent.checked, website: website.value }),
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      signal: controller.signal,
    })
      .then(function (res) {
        if (res.ok) {
          form.hidden = true;
          done.hidden = false;
          done.focus();
          return;
        }
        return res
          .json()
          .catch(function () {
            return {};
          })
          .then(function (body) {
            if (res.status === 400 && body.error === 'email') {
              setError(email, emailError, TEXT.email);
              email.focus();
            } else if (res.status === 400 && body.error === 'consent') {
              setError(consent, consentError, TEXT.consent);
              consent.focus();
            } else {
              status.textContent = res.status === 429 ? TEXT.busy : TEXT.server;
            }
          });
      })
      .catch(function () {
        status.textContent = navigator.onLine === false ? TEXT.offline : TEXT.server;
      })
      .finally(function () {
        clearTimeout(timer);
        finish();
      });
  });
})();
