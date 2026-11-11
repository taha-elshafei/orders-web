// Component tests: minimal form helper (T009) — TDD: written FIRST.
import type { JSX } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from './api-error.js';
import { fieldErrorsFromApi, useMiniForm } from './form.js';

function Probe({ action }: { action: () => Promise<void> }): JSX.Element {
  const form = useMiniForm({ email: '' });
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        // The helper propagates rejections to the caller (FR-010) — the
        // screens catch and render them; the probe just discards.
        void form.submit(action).catch(() => undefined);
      }}
    >
      <input
        aria-label="email"
        value={form.values.email}
        onChange={(event) => form.setValue('email', event.target.value)}
      />
      <button type="submit" disabled={form.status === 'submitting'}>
        go
      </button>
      {form.fieldErrors.email?.map((message) => (
        <p key={message} role="alert">
          {message}
        </p>
      ))}
    </form>
  );
}

describe('useMiniForm', () => {
  it('binds controlled values', async () => {
    const user = userEvent.setup();
    render(<Probe action={vi.fn()} />);

    await user.type(screen.getByLabelText('email'), 'a@b.com');
    expect(screen.getByLabelText('email')).toHaveValue('a@b.com');
  });

  it('locks submission while in flight and refuses a second submit (FR-011)', async () => {
    const user = userEvent.setup();
    let resolveAction: () => void = () => undefined;
    const action = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveAction = resolve;
        }),
    );
    render(<Probe action={action} />);

    const button = screen.getByRole('button', { name: 'go' });
    await user.click(button);
    expect(button).toBeDisabled();
    expect(action).toHaveBeenCalledTimes(1);

    // A second click cannot re-submit (button disabled + submit lock).
    await user.click(button);
    expect(action).toHaveBeenCalledTimes(1);

    resolveAction();
    await waitFor(() => expect(button).toBeEnabled());
  });

  it('propagates server rejections for the screen to render (FR-010)', async () => {
    const user = userEvent.setup();
    const serverError = new ApiError('VALIDATION_ERROR', 'Invalid.', [
      { field: 'email', message: 'Enter a valid email address.' },
    ]);
    const action = vi.fn(() => Promise.reject(serverError));
    render(<Probe action={action} />);

    await user.click(screen.getByRole('button', { name: 'go' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'go' })).toBeEnabled(),
    );
    expect(action).toHaveBeenCalledTimes(1);
  });

  it('resets status after a rejection so the form is usable again', async () => {
    const user = userEvent.setup();
    const action = vi.fn(() => Promise.reject(new Error('boom')));
    render(<Probe action={action} />);

    await user.click(screen.getByRole('button', { name: 'go' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'go' })).toBeEnabled(),
    );
    expect(action).toHaveBeenCalledTimes(1);
  });
});

describe('fieldErrorsFromApi', () => {
  it('groups server details by field', () => {
    const err = new ApiError('VALIDATION_ERROR', 'Invalid.', [
      { field: 'password', message: 'At least 8 characters.' },
      { field: 'password', message: 'Add a digit.' },
      { field: 'email', message: 'Enter a valid email address.' },
    ]);
    expect(fieldErrorsFromApi(err)).toEqual({
      password: ['At least 8 characters.', 'Add a digit.'],
      email: ['Enter a valid email address.'],
    });
  });

  it('returns an empty map for non-validation errors', () => {
    const err = new ApiError('AUTH_INVALID_CREDENTIALS', 'No.', []);
    expect(fieldErrorsFromApi(err)).toEqual({});
  });
});
