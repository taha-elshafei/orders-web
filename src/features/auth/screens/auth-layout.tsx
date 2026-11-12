/**
 * AuthLayout — the shared split-panel shell for the auth screens: a branded
 * side panel (gradient + food illustration + value props) next to the form
 * column. Purely presentational; screens keep their own semantics and
 * data-testids, so component tests are untouched by the chrome.
 */
import type { JSX, ReactNode } from 'react';

/** Flat-style food illustration, drawn inline so it ships with no assets. */
function FoodIllustration(): JSX.Element {
  return (
    <svg
      className="auth-side-art"
      viewBox="0 0 420 340"
      role="img"
      aria-label="Illustration of a burger, a pizza slice, and a soft drink"
      focusable="false"
    >
      {/* soft halo */}
      <circle cx="210" cy="176" r="150" fill="rgba(255,255,255,0.10)" />
      <circle cx="210" cy="176" r="110" fill="rgba(255,255,255,0.10)" />

      {/* floating accent dots */}
      <circle cx="70" cy="64" r="7" fill="rgba(255,255,255,0.5)" />
      <circle cx="352" cy="96" r="5" fill="rgba(255,255,255,0.4)" />
      <circle cx="330" cy="280" r="8" fill="rgba(255,255,255,0.35)" />
      <circle cx="92" cy="286" r="5" fill="rgba(255,255,255,0.4)" />

      {/* plate */}
      <ellipse cx="210" cy="292" rx="128" ry="20" fill="rgba(0,0,0,0.18)" />
      <ellipse cx="210" cy="286" rx="128" ry="22" fill="#f4e9d8" />
      <ellipse cx="210" cy="284" rx="104" ry="17" fill="#fdf6ea" />

      {/* burger */}
      <g>
        {/* bottom bun */}
        <path d="M126 250 q0 24 34 24 h56 q34 0 34 -24 v-6 h-124 z" fill="#e8a355" />
        {/* patty */}
        <rect x="122" y="234" width="132" height="18" rx="9" fill="#7c4a24" />
        {/* lettuce */}
        <path
          d="M120 236 q10 -14 22 0 q10 -14 22 0 q10 -14 22 0 q10 -14 22 0 q10 -14 22 0 q10 -14 24 0 v-2 h-134 z"
          fill="#66bb5a"
        />
        {/* tomato */}
        <rect x="126" y="214" width="124" height="12" rx="6" fill="#e5533d" />
        {/* cheese */}
        <path d="M124 214 l132 0 l0 -6 l-20 -6 l-24 6 l-22 -8 l-26 8 l-20 -6 l-20 6 z" fill="#ffc93c" />
        {/* top bun */}
        <path d="M124 206 q0 -62 66 -62 q66 0 66 62 z" fill="#f0b268" />
        {/* sesame */}
        <ellipse cx="162" cy="170" rx="7" ry="4" fill="#fbe3c0" transform="rotate(-18 162 170)" />
        <ellipse cx="196" cy="156" rx="7" ry="4" fill="#fbe3c0" transform="rotate(8 196 156)" />
        <ellipse cx="232" cy="168" rx="7" ry="4" fill="#fbe3c0" transform="rotate(22 232 168)" />
        <ellipse cx="252" cy="188" rx="7" ry="4" fill="#fbe3c0" transform="rotate(40 252 188)" />
      </g>

      {/* drink cup */}
      <g>
        <path d="M300 208 h56 l-8 78 h-40 z" fill="#fdf6ea" />
        <path d="M300 208 h56 l-2 18 h-52 z" fill="#e23744" />
        <rect x="296" y="200" width="64" height="10" rx="5" fill="#fdf6ea" />
        {/* straw */}
        <path d="M330 200 l6 -34 l14 4" stroke="#66bb5a" strokeWidth="7" fill="none" strokeLinecap="round" />
      </g>

      {/* pizza slice */}
      <g transform="rotate(-14 320 120)">
        <path d="M282 66 h76 l-38 84 z" fill="#f6c453" />
        <path d="M286 62 h68 l-4 10 h-60 z" fill="#e5533d" />
        <circle cx="302" cy="86" r="6" fill="#c0392b" />
        <circle cx="330" cy="82" r="6" fill="#c0392b" />
        <circle cx="316" cy="112" r="6" fill="#c0392b" />
      </g>
    </svg>
  );
}

const FEATURES = [
  'Order from your favorite local kitchens',
  'Live status from kitchen to doorstep',
  'Secure accounts with email verification',
];

export function AuthLayout({ children }: { children: ReactNode }): JSX.Element {
  return (
    <div className="auth-layout">
      {/* Brand side — hidden on small screens where the form is king. */}
      <aside className="auth-side">
        <div className="auth-side-brand">
          <span className="auth-side-logo" aria-hidden="true">
            <svg viewBox="0 0 24 24" focusable="false">
              <path d="M7 2v9a2 2 0 0 0 2 2v9h2V13a2 2 0 0 0 2-2V2h-2v7h-1V2H8v7H7V2zm10 0c-1.7 0-3 2-3 5v6h2v9h2V2z" />
            </svg>
          </span>
          <strong>Orders</strong>
        </div>

        <p className="auth-side-headline">
          Good food,
          <br />
          delivered right.
        </p>

        <FoodIllustration />

        <ul className="auth-side-features">
          {FEATURES.map((feature) => (
            <li key={feature}>{feature}</li>
          ))}
        </ul>

        <p className="auth-side-footnote">Local kitchens. Real people. Hot food.</p>
      </aside>

      {/* Form side — the .auth-screen column the screens already render into. */}
      <main className="auth-panel">{children}</main>
    </div>
  );
}
