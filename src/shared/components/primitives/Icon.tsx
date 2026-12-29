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
  | 'alert'
  | 'mic'
  | 'mic-off'
  | 'speaker'
  | 'paperclip'
  | 'send'
  | 'upload'
  | 'edit'
  | 'close'
  | 'phone-off'
  | 'video-off'
  | 'flip'
  | 'bank'
  | 'clock';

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
      {name === 'mic' && (
        <>
          <Rect x="9" y="2" width="6" height="12" rx="3" {...common} />
          <Path d="M5 11a7 7 0 0 0 14 0M12 18v4" {...common} />
        </>
      )}
      {name === 'mic-off' && (
        <Path d="M2 2l20 20M9 9v2a3 3 0 0 0 5 2.2M15 9.3V5a3 3 0 0 0-5.9-.7M5 11a7 7 0 0 0 11.6 5.3M19 11a7 7 0 0 1-.3 2M12 18v4" {...common} />
      )}
      {name === 'speaker' && <Path d="M11 5 6 9H2v6h4l5 4zM15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14" {...common} />}
      {name === 'paperclip' && (
        <Path d="M21.4 11.1l-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5" {...common} />
      )}
      {name === 'send' && <Path d="M12 19V5M5 12l7-7 7 7" {...common} />}
      {name === 'upload' && <Path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12" {...common} />}
      {name === 'edit' && <Path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" {...common} />}
      {name === 'close' && <Path d="M18 6 6 18M6 6l12 12" {...common} />}
      {name === 'phone-off' && (
        <Path d="M2.5 14.5c-1-1-1-2.600 0-3.600 5.200-5.200 13.800-5.200 19 0 1 1 1 2.600 0 3.600l-1.200 1.200a1.500 1.500 0 0 1-2 .1l-2.300-1.800a1.500 1.500 0 0 1-.500-1.500l.300-1.300a11.500 11.500 0 0 0-6.600 0l.300 1.300a1.500 1.500 0 0 1-.500 1.500l-2.300 1.800a1.500 1.500 0 0 1-2-.1z" {...common} />
      )}
      {name === 'video-off' && (
        <Path d="M2 2l20 20M10.700 5H14a2 2 0 0 1 2 2v3.300l1 .7 6-4v10M16 16v1a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h1" {...common} />
      )}
      {name === 'flip' && <Path d="M20 7h-9a7 7 0 0 0-7 7M17 4l3 3-3 3M4 17h9a7 7 0 0 0 7-7M7 20l-3-3 3-3" {...common} />}
      {name === 'bank' && <Path d="M3 10l9-6 9 6M4 10h16M6 10v8M10 10v8M14 10v8M18 10v8M3 21h18" {...common} />}
      {name === 'clock' && (
        <>
          <Circle cx="12" cy="12" r="9" {...common} />
          <Path d="M12 7v5l3 2" {...common} />
        </>
      )}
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
