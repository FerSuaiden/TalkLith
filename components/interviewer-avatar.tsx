import type { Interviewer } from '@/lib/mock-interview';

export type AvatarState = 'idle' | 'speaking' | 'listening' | 'thinking';

const LOOKS: Record<
  Interviewer['id'],
  {
    skin: string;
    shade: string;
    hair: string;
    shirt: string;
    collar: string;
    glasses?: boolean;
    earrings?: boolean;
  }
> = {
  maya: { skin: '#e9bb98', shade: '#d39f7c', hair: '#3a2a20', shirt: '#2f5d57', collar: '#e7efe9' },
  daniel: {
    skin: '#c48a60',
    shade: '#a97249',
    hair: '#1f1a17',
    shirt: '#2c3e5c',
    collar: '#dfe6ef',
    glasses: true,
  },
  priya: {
    skin: '#a8714f',
    shade: '#8d5c3e',
    hair: '#171313',
    shirt: '#6b3241',
    collar: '#f1e4e7',
    earrings: true,
  },
};

/**
 * A drawn interviewer (no photo: a moving drawing reads as friendly, a moving photo as uncanny). It blinks, its mouth
 * follows the voice level while speaking (`mouth` 0–1; `synthetic` animates it when the browser's voice gives no
 * level), it nods slightly while listening and looks up while thinking. All CSS and SVG, nothing is generated.
 */
export function InterviewerAvatar({
  who,
  state,
  mouth = 0,
  synthetic = false,
}: {
  who: Interviewer['id'];
  state: AvatarState;
  mouth?: number;
  synthetic?: boolean;
}) {
  const l = LOOKS[who];
  const open = state === 'speaking' && !synthetic ? Math.min(1, mouth) : 0;
  return (
    <svg
      className={'avatar ' + state + (state === 'speaking' && synthetic ? ' synthetic' : '')}
      viewBox="0 0 200 200"
      role="img"
      aria-label={`The interviewer, ${state === 'speaking' ? 'speaking' : state === 'listening' ? 'listening' : state === 'thinking' ? 'thinking' : 'waiting'}`}
    >
      <defs>
        <clipPath id={'avatar-clip-' + who}>
          <circle cx="100" cy="100" r="96" />
        </clipPath>
      </defs>
      <circle cx="100" cy="100" r="96" className="avatar-bg" />
      <g clipPath={`url(#avatar-clip-${who})`}>
        {/* zoomed in so the face fills the circle */}
        <g transform="translate(100 112) scale(1.22) translate(-100 -100)">
          {/* shoulders and collar */}
          <path d="M22 210 C26 160 60 146 100 146 C140 146 174 160 178 210 Z" fill={l.shirt} />
          <path d="M82 146 L100 170 L118 146 Z" fill={l.collar} />
          <rect x="88" y="124" width="24" height="28" rx="10" fill={l.shade} />
          <g className="avatar-head">
            {/* hair behind the head */}
            {who === 'maya' && (
              <path
                d="M52 84 C50 40 150 40 148 84 L150 136 C140 142 130 138 128 128 L72 128 C70 138 60 142 50 136 Z"
                fill={l.hair}
              />
            )}
            {who === 'priya' && <circle cx="100" cy="36" r="17" fill={l.hair} />}
            <ellipse cx="100" cy="90" rx="38" ry="44" fill={l.skin} />
            <ellipse cx="62" cy="94" rx="6" ry="9" fill={l.shade} />
            <ellipse cx="138" cy="94" rx="6" ry="9" fill={l.shade} />
            {l.earrings && (
              <>
                <circle cx="62" cy="106" r="3" fill="#e2c27a" />
                <circle cx="138" cy="106" r="3" fill="#e2c27a" />
              </>
            )}
            {/* hair on top */}
            {who === 'maya' && (
              <path
                d="M60 80 C62 46 138 44 142 82 C126 70 104 60 84 62 C74 66 66 72 60 80 Z"
                fill={l.hair}
              />
            )}
            {who === 'daniel' && (
              <path
                d="M60 88 C54 40 146 40 140 88 C138 74 134 66 126 62 C112 66 88 66 72 62 C66 68 62 76 60 88 Z"
                fill={l.hair}
              />
            )}
            {who === 'priya' && (
              <path
                d="M62 84 C60 46 140 46 138 84 C134 64 116 56 100 56 C84 56 66 64 62 84 Z"
                fill={l.hair}
              />
            )}
            <g className="avatar-face">
              <path d="M76 76 Q84 72 92 76" className="avatar-brow" />
              <path d="M108 76 Q116 72 124 76" className="avatar-brow" />
              <g className="avatar-eyes">
                <ellipse cx="84" cy="88" rx="4" ry="4.6" fill="#1b1714" />
                <ellipse cx="116" cy="88" rx="4" ry="4.6" fill="#1b1714" />
              </g>
              {l.glasses && (
                <g className="avatar-glasses">
                  <rect x="72" y="80" width="24" height="17" rx="7" />
                  <rect x="104" y="80" width="24" height="17" rx="7" />
                  <path d="M96 88 L104 88" />
                </g>
              )}
              <path d="M98 96 Q100 104 104 104" className="avatar-nose" stroke={l.shade} />
              {state === 'speaking' ? (
                <ellipse
                  className="avatar-mouth"
                  cx="100"
                  cy="114"
                  rx={8 - open * 1.5}
                  ry={1.6 + open * 6.5}
                  fill="#5a2a24"
                />
              ) : (
                <path d="M90 113 Q100 120 110 113" className="avatar-smile" />
              )}
            </g>
          </g>
        </g>
      </g>
    </svg>
  );
}
