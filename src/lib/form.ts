/**
 * Minimal form helper (T009) — the constitution's YAGNI alternative to a form
 * library: controlled values, a submit-once lock (FR-011), per-field error
 * slots, and verbatim server-error mapping (FR-015). Screens own rendering;
 * this only owns state.
 */
import { useCallback, useRef, useState } from 'react';
import { ApiError } from './api-error.js';

export type FieldErrors = Record<string, string[]>;
export type FormStatus = 'idle' | 'submitting';

export type MiniForm<TValues extends Record<string, string>> = {
  values: TValues;
  setValue: (name: keyof TValues, value: string) => void;
  fieldErrors: FieldErrors;
  setFieldErrors: (errors: FieldErrors) => void;
  clearFieldErrors: () => void;
  status: FormStatus;
  /**
   * Runs the action at most once concurrently; flips status for the duration
   * and always returns to idle afterwards. Errors propagate to the caller
   * (the screen decides how to render them — constitution VI).
   */
  submit: (action: () => Promise<void>) => Promise<void>;
};

export function useMiniForm<TValues extends Record<string, string>>(
  initialValues: TValues,
): MiniForm<TValues> {
  const [values, setValues] = useState<TValues>(initialValues);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [status, setStatus] = useState<FormStatus>('idle');
  const submittingRef = useRef(false);

  const setValue = useCallback((name: keyof TValues, value: string): void => {
    setValues((current) => ({ ...current, [name]: value }));
  }, []);

  const clearFieldErrors = useCallback((): void => {
    setFieldErrors({});
  }, []);

  const submit = useCallback(async (action: () => Promise<void>): Promise<void> => {
    if (submittingRef.current) return; // submit-once lock (FR-011)
    submittingRef.current = true;
    setStatus('submitting');
    try {
      await action();
    } finally {
      submittingRef.current = false;
      setStatus('idle');
    }
  }, []);

  return { values, setValue, fieldErrors, setFieldErrors, clearFieldErrors, status, submit };
}

/**
 * Maps the server's `details` rows into per-field message lists, verbatim
 * (FR-015). Non-validation errors produce an empty map — the banner is the
 * screen's job.
 */
export function fieldErrorsFromApi(error: ApiError): FieldErrors {
  if (error.code !== 'VALIDATION_ERROR') return {};
  const errors: FieldErrors = {};
  for (const detail of error.details) {
    const list = errors[detail.field] ?? [];
    list.push(detail.message);
    errors[detail.field] = list;
  }
  return errors;
}
