import Svg, { Path, Circle, Polyline, Line, Rect } from 'react-native-svg';

import { LX } from '@theme';

/**
 * A small stroke-icon set (Feather-style), drawn with react-native-svg so the
 * app carries no icon font. Add a glyph here rather than importing a library.
 */
export type IconName =
  | 'home'
  | 'chat'
  | 'document'
  | 'earnings'
  | 'profile'
  | 'bell'
  | 'chevron-left'
  | 'chevron-right'
  | 'video'
  | 'phone'
  | 'check'
  | 'logout'
  | 'lock'
  | 'power'
  | 'inbox'
  | 'alert';

interface IconProps {
  name: IconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
}

export function Icon({ name, size = 22, color = LX.ink, strokeWidth = 2 }: IconProps) {
  const common = {
    stroke: color,
    strokeWidth,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    fill: 'none',
  };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {name === 'home' && <Path d="M3 10.5 12 3l9 7.5M5 9.5V21h14V9.5" {...common} />}
      {name === 'chat' && (
        <Path d="M21 11.5a8.38 8.38 0 0 1-9 8.32 8.5 8.5 0 0 1-3.8-.9L3 20l1.08-4.2A8.5 8.5 0 1 1 21 11.5z" {...common} />
      )}
      {name === 'document' && (
        <Path
          d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M9 13h6M9 17h6"
          {...common}
        />
      )}
      {name === 'earnings' && <Path d="M23 6l-9.5 9.5-5-5L1 18" {...common} />}
      {name === 'profile' && (
        <>
          <Circle cx="12" cy="8" r="4" {...common} />
          <Path d="M4 21a8 8 0 0 1 16 0" {...common} />
        </>
      )}
      {name === 'bell' && (
        <Path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0" {...common} />
      )}
      {name === 'chevron-left' && <Polyline points="15 6 9 12 15 18" {...common} />}
      {name === 'chevron-right' && <Polyline points="9 6 15 12 9 18" {...common} />}
      {name === 'video' && (
        <>
          <Polyline points="23 7 16 12 23 17 23 7" {...common} />
          <Rect x="1" y="5" width="15" height="14" rx="2" {...common} />
        </>
      )}
      {name === 'phone' && (
        <Path
          d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2 4.2 2 2 0 0 1 4 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.6a2 2 0 0 1-.4 2.1L8 9.9a16 16 0 0 0 6 6l1.5-1.3a2 2 0 0 1 2.1-.4c.8.3 1.7.6 2.6.7A2 2 0 0 1 22 16.9z"
          {...common}
        />
      )}
      {name === 'check' && <Polyline points="20 6 9 17 4 12" {...common} />}
      {name === 'logout' && (
        <Path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" {...common} />
      )}
      {name === 'lock' && (
        <>
          <Rect x="3" y="11" width="18" height="11" rx="2" {...common} />
          <Path d="M7 11V7a5 5 0 0 1 10 0v4" {...common} />
        </>
      )}
      {name === 'power' && <Path d="M18.4 6.6a9 9 0 1 1-12.8 0M12 2v10" {...common} />}
      {name === 'inbox' && (
        <Path d="M22 12h-6l-2 3h-4l-2-3H2M5.5 5h13l3.5 7v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-6z" {...common} />
      )}
      {name === 'alert' && (
        <>
          <Path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" {...common} />
          <Line x1="12" y1="9" x2="12" y2="13" {...common} />
          <Line x1="12" y1="17" x2="12.01" y2="17" {...common} />
        </>
      )}
    </Svg>
  );
}
