import { getBallSkinById, type BallSkinId } from '../shared/ballSkins';

interface BallSkinPreviewProps {
  skinId: BallSkinId;
  size?: number;
  className?: string;
}

export function BallSkinPreview({ skinId, size = 64, className = '' }: BallSkinPreviewProps) {
  const skin = getBallSkinById(skinId);
  const scale = skin.textureCropRadius ? 0.5 / skin.textureCropRadius : 1;

  return (
    <div
      className={`relative rounded-full overflow-hidden shrink-0 select-none ${className}`}
      style={{
        width: size,
        height: size,
        boxShadow: `inset -${Math.round(size * 0.12)}px -${Math.round(size * 0.12)}px ${Math.round(size * 0.26)}px rgba(0,0,0,0.6), 0 0 ${Math.round(size * 0.22)}px ${skin.accentColor}44`,
      }}
      aria-label={skin.name}
    >
      {skin.textureUrl ? (
        <img
          src={skin.textureUrl}
          alt={skin.name}
          draggable={false}
          className="w-full h-full object-cover pointer-events-none"
          style={{
            transform: `scale(${scale})`,
            transformOrigin: 'center center',
          }}
        />
      ) : skin.id === 'wood' ? (
        <svg viewBox="0 0 100 100" className="w-full h-full" aria-hidden="true">
          <defs>
            <radialGradient id="skin-wood-grad" cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#E6B47F" />
              <stop offset="55%" stopColor="#AC6935" />
              <stop offset="100%" stopColor="#522B12" />
            </radialGradient>
          </defs>
          <circle cx="50" cy="50" r="50" fill="url(#skin-wood-grad)" />
          <path
            d="M-5 24 C 30 14, 65 34, 105 22 M-5 42 C 25 32, 70 50, 105 40 M-5 60 C 30 50, 68 70, 105 58 M-5 78 C 28 70, 65 88, 105 76"
            fill="none"
            stroke="#45210B"
            strokeWidth="3.2"
            opacity="0.55"
          />
          <ellipse
            cx="62"
            cy="55"
            rx="12"
            ry="6.5"
            transform="rotate(-14 62 55)"
            fill="none"
            stroke="#3B1A07"
            strokeWidth="2.8"
            opacity="0.65"
          />
        </svg>
      ) : skin.id === 'cork' ? (
        <svg viewBox="0 0 100 100" className="w-full h-full" aria-hidden="true">
          <defs>
            <radialGradient id="skin-cork-grad" cx="35%" cy="30%" r="72%">
              <stop offset="0%" stopColor="#EED4AC" />
              <stop offset="58%" stopColor="#C4955F" />
              <stop offset="100%" stopColor="#724820" />
            </radialGradient>
          </defs>
          <circle cx="50" cy="50" r="50" fill="url(#skin-cork-grad)" />
          <ellipse cx="26" cy="30" rx="8" ry="5" transform="rotate(24 26 30)" fill="#8A5A2B" opacity="0.7" />
          <ellipse cx="64" cy="24" rx="7" ry="4.5" transform="rotate(-18 64 24)" fill="#A4713D" opacity="0.72" />
          <ellipse cx="78" cy="48" rx="9" ry="5.5" transform="rotate(42 78 48)" fill="#6E421B" opacity="0.65" />
          <ellipse cx="42" cy="56" rx="10" ry="6" transform="rotate(-12 42 56)" fill="#9A6936" opacity="0.68" />
          <ellipse cx="22" cy="70" rx="7.5" ry="5" transform="rotate(14 22 70)" fill="#6A3E18" opacity="0.7" />
          <ellipse cx="62" cy="76" rx="8.5" ry="5.5" transform="rotate(-22 62 76)" fill="#845427" opacity="0.72" />
          <ellipse cx="48" cy="20" rx="6.5" ry="4" transform="rotate(8 48 20)" fill="#F3DCBA" opacity="0.58" />
        </svg>
      ) : skin.id === 'patina-copper' ? (
        <svg viewBox="0 0 100 100" className="w-full h-full" aria-hidden="true">
          <defs>
            <radialGradient id="skin-copper-grad" cx="32%" cy="28%" r="74%">
              <stop offset="0%" stopColor="#FDBA74" />
              <stop offset="48%" stopColor="#B45309" />
              <stop offset="86%" stopColor="#7C2D12" />
              <stop offset="100%" stopColor="#115E59" />
            </radialGradient>
          </defs>
          <circle cx="50" cy="50" r="50" fill="url(#skin-copper-grad)" />
          <ellipse cx="28" cy="42" rx="20" ry="12" transform="rotate(24 28 42)" fill="#2DD4BF" opacity="0.48" />
          <ellipse cx="70" cy="66" rx="22" ry="14" transform="rotate(-28 70 66)" fill="#14B8A6" opacity="0.52" />
          <ellipse cx="56" cy="18" rx="16" ry="9" transform="rotate(12 56 18)" fill="#5EEAD4" opacity="0.38" />
          <path d="M18 68 C 42 54, 62 46, 86 30" fill="none" stroke="#99F6E4" strokeWidth="2.4" opacity="0.55" />
        </svg>
      ) : skin.id === 'christmas' ? (
        <svg viewBox="0 0 100 100" className="w-full h-full" aria-hidden="true">
          <defs>
            <radialGradient id="skin-xmas-grad" cx="34%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#FF8282" />
              <stop offset="45%" stopColor="#DC2626" />
              <stop offset="100%" stopColor="#7F1D1D" />
            </radialGradient>
          </defs>
          <circle cx="50" cy="50" r="50" fill="url(#skin-xmas-grad)" />
          <rect x="0" y="38" width="100" height="24" fill="#15803D" />
          <rect x="0" y="35" width="100" height="4" fill="#FBBF24" />
          <rect x="0" y="61" width="100" height="4" fill="#FBBF24" />
          <g stroke="#FEF3C7" strokeWidth="2.6" strokeLinecap="round">
            <path d="M28 42 v16 M20 50 h16 M22 44 l12 12 M34 44 l-12 12" />
            <path d="M72 42 v16 M64 50 h16 M66 44 l12 12 M78 44 l-12 12" />
            <path d="M50 15 v12 M44 21 h12 M46 17 l8 8 M54 17 l-8 8" />
            <path d="M50 73 v12 M44 79 h12 M46 75 l8 8 M54 75 l-8 8" />
          </g>
        </svg>
      ) : skin.id === 'candy-cane' ? (
        <svg viewBox="0 0 100 100" className="w-full h-full" aria-hidden="true">
          <circle cx="50" cy="50" r="50" fill="#F8FAFC" />
          <g transform="rotate(-35 50 50)">
            <rect x="-20" y="-12" width="140" height="14" fill="#DC2626" />
            <rect x="-20" y="18" width="140" height="14" fill="#DC2626" />
            <rect x="-20" y="48" width="140" height="14" fill="#DC2626" />
            <rect x="-20" y="78" width="140" height="14" fill="#DC2626" />
            <rect x="-20" y="108" width="140" height="14" fill="#DC2626" />
            <rect x="-20" y="36" width="140" height="3" fill="#FDA4AF" />
            <rect x="-20" y="66" width="140" height="3" fill="#FDA4AF" />
          </g>
        </svg>
      ) : skin.id === 'disco-ball' ? (
        <svg viewBox="0 0 100 100" className="w-full h-full" aria-hidden="true">
          <defs>
            <pattern id="skin-disco-tiles" width="14" height="14" patternUnits="userSpaceOnUse">
              <rect width="14" height="14" fill="#334155" />
              <rect x="1" y="1" width="12" height="12" rx="1" fill="#CBD5E1" />
            </pattern>
            <radialGradient id="skin-disco-shine" cx="35%" cy="32%" r="65%">
              <stop offset="0%" stopColor="rgba(255,255,255,0.85)" />
              <stop offset="40%" stopColor="rgba(125,211,252,0.3)" />
              <stop offset="100%" stopColor="rgba(15,23,42,0.6)" />
            </radialGradient>
          </defs>
          <circle cx="50" cy="50" r="50" fill="url(#skin-disco-tiles)" />
          <rect x="29" y="15" width="12" height="12" fill="#FFFFFF" />
          <rect x="57" y="43" width="12" height="12" fill="#FFFFFF" />
          <rect x="15" y="57" width="12" height="12" fill="#BAE6FD" />
          <rect x="43" y="71" width="12" height="12" fill="#93C5FD" />
          <circle cx="50" cy="50" r="50" fill="url(#skin-disco-shine)" />
        </svg>
      ) : skin.id === 'dice' ? (
        <svg viewBox="0 0 100 100" className="w-full h-full" aria-hidden="true">
          <defs>
            <radialGradient id="skin-dice-grad" cx="32%" cy="28%" r="72%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="68%" stopColor="#E2E8F0" />
              <stop offset="100%" stopColor="#94A3B8" />
            </radialGradient>
          </defs>
          <circle cx="50" cy="50" r="50" fill="url(#skin-dice-grad)" />
          <circle cx="28" cy="28" r="8" fill="#0F172A" />
          <circle cx="72" cy="28" r="8" fill="#0F172A" />
          <circle cx="50" cy="50" r="8.5" fill="#DC2626" />
          <circle cx="28" cy="72" r="8" fill="#0F172A" />
          <circle cx="72" cy="72" r="8" fill="#0F172A" />
        </svg>
      ) : skin.id === 'glitch-rgb' ? (
        <svg viewBox="0 0 100 100" className="w-full h-full" aria-hidden="true">
          <rect width="100" height="100" fill="#060911" />
          <circle cx="43" cy="50" r="38" fill="#F43F5E" opacity="0.82" />
          <circle cx="57" cy="50" r="38" fill="#22D3EE" opacity="0.78" style={{ mixBlendMode: 'screen' }} />
          <circle cx="50" cy="46" r="24" fill="#4ADE80" opacity="0.65" style={{ mixBlendMode: 'screen' }} />
          <rect x="0" y="28" width="100" height="5" fill="#FFFFFF" opacity="0.5" />
          <rect x="0" y="64" width="100" height="4" fill="#22D3EE" opacity="0.65" />
          <rect x="0" y="47" width="100" height="3" fill="#F43F5E" opacity="0.7" />
        </svg>
      ) : skin.id === 'arcade-cartridge' ? (
        <svg viewBox="0 0 100 100" className="w-full h-full" aria-hidden="true">
          <defs>
            <radialGradient id="skin-cart-grad" cx="35%" cy="28%" r="72%">
              <stop offset="0%" stopColor="#581C87" />
              <stop offset="55%" stopColor="#1E1B4B" />
              <stop offset="100%" stopColor="#090D16" />
            </radialGradient>
          </defs>
          <circle cx="50" cy="50" r="50" fill="url(#skin-cart-grad)" />
          <rect x="18" y="20" width="64" height="34" rx="5" fill="#A855F7" />
          <rect x="24" y="30" width="52" height="14" rx="3" fill="#22D3EE" />
          <rect x="24" y="62" width="7" height="24" rx="1.5" fill="#FBBF24" />
          <rect x="35" y="62" width="7" height="24" rx="1.5" fill="#FBBF24" />
          <rect x="46" y="62" width="7" height="24" rx="1.5" fill="#FBBF24" />
          <rect x="57" y="62" width="7" height="24" rx="1.5" fill="#FBBF24" />
          <rect x="68" y="62" width="7" height="24" rx="1.5" fill="#FBBF24" />
        </svg>
      ) : skin.id === 'ice' ? (
        <svg viewBox="0 0 100 100" className="w-full h-full" aria-hidden="true">
          <defs>
            <radialGradient id="skin-ice-grad" cx="32%" cy="28%" r="72%">
              <stop offset="0%" stopColor="#F0F9FF" />
              <stop offset="42%" stopColor="#7DD3FC" />
              <stop offset="78%" stopColor="#0284C7" />
              <stop offset="100%" stopColor="#0C4A6E" />
            </radialGradient>
          </defs>
          <circle cx="50" cy="50" r="50" fill="url(#skin-ice-grad)" />
          <polygon points="18,38 46,12 72,42 40,64" fill="rgba(255,255,255,0.34)" />
          <polygon points="48,66 78,46 86,78 52,88" fill="rgba(224,242,254,0.22)" />
          <path
            d="M16 56 L52 50 L82 76 M52 50 L68 18 M52 50 L32 82"
            fill="none"
            stroke="#E0F2FE"
            strokeWidth="2.4"
            opacity="0.82"
          />
        </svg>
      ) : skin.id === 'carbon' ? (
        <svg viewBox="0 0 100 100" className="w-full h-full" aria-hidden="true">
          <defs>
            <pattern id="skin-carbon-weave" width="12" height="12" patternUnits="userSpaceOnUse">
              <rect width="12" height="12" fill="#0B1120" />
              <rect x="0" y="0" width="6" height="4" fill="#334155" />
              <rect x="6" y="4" width="6" height="4" fill="#1E293B" />
              <rect x="0" y="6" width="6" height="4" fill="#1E293B" />
              <rect x="6" y="10" width="6" height="2" fill="#334155" />
              <rect x="6" y="0" width="6" height="2" fill="#475569" />
            </pattern>
            <radialGradient id="skin-carbon-shade" cx="32%" cy="30%" r="70%">
              <stop offset="0%" stopColor="rgba(255,255,255,0.22)" />
              <stop offset="55%" stopColor="rgba(15,23,42,0.1)" />
              <stop offset="100%" stopColor="rgba(2,6,23,0.72)" />
            </radialGradient>
          </defs>
          <circle cx="50" cy="50" r="50" fill="url(#skin-carbon-weave)" />
          <circle cx="50" cy="50" r="50" fill="url(#skin-carbon-shade)" />
        </svg>
      ) : (
        <div
          className="w-full h-full"
          style={{
            background:
              'radial-gradient(circle at 32% 30%, #FFFFFF 0%, #F1F5F9 26%, #94A3B8 68%, #334155 100%)',
          }}
        />
      )}

      {/* Reflet sphérique cohérent */}
      <div
        className="pointer-events-none absolute inset-0 rounded-full"
        style={{
          background:
            skin.id === 'carbon' || skin.id === 'wood' || skin.id === 'cork'
              ? 'radial-gradient(circle at 30% 26%, rgba(255,255,255,0.2) 0%, transparent 45%, rgba(0,0,0,0.42) 100%)'
              : 'radial-gradient(circle at 30% 26%, rgba(255,255,255,0.5) 0%, rgba(255,255,255,0.08) 28%, transparent 50%, rgba(0,0,0,0.42) 100%)',
          border: `1.5px solid ${skin.accentColor}66`,
        }}
      />
    </div>
  );
}
