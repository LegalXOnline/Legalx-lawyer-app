/**
 * LegalX for Advocates — dark design tokens.
 *
 * ONE theme only: dark. No light/dark split, no color-scheme detection. This is
 * the lawyer-side counterpart to the client app (android-ios), which is a warm
 * light theme; this one is black / charcoal / gold, per the platform decision.
 *
 * Every screen imports from `@theme` (see ./index.ts). Never type a hex, a
 * spacing number, or a font size into a screen — add or reuse a token here.
 */

/**
 * The palette. `goldText` is a brighter gold than the brand fill: the fill
 * `gold` carries DARK ink (`onGold`) on buttons, while gold used as text or an
 * icon ON the dark background needs the lighter `goldText` to stay legible.
 */
export const LX = {
  // Surfaces (black → charcoal, raised as they come forward)
  bg: '#0F1115',
  surface: '#1F232B',
  surfaceSunken: '#171A20',
  surfaceRaised: '#262B34',
  surfaceHover: '#2B313B',

  // Hairlines / borders. RGBA so they read as a lift over any surface.
  border: 'rgba(255,255,255,0.08)',
  borderStrong: 'rgba(255,255,255,0.14)',
  /** The edge of something to type in: 3:1 against the page, so it can be found. */
  borderField: '#6B7280',

  // Text
  ink: '#F5F6F8',
  inkMuted: '#9BA3B0',
  /** Placeholders only. 4.5:1 on every surface; anything to be read is inkMuted. */
  inkFaint: '#8D95A3',

  // Brand gold. `gold` is the fill under dark ink (primary actions only);
  // `goldText` is the lighter tone for gold text/icons on the dark ground.
  gold: '#D4AF37',
  goldPressed: '#BE9A2E',
  onGold: '#0F1115',
  goldText: '#E6C860',
  goldSoft: 'rgba(212,175,55,0.15)',
  onGoldSoft: '#E6C860',

  // Status
  success: '#34D399',
  successSoft: 'rgba(52,211,153,0.15)',
  onSuccessSoft: '#6EE7B7',
  /** Solid green under white icons: the accept button. */
  successFill: '#15803D',
  danger: '#F87171',
  /** Solid red under white icons: the hang-up button. */
  dangerFill: '#DC2626',
  dangerSoft: 'rgba(248,113,113,0.12)',
  onDangerSoft: '#FCA5A5',
  warning: '#FBBF24',
  warningSoft: 'rgba(251,191,36,0.14)',
  onWarningSoft: '#FCD34D',
  info: '#60A5FA',
  infoSoft: 'rgba(96,165,250,0.14)',
  onInfoSoft: '#93C5FD',

  // A live call sits on near-black so video does not read as washed out.
  stage: '#0A0C10',
  onStage: '#FFFFFF',
  onStageMuted: 'rgba(255,255,255,0.7)',
  /** Behind text and buttons that lie over a picture. */
  scrim: 'rgba(10,12,16,0.72)',
} as const;

/**
 * Type scale (Material 3 steps). Sizes/weights are palette-independent, so this
 * matches the client app's scale — only the colours differ.
 */
export const TypeScale = {
  displayLarge: { fontSize: 57, lineHeight: 64, letterSpacing: -0.25, fontWeight: '400' as const },
  displayMedium: { fontSize: 45, lineHeight: 52, letterSpacing: 0, fontWeight: '400' as const },
  displaySmall: { fontSize: 36, lineHeight: 44, letterSpacing: 0, fontWeight: '400' as const },
  headlineLarge: { fontSize: 32, lineHeight: 40, letterSpacing: 0, fontWeight: '700' as const },
  headlineMedium: { fontSize: 28, lineHeight: 36, letterSpacing: 0, fontWeight: '700' as const },
  headlineSmall: { fontSize: 24, lineHeight: 32, letterSpacing: 0, fontWeight: '700' as const },
  titleLarge: { fontSize: 22, lineHeight: 28, letterSpacing: 0, fontWeight: '700' as const },
  titleMedium: { fontSize: 16, lineHeight: 24, letterSpacing: 0.15, fontWeight: '600' as const },
  titleSmall: { fontSize: 14, lineHeight: 20, letterSpacing: 0.1, fontWeight: '600' as const },
  bodyLarge: { fontSize: 16, lineHeight: 24, letterSpacing: 0.4, fontWeight: '400' as const },
  bodyMedium: { fontSize: 14, lineHeight: 20, letterSpacing: 0.25, fontWeight: '400' as const },
  bodySmall: { fontSize: 12, lineHeight: 16, letterSpacing: 0.4, fontWeight: '400' as const },
  labelLarge: { fontSize: 14, lineHeight: 20, letterSpacing: 0.1, fontWeight: '600' as const },
  labelMedium: { fontSize: 12, lineHeight: 16, letterSpacing: 0.5, fontWeight: '600' as const },
  labelSmall: { fontSize: 11, lineHeight: 16, letterSpacing: 0.5, fontWeight: '600' as const },
} as const;

/** Rounder, expressive shape scale. */
export const Shape = {
  none: 0,
  xs: 6,
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
  pill: 999,
} as const;

/** 4px base unit. */
export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;
