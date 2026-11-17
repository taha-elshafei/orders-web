/**
 * Catalog flat art — dish illustrations in the SAME visual language as the
 * auth panel's FoodIllustration (cream plates, food-toned fills, soft
 * halos/floating dots). Drawn inline so nothing ships as an asset.
 * Cuisine-aware: Italian gets the pizza slice, Egyptian a koshary pot,
 * anything else the service cloche.
 */
import type { JSX } from 'react';

export function PizzaArt({ className }: { className?: string }): JSX.Element {
  return (
    <svg viewBox="0 0 96 96" className={className} aria-hidden="true" focusable="false">
      <g transform="rotate(-12 48 48)">
        <path d="M22 22 h52 l-26 58 z" fill="#f6c453" />
        <path d="M24 16 h48 l-2 10 h-44 z" fill="#e5533d" />
        <circle cx="40" cy="42" r="5" fill="#c0392b" />
        <circle cx="58" cy="40" r="5" fill="#c0392b" />
        <circle cx="50" cy="58" r="5" fill="#c0392b" />
      </g>
    </svg>
  );
}

export function PotArt({ className }: { className?: string }): JSX.Element {
  return (
    <svg viewBox="0 0 96 96" className={className} aria-hidden="true" focusable="false">
      {/* steam */}
      <path d="M36 18 q-4 8 0 14 M48 14 q-4 9 0 17 M60 18 q-4 8 0 14" stroke="#c9a86a" strokeWidth="4" fill="none" strokeLinecap="round" />
      {/* lid */}
      <ellipse cx="48" cy="42" rx="26" ry="7" fill="#e8a355" />
      <circle cx="48" cy="33" r="4" fill="#7c4a24" />
      {/* pot */}
      <path d="M22 44 h52 l-5 28 a8 8 0 0 1 -8 7 h-26 a8 8 0 0 1 -8 -7 z" fill="#e23744" />
      {/* rice peeking */}
      <ellipse cx="48" cy="45" rx="22" ry="5" fill="#fdf6ea" />
      {/* handles */}
      <rect x="12" y="48" width="10" height="6" rx="3" fill="#c92b38" />
      <rect x="74" y="48" width="10" height="6" rx="3" fill="#c92b38" />
    </svg>
  );
}

export function ClocheArt({ className }: { className?: string }): JSX.Element {
  return (
    <svg viewBox="0 0 96 96" className={className} aria-hidden="true" focusable="false">
      {/* steam */}
      <path d="M40 22 q-3 6 0 11 M56 22 q-3 6 0 11" stroke="#c9a86a" strokeWidth="4" fill="none" strokeLinecap="round" />
      {/* knob */}
      <circle cx="48" cy="38" r="5" fill="#7c4a24" />
      {/* dome */}
      <path d="M20 66 a28 28 0 0 1 56 0 z" fill="#e23744" />
      <path d="M28 60 a20 20 0 0 1 33 -9" stroke="#ffffff" strokeOpacity="0.35" strokeWidth="5" fill="none" strokeLinecap="round" />
      {/* tray */}
      <rect x="14" y="66" width="68" height="7" rx="3.5" fill="#7c4a24" />
    </svg>
  );
}

/** Picks the dish art for a cuisine label (fallback: the service cloche). */
export function CuisineArt({ cuisine, className }: { cuisine: string; className?: string }): JSX.Element {
  const c = cuisine.toLowerCase();
  if (c.includes('italian')) return <PizzaArt className={className} />;
  if (c.includes('egyptian')) return <PotArt className={className} />;
  return <ClocheArt className={className} />;
}

/** Warm gradient wash behind a cuisine's card art (CSS classes). */
export function cuisineArtTone(cuisine: string): string {
  const c = cuisine.toLowerCase();
  if (c.includes('italian')) return 'bg-gradient-to-br from-[#fdeae0] to-[#fbd9c8]';
  if (c.includes('egyptian')) return 'bg-gradient-to-br from-[#fdf3dc] to-[#f6e6c2]';
  return 'bg-gradient-to-br from-[#fde8ea] to-[#f8d3d6]';
}

/** Hero garnish — floating dots + plate halo, echoing the auth panel. */
export function HeroGarnish({ className }: { className?: string }): JSX.Element {
  return (
    <svg viewBox="0 0 340 260" className={className} aria-hidden="true" focusable="false">
      <circle cx="170" cy="130" r="108" fill="rgba(226,55,68,0.06)" />
      <circle cx="170" cy="130" r="76" fill="rgba(226,55,68,0.07)" />
      <circle cx="40" cy="44" r="7" fill="rgba(226,55,68,0.35)" />
      <circle cx="300" cy="70" r="5" fill="rgba(201,168,106,0.55)" />
      <circle cx="288" cy="212" r="8" fill="rgba(63,145,66,0.3)" />
      <circle cx="56" cy="216" r="5" fill="rgba(201,168,106,0.45)" />
      {/* mini plate + cloche echo */}
      <ellipse cx="170" cy="176" rx="64" ry="12" fill="rgba(124,74,36,0.15)" />
      <ellipse cx="170" cy="172" rx="64" ry="13" fill="#f4e9d8" />
      <ellipse cx="170" cy="170" rx="50" ry="10" fill="#fdf6ea" />
      <path d="M140 158 a30 30 0 0 1 60 0 z" fill="#e23744" />
      <circle cx="170" cy="122" r="5" fill="#7c4a24" />
      <rect x="128" y="158" width="84" height="6" rx="3" fill="#7c4a24" />
    </svg>
  );
}
