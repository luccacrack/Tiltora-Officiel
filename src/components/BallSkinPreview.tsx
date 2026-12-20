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
            skin.id === 'carbon' || skin.id === 'wood'
              ? 'radial-gradient(circle at 30% 26%, rgba(255,255,255,0.22) 0%, transparent 45%, rgba(0,0,0,0.42) 100%)'
              : 'radial-gradient(circle at 30% 26%, rgba(255,255,255,0.52) 0%, rgba(255,255,255,0.08) 28%, transparent 50%, rgba(0,0,0,0.42) 100%)',
          border: `1.5px solid ${skin.accentColor}66`,
        }}
      />
    </div>
  );
}
