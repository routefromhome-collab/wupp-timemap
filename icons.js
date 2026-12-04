'use strict';
/* Eigene Wetter-Icons (SVG): sehen auf iOS, Android und Desktop gleich aus, anders als Emoji
   (z. B. wird das Nebel-Emoji auf iOS zu einem grauen Quadrat). Braucht wx() aus i18n.js. */
const IC = (() => {
  const SUN = '#f6b73c', BLUE = '#4aa3ff', ICE = '#9bd6ff';
  const cloud = (fill, dy) => `<path transform="translate(0 ${dy || 0})" d="M15 36h19a7.5 7.5 0 0 0 1.2-14.9A10.5 10.5 0 0 0 15.4 19.8 8.2 8.2 0 0 0 15 36z" fill="${fill}" stroke="#8fa0b8" stroke-opacity=".45" stroke-width="1"/>`;
  const rays = (cx, cy, r1, r2) => {
    let d = '';
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, c = Math.cos(a), s = Math.sin(a); d += `M${(cx + c * r1).toFixed(1)} ${(cy + s * r1).toFixed(1)}L${(cx + c * r2).toFixed(1)} ${(cy + s * r2).toFixed(1)}`; }
    return `<path d="${d}" stroke="${SUN}" stroke-width="3" stroke-linecap="round" fill="none"/>`;
  };
  const sun = (cx, cy, r) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${SUN}"/>` + rays(cx, cy, r + 4, r + 8);
  const moon = '<path d="M31 31.5A13 13 0 0 1 17 11.2a13 13 0 1 0 14 20.3z" fill="#cdd6ee"/>';
  const drops = n => '<g stroke="' + BLUE + '" stroke-width="3" stroke-linecap="round">' + [17, 25, 33].slice(0, n).map(x => `<path d="M${x + 1.5} 39.5l-3 6"/>`).join('') + '</g>';
  const flakes = '<g fill="' + ICE + '"><circle cx="18" cy="42" r="2.2"/><circle cx="26" cy="44.5" r="2.2"/><circle cx="34" cy="42" r="2.2"/></g>';
  const bolt = '<path d="M26.5 31l-6 9h4.5l-2.5 7 8.5-11h-5l3-5z" fill="#ffd23f" stroke="#c99a00" stroke-width=".8" stroke-linejoin="round"/>';
  const fog = '<g stroke="#9fb0c6" stroke-width="3" stroke-linecap="round"><path d="M13 40h22M17 45h18"/></g>';
  const art = (key, night) => {
    switch (key) {
      case 'clear': return night ? moon : sun(24, 24, 9);
      case 'mclear': return night ? moon + cloud('#cfd8e6', 4) : sun(18, 17, 7) + cloud('#dbe3ee', 4);
      case 'pcloud': return night ? moon + cloud('#cfd8e6', 4) : sun(17, 16, 7) + cloud('#cfd8e6', 4);
      case 'cloud': return cloud('#aab7ca', 0);
      case 'fog': return cloud('#cfd8e6', -6) + fog;
      case 'drizzle': return cloud('#aab7ca', -4) + drops(2);
      case 'rain': return cloud('#8f9db3', -4) + drops(3);
      case 'frain': return cloud('#8f9db3', -4) + drops(2) + '<circle cx="35" cy="43" r="2.2" fill="' + ICE + '"/>';
      case 'snow': return cloud('#b4c0d1', -4) + flakes;
      case 'shower': return (night ? moon : sun(32, 14, 6)) + cloud('#8f9db3', -2) + drops(3);
      case 'sshower': return (night ? moon : sun(32, 14, 6)) + cloud('#b4c0d1', -2) + flakes;
      case 'thunder': return cloud('#7d8ba1', -6) + bolt;
      default: return cloud('#aab7ca', 0);
    }
  };
  return {art};
})();
/* ico(code, day, px) -> <svg>; day===0 bedeutet Nacht */
function ico(code, day, px) {
  const key = wx(code, day)[1] || 'cloud';
  return `<svg class="ic" width="${px}" height="${px}" viewBox="0 0 48 48" aria-hidden="true">${IC.art(key, day === 0)}</svg>`;
}
/* grobe Naeherung fuer "Nacht" nach Monat (Berlin), fuer die Stundenleiste */
function isNight(hr) {
  const m = new Date().getMonth(), rise = [8, 7, 6, 6, 5, 5, 5, 6, 7, 7, 7, 8][m], set = [17, 18, 18, 20, 21, 21, 21, 20, 19, 18, 16, 16][m];
  return hr < rise || hr >= set;
}
