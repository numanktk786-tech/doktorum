export function HeroArt() {
  const f = 'var(--font-sans), sans-serif';
  return (
    <svg className="hero-art" viewBox="0 0 560 440" role="img" aria-label="A home at dusk below hills, door open with a doctor's bag on the step, and a phone showing a confirmed home visit">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2b7f80" /><stop offset="1" stopColor="#0f5257" /></linearGradient>
        <linearGradient id="door" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffe3a3" /><stop offset="1" stopColor="#ffb85c" /></linearGradient>
        <linearGradient id="screen" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffffff" /><stop offset="1" stopColor="#eef7f5" /></linearGradient>
      </defs>
      <rect width="560" height="440" rx="28" fill="url(#sky)" />
      <circle cx="440" cy="92" r="38" fill="#ffd9a8" opacity=".85" />
      <path d="M0 210 C70 150 130 170 190 140 C250 112 300 150 360 128 C430 102 490 140 560 120 V300 H0Z" fill="#3f9190" opacity=".55" />
      <path d="M0 250 C80 205 150 225 220 196 C300 165 360 210 430 190 C490 174 530 196 560 186 V320 H0Z" fill="#256f70" />
      <rect y="300" width="560" height="140" fill="#0c4448" />
      <path d="M0 300 H560 V312 H0Z" fill="#0a3a3e" />
      <path d="M262 300 L262 186 L370 186 L370 300Z" fill="#f4efe6" />
      <path d="M370 186 L430 200 L430 300 L370 300Z" fill="#d6cdbf" />
      <path d="M248 192 L316 128 L384 192Z" fill="#ff6b4a" />
      <path d="M316 128 L384 192 L444 204 L376 142Z" fill="#d9522f" />
      <rect x="296" y="226" width="40" height="74" rx="3" fill="url(#door)" />
      <path d="M296 226 L312 232 L312 300 L296 300Z" fill="#c98a3d" opacity=".55" />
      <rect x="274" y="204" width="16" height="22" rx="2" fill="#ffd98c" />
      <rect x="344" y="204" width="16" height="22" rx="2" fill="#ffd98c" />
      <rect x="388" y="222" width="24" height="26" rx="2" fill="#f2c779" opacity=".9" />
      <path d="M296 300 L336 300 L372 352 L262 352Z" fill="#ffd27a" opacity=".22" />
      <rect x="286" y="300" width="60" height="8" fill="#e3dbcf" />
      <ellipse cx="330" cy="336" rx="34" ry="5" fill="#062b2e" opacity=".6" />
      <path d="M318 306 a12 9 0 0 1 24 0" fill="none" stroke="#3b3b3b" strokeWidth="4" />
      <rect x="302" y="306" width="56" height="30" rx="7" fill="#ffffff" />
      <rect x="302" y="324" width="56" height="12" fill="#e4ecea" />
      <path d="M327 312h6v5h5v6h-5v5h-6v-5h-5v-6h5Z" fill="#ff6b4a" />
      <ellipse cx="128" cy="414" rx="70" ry="8" fill="#062b2e" opacity=".55" />
      <rect x="56" y="150" width="146" height="258" rx="24" fill="#0e2224" />
      <rect x="64" y="160" width="130" height="238" rx="17" fill="url(#screen)" />
      <rect x="64" y="160" width="130" height="44" rx="17" fill="#0f5257" />
      <rect x="64" y="186" width="130" height="18" fill="#0f5257" />
      <text x="78" y="188" fontSize="13" fontWeight="700" fill="#fff" fontFamily={f}>DOKTORUM</text>
      <circle cx="129" cy="240" r="20" fill="#dcf3e7" />
      <path d="M120 240 l6 6 l12 -12" fill="none" stroke="#137a4a" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      <text x="129" y="282" textAnchor="middle" fontSize="12.5" fontWeight="700" fill="#0e2224" fontFamily={f}>Home visit booked</text>
      <rect x="78" y="296" width="102" height="8" rx="4" fill="#cfdedc" />
      <rect x="78" y="312" width="74" height="8" rx="4" fill="#cfdedc" />
      <rect x="78" y="336" width="102" height="40" rx="10" fill="#e3f4f1" />
      <text x="90" y="352" fontSize="10.5" fill="#4b6265" fontFamily={f}>Total</text>
      <text x="90" y="368" fontSize="13" fontWeight="800" fill="#0e2224" fontFamily={f}>Rs 4,300</text>
    </svg>
  );
}
