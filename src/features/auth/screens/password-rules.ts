/**
 * Password policy mirror (US2+US4) — the API's password rules
 * (users.dto.ts / password.ts), quoted VERBATIM so guidance and server
 * errors never disagree. The server stays the source of truth; these checks
 * are advisory-blocking guidance before submission (research R5).
 * PASSWORD_MIN_LENGTH is 8 per the API's config default.
 */
export const PASSWORD_MIN_LENGTH = 8;

export function passwordRuleViolations(password: string): string[] {
  const violations: string[] = [];
  if (password.length < PASSWORD_MIN_LENGTH) {
    violations.push(`Password must be at least ${PASSWORD_MIN_LENGTH} characters long.`);
  }
  if (!/[a-zA-Z]/.test(password)) {
    violations.push('Password must contain at least one letter.');
  }
  if (!/[0-9]/.test(password)) {
    violations.push('Password must contain at least one digit.');
  }
  return violations;
}
