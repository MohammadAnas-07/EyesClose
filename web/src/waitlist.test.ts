import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The real form markup from the home page and the real script from web/public.
const html = readFileSync(resolve(import.meta.dirname, '../index.html'), 'utf8');
const section = /<section aria-labelledby="updates"[\s\S]*?<\/section>/.exec(html)![0];
const script = readFileSync(resolve(import.meta.dirname, '../public/waitlist.js'), 'utf8');

const SUCCESS = 'You are on the list. We have not sent any emails yet.';
const CONSENT = 'You may email me once when new letters or guides are added. I can leave at any time.';
let fetchSpy: ReturnType<typeof vi.fn>;

function respond(status: number, body: object = {}) {
  fetchSpy.mockResolvedValueOnce(new Response(JSON.stringify(body), { status }));
}

function fill(email: string, tick = true) {
  fireEvent.input(screen.getByLabelText('Your email address'), { target: { value: email } });
  const box = screen.getByLabelText(CONSENT) as HTMLInputElement;
  if (box.checked !== tick) fireEvent.click(box);
}

const submit = () => fireEvent.submit(document.getElementById('waitlist')!);
const button = () => document.querySelector<HTMLButtonElement>('#waitlist button')!;
const status = () => document.getElementById('waitlist-status')!.textContent;

beforeEach(() => {
  document.body.innerHTML = section;
  fetchSpy = vi.fn();
  vi.stubGlobal('fetch', fetchSpy);
  new Function(script)();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('the waitlist form', () => {
  it('shows the form once the script runs, and only then', () => {
    expect(document.getElementById('waitlist')!.hidden).toBe(false);
    expect(section).toMatch(/<form id="waitlist"[^>]*\bhidden>/);
  });

  it('sends exactly one request, to our own /api/waitlist, with only email, consent and the honeypot', async () => {
    respond(200, { ok: true });
    fill('  Test.Person@Example.com ');
    submit();
    await screen.findByText(SUCCESS);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0]! as [string, RequestInit];
    expect(url).toBe('/api/waitlist');
    expect(init.method).toBe('POST');
    expect(init.credentials).toBe('omit');
    expect(init.headers).toEqual({ 'Content-Type': 'application/json' });
    const body = JSON.parse(init.body as string) as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual(['consent', 'email', 'extra']);
    expect(body).toEqual({ email: 'Test.Person@Example.com', consent: true, extra: '' });
  });

  it('shows "sending", then the success message, and moves focus to it', async () => {
    let resolve!: (r: Response) => void;
    fetchSpy.mockReturnValueOnce(new Promise<Response>((r) => (resolve = r)));
    fill('a@example.com');
    submit();
    expect(button().textContent).toBe('Adding you…');
    expect(button().getAttribute('aria-disabled')).toBe('true');
    submit(); // a second tap while sending does nothing
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    resolve(new Response('{"ok":true}', { status: 200 }));
    const done = await screen.findByText(SUCCESS);
    expect(document.activeElement).toBe(done);
    expect(document.getElementById('waitlist')!.hidden).toBe(true);
  });

  it('checks the address and the tick before sending anything', () => {
    fill('', false);
    submit();
    expect(screen.getByText('Please type your email address.')).toBeInTheDocument();
    expect(screen.getByText('Please tick the box, so we know you agree to the emails.')).toBeInTheDocument();
    expect(screen.getByLabelText('Your email address').getAttribute('aria-invalid')).toBe('true');
    fill('not-an-email');
    submit();
    expect(screen.getByText('Please check the email address. It should look like name@example.com.')).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
    // The message clears as soon as the address is right.
    fill('ok@example.com');
    expect(document.getElementById('waitlist-email-error')!.textContent).toBe('');
  });

  it('shows the server saying the address is wrong next to the field', async () => {
    respond(400, { error: 'email' });
    fill('odd@example.com');
    submit();
    expect(await screen.findByText('Please check the email address. It should look like name@example.com.')).toBeInTheDocument();
  });

  it('keeps the typed address after a server error, and can try again', async () => {
    respond(500, { error: 'server' });
    fill('keep@example.com');
    submit();
    await waitFor(() => expect(status()).toMatch(/something went wrong on our side/));
    expect((screen.getByLabelText('Your email address') as HTMLInputElement).value).toBe('keep@example.com');
    expect(button().hasAttribute('aria-disabled')).toBe(false);
    expect(button().textContent).toBe('Add me to the list');
    respond(200, { ok: true });
    submit();
    await screen.findByText(SUCCESS);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it('says when there were too many tries', async () => {
    respond(429, { error: 'busy' });
    fill('a@example.com');
    submit();
    await waitFor(() => expect(status()).toMatch(/many tries/));
  });

  it('says when the browser is offline, without sending', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    fill('a@example.com');
    submit();
    expect(status()).toMatch(/You seem to be offline. Your email address is still in the box./);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('treats a failed request as a server error and stays usable', async () => {
    fetchSpy.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    fill('a@example.com');
    submit();
    await waitFor(() => expect(status()).toMatch(/something went wrong/));
    expect(button().hasAttribute('aria-disabled')).toBe(false);
  });

  it('has a hidden honeypot that people cannot reach', () => {
    const trap = document.getElementById('waitlist-extra')!;
    expect(trap.getAttribute('tabindex')).toBe('-1');
    expect(trap.closest('[aria-hidden="true"]')).not.toBeNull();
    expect(trap.closest('.honeypot')).not.toBeNull();
  });

  it('keeps the consent tick required and unticked, and its words match the text above it', () => {
    const box = screen.getByLabelText(CONSENT) as HTMLInputElement;
    expect(box.required).toBe(true);
    expect(box.checked).toBe(false);
    const about = document.querySelector('details p')!.textContent!.replace(/\s+/g, ' ');
    expect(about).toContain('we may email you once when new letters or guides are added.');
    expect(about).toContain('We have not sent any emails yet.');
  });

  it('links to the data page and the leave page', () => {
    expect(screen.getByRole('link', { name: 'Leave the list' }).getAttribute('href')).toBe('/leave');
    expect(screen.getByRole('link', { name: 'How we handle your email' }).getAttribute('href')).toBe('/data#waitlist');
  });
});
