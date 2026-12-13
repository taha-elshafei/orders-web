/**
 * Six separate one-time-code boxes (one digit each). Supports typing with
 * auto-advance, Backspace, arrow keys, and pasting the whole code from the
 * email (pasted characters are distributed across the boxes).
 */
import { useRef } from 'react';
import type { ClipboardEvent, JSX, KeyboardEvent } from 'react';

type CodeInputProps = {
  value: string;
  onChange: (value: string) => void;
  length?: number;
  labelledBy?: string;
  describedBy?: string;
};

export function CodeInput({
  value,
  onChange,
  length = 6,
  labelledBy,
  describedBy,
}: CodeInputProps): JSX.Element {
  const inputs = useRef<Array<HTMLInputElement | null>>([]);

  const digits = Array.from({ length }, (_, index) => value[index] ?? '');

  function focusAt(index: number): void {
    const target = Math.min(Math.max(index, 0), length - 1);
    inputs.current[target]?.focus();
    inputs.current[target]?.select();
  }

  function writeDigits(startIndex: number, text: string): void {
    const incoming = text.replace(/\D/g, '');
    if (incoming.length === 0) return;
    const next = digits.slice();
    let cursor = startIndex;
    for (const char of incoming) {
      if (cursor >= length) break;
      next[cursor] = char;
      cursor += 1;
    }
    onChange(next.join(''));
    focusAt(cursor >= length ? length - 1 : cursor);
  }

  function handleChange(index: number, raw: string): void {
    const incoming = raw.replace(/\D/g, '');
    if (incoming.length === 0) {
      const next = digits.slice();
      next[index] = '';
      onChange(next.join('').trimEnd());
      return;
    }
    writeDigits(index, incoming);
  }

  function handleKeyDown(index: number, event: KeyboardEvent<HTMLInputElement>): void {
    if (event.key === 'Backspace' && digits[index] === '') {
      event.preventDefault();
      const next = digits.slice();
      next[Math.max(index - 1, 0)] = '';
      onChange(next.join(''));
      focusAt(index - 1);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      focusAt(index - 1);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      focusAt(index + 1);
    }
  }

  function handlePaste(index: number, event: ClipboardEvent<HTMLInputElement>): void {
    const text = event.clipboardData.getData('text');
    if (!text) return;
    event.preventDefault();
    writeDigits(index, text);
  }

  return (
    <div className="auth-code" role="group" aria-labelledby={labelledBy}>
      {digits.map((digit, index) => (
        <input
          key={index}
          ref={(element) => {
            inputs.current[index] = element;
          }}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={1}
          value={digit}
          aria-label={`Digit ${index + 1}`}
          aria-describedby={describedBy}
          autoComplete={index === 0 ? 'one-time-code' : 'off'}
          onChange={(event) => handleChange(index, event.target.value)}
          onKeyDown={(event) => handleKeyDown(index, event)}
          onPaste={(event) => handlePaste(index, event)}
          onFocus={(event) => event.target.select()}
        />
      ))}
    </div>
  );
}
