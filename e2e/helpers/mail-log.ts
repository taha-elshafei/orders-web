/**
 * E2E helper: extract the latest emailed link for an address from the Orders
 * API's console-mail log (dev transport logs `mail.sent_via_console_transport`
 * with the full link). Phase 5+ journeys consume the emailed links exactly
 * like the API's own quickstart validator does.
 */
import { readFileSync, existsSync } from 'node:fs';

/** Candidate log files, newest convention first (override via env — CI sets
 * ORDERS_API_LOG to the API's stdout file; ORDERS_REPO relocates the repo). */
function logCandidates(): string[] {
  if (process.env.ORDERS_API_LOG !== undefined) return [process.env.ORDERS_API_LOG];
  const repo = process.env.ORDERS_REPO ?? 'D:/Projects/Orders';
  return [
    `${repo}/dev-api-run6.log`,
    `${repo}/dev-api-run5.log`,
    `${repo}/dev-api-run4.log`,
    `${repo}/dev-api-run3.log`,
    `${repo}/dev-api-run2.log`,
    `${repo}/dev-api.log`,
  ];
}

/** Waits until the log contains a verification link for the email, then
 * returns the raw link (API base URL + token). */
export async function waitForVerificationLink(
  email: string,
  timeoutMs = 10_000,
): Promise<string> {
  return waitForMailLink(email, 'verify', timeoutMs);
}

/** Waits until the log contains an emailed link of the given kind (its WEB
 * route segment, e.g. 'verify' | 'reset' — the mailer links point at the SPA,
 * not at API endpoints). */
export async function waitForMailLink(
  email: string,
  kind: 'verify' | 'reset',
  timeoutMs = 10_000,
): Promise<string> {
  const deadline = Date.now() + timeoutMs;
  let lastError = 'no log file found';
  while (Date.now() < deadline) {
    for (const path of logCandidates()) {
      if (!existsSync(path)) {
        lastError = `missing: ${path}`;
        continue;
      }
      try {
        const content = readFileSync(path, 'utf8');
        const lines = content.split(/\r?\n/).reverse(); // newest first
        for (const line of lines) {
          if (!line.includes(email)) continue;
          if (!line.includes('mail.sent_via_console_transport')) continue;
          const match = /"link":"([^"]+)"/.exec(line);
          if (match?.[1] !== undefined && match[1].includes(`/${kind}?token=`)) {
            return match[1];
          }
        }
        lastError = `log has no ${kind} line for ${email}`;
      } catch (error: unknown) {
        lastError = `read failed: ${String(error)}`;
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`link not found for ${email}: ${lastError}`);
}

/** Extracts just the token from an emailed link. */
export function tokenFromLink(link: string): string {
  const token = new URL(link).searchParams.get('token');
  if (token === null || token.length === 0) {
    throw new Error(`no token in link: ${link}`);
  }
  return token;
}
