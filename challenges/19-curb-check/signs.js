// Drawings of the signs, as seen on a Toronto pole.
const ring = (x, y, r, inner) => `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="#C8102E" stroke-width="5"/>${inner}<path d="M${x - r * 0.7} ${y - r * 0.7}L${x + r * 0.7} ${y + r * 0.7}" stroke="#C8102E" stroke-width="5"/>`;
const text = (x, y, size, s, fill = '#000') => `<text x="${x}" y="${y}" font-size="${size}" text-anchor="middle" fill="${fill}">${s}</text>`;
const plate = (inner, bg = '#fff', edge = '#000') => `<svg class="face" viewBox="0 0 72 88" aria-hidden="true"><rect x="1.5" y="1.5" width="69" height="85" rx="6" fill="${bg}" stroke="${edge}" stroke-width="3"/>${inner}</svg>`;
const P = (x, y, size, fill) => text(x, y, size, 'P', fill);
const GREEN = '#00703C', RED = '#C8102E';

export const face = {
  permit: () => plate(ring(36, 30, 19, P(36, 40, 28)) + text(36, 66, 11, 'EXCEPT BY') + text(36, 79, 12, 'PERMIT')),
  noStopping: () => plate(`<path d="M28 12h16l11 11v16L44 50H28L17 39V23z" fill="${RED}"/><circle cx="36" cy="31" r="23" fill="none" stroke="${RED}" stroke-width="4"/><path d="M20 15L52 47" stroke="#fff" stroke-width="5"/>` + text(36, 68, 11, 'NO') + text(36, 80, 11, 'STOPPING')),
  noStanding: () => plate(ring(36, 30, 19, '<circle cx="36" cy="20" r="4"/><path d="M31 26h10v9h-2v9h-6v-9h-2z"/>') + text(36, 68, 11, 'NO') + text(36, 80, 11, 'STANDING')),
  noParking: () => plate(ring(36, 36, 24, P(36, 48, 34)) + text(36, 80, 10, '8AM–6PM')),
  payDisplay: () => plate(`<circle cx="36" cy="30" r="20" fill="${GREEN}"/>` + P(36, 40, 28, '#fff') + text(36, 67, 12, 'PAY &amp;', GREEN) + text(36, 80, 12, 'DISPLAY', GREEN)),
  timeLimit: (s) => plate(`<circle cx="36" cy="28" r="19" fill="none" stroke="${GREEN}" stroke-width="5"/>` + P(36, 38, 26) + text(36, 76, 21, s && s.minutes && s.minutes < 60 ? `${s.minutes}M` : `${s && s.minutes ? s.minutes / 60 : 1}H`)),
  h12: () => plate(text(36, 48, 34, '12H') + text(36, 70, 11, 'MAX')),
  altSide: (s) => plate(ring(36, 28, 18, P(36, 37, 26)) + text(36, 66, 14, s && s.half === 'second' ? '16–31' : '1–15') + text(36, 79, 8.5, 'APR 1–NOV 30')),
  reserved: () => plate(`<rect x="10" y="10" width="52" height="42" rx="4" fill="#0057B8"/><g fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M34 24v11h10l5 9"/><path d="M29 31a8.5 8.5 0 1 0 11 11"/></g><circle cx="34" cy="17" r="3.5" fill="#fff"/>` + text(36, 68, 9, 'PERMIT') + text(36, 79, 9, 'HOLDERS')),
  temporary: () => plate(ring(36, 34, 20, P(36, 44, 28)) + text(36, 75, 10, 'TEMPORARY'), '#FF8F1C'),
  none: () => '<svg class="face" viewBox="0 0 72 88" aria-hidden="true"><path d="M36 8v72" stroke="#8A9099" stroke-width="7" stroke-linecap="round"/><path d="M20 80h32" stroke="#8A9099" stroke-width="5" stroke-linecap="round"/></svg>',
};
