import React, { useEffect, useState } from 'react';

interface SplashScreenProps {
  onDone: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ onDone }) => {
  const [status, setStatus] = useState('Učitavam tvoj dan…');
  const [fading, setFading] = useState(false);

  useEffect(() => {
    const t1 = window.setTimeout(() => setStatus('Računam kalorije…'), 850);
    const t2 = window.setTimeout(() => setStatus('Spremno'), 1550);
    const t3 = window.setTimeout(() => setFading(true), 1850);
    const t4 = window.setTimeout(() => onDone(), 2200);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.clearTimeout(t4);
    };
  }, [onDone]);

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center text-[#14281c] transition-opacity duration-350 ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      style={{ background: 'linear-gradient(180deg, #e6f4c8 0%, #f2f6ee 62%, #f4f6f1 100%)' }}
    >
      {/* Animated Split Leaf-and-Heart Tile */}
      <div
        className="w-[118px] h-[118px] mv-splash-tile"
        style={{ filter: 'drop-shadow(0 20px 30px rgba(47, 122, 42, 0.38))' }}
      >
        <svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" className="w-full h-full block">
          <defs>
            <linearGradient id="splashBg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#9ad850" />
              <stop offset="1" stopColor="#2a7226" />
            </linearGradient>
          </defs>
          <rect width="100" height="100" rx="22" fill="url(#splashBg)" />
          <g transform="translate(-2.5 -3) scale(1.05)">
            <g className="mv-splash-beat">
              <g transform="translate(-1.3 0)">
                <g className="mv-splash-leaf">
                  <path d="M50 82C22 66 12 46 20 26C32 22 46 26 50 36Z" fill="#e8fa9c" />
                  <path
                    d="M48 78C37 66 27 48 22 30"
                    fill="none"
                    stroke="#2f7a2a"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    opacity=".55"
                  />
                  <path
                    d="M40 67L48 62M32 54L41 48M26 42L33 37M36 61L27 57M30 50L23 45"
                    fill="none"
                    stroke="#2f7a2a"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    opacity=".45"
                  />
                </g>
              </g>
              <g transform="translate(1.3 0)">
                <path
                  className="mv-splash-heart"
                  d="M50 36C54 24 68 22 76 32C86 44 80 62 50 82Z"
                  fill="#ffffff"
                />
              </g>
            </g>
          </g>
        </svg>
      </div>

      {/* Wordmark & Tagline */}
      <div className="mv-splash-wm mt-6 text-[38px] font-extrabold tracking-[-0.04em] leading-none">
        Mamavita
      </div>
      <div className="mv-splash-tg mt-2 text-[13.5px] font-semibold text-[#5f7a58]">
        Tvoj pregled za danas
      </div>

      {/* Bottom Progress Bar & Status */}
      <div className="mv-splash-ld absolute left-0 right-0 bottom-16 flex flex-col items-center gap-2.5">
        <div className="w-[132px] h-[5px] rounded-full bg-[#2f7a2a]/15 overflow-hidden">
          <i
            className="mv-splash-fill block h-full w-0 rounded-full"
            style={{ background: 'linear-gradient(90deg, #8fd14a, #2f7a2a)' }}
          />
        </div>
        <div className="text-[12.5px] font-bold text-[#5f7a58] min-h-[16px]">{status}</div>
      </div>
    </div>
  );
};
