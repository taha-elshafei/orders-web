/**
 * Replace-or-keep prompt (T021, FR-003) — the customer's decision when an
 * add hits CART_RESTAURANT_CONFLICT: a cart holds ONE restaurant's dishes at
 * a time, so starting a new basket REPLACES the old one (the add flow then
 * retries with `replaceRestaurant: true`) or they decline and keep it (no
 * mutation). The server names the current restaurant in the error details —
 * that message is shown verbatim (research D4).
 */
import type { JSX } from 'react';

export type ReplaceCartPromptProps = {
  /** The server's detail message (names the cart's current restaurant). */
  message: string;
  /** Confirmed: the caller retries the add with replaceRestaurant: true. */
  onReplace: () => void;
  /** Declined: dismiss the prompt; the cart is untouched. */
  onKeep: () => void;
  /** True while the replace retry is in flight — both actions lock. */
  busy?: boolean;
};

export function ReplaceCartPrompt({
  message,
  onReplace,
  onKeep,
  busy = false,
}: ReplaceCartPromptProps): JSX.Element {
  return (
    <div
      className="replace-prompt"
      data-testid="replace-cart-prompt"
      role="alertdialog"
      aria-label="Start a new basket?"
    >
      <p className="replace-prompt-title">Start a new basket?</p>
      <p className="replace-prompt-message">{message}</p>
      <p className="replace-prompt-note">
        Your cart can hold dishes from one restaurant at a time. Replacing
        clears the current basket.
      </p>
      <div className="replace-prompt-actions">
        <button
          type="button"
          className="replace-prompt-confirm"
          data-testid="replace-cart-confirm"
          disabled={busy}
          onClick={onReplace}
        >
          {busy ? 'Replacing…' : 'Start a new basket'}
        </button>
        <button
          type="button"
          className="replace-prompt-keep"
          data-testid="replace-cart-keep"
          disabled={busy}
          onClick={onKeep}
        >
          Keep current cart
        </button>
      </div>
    </div>
  );
}
