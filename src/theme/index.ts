/**
 * Theme entry point. Screens import from `@theme` and nowhere else for colour,
 * type, spacing and shape. See ./tokens.ts for the raw palette.
 */
import { LX, TypeScale, Shape, Spacing } from './tokens';

/** Semantic colour roles — what screens actually reference. */
export const Colors = {
  /** Accents, links, gold text/icons on the dark ground. */
  primary: LX.goldText,
  /** Filled primary action (button background); pair with onPrimary ink. */
  primaryFill: LX.gold,
  onPrimary: LX.onGold,
  /** Primary text / headings. */
  ink: LX.ink,
  /** App background. */
  surface: LX.bg,
  /** Elevated cards. */
  surfaceAlt: LX.surface,
  /** Sunken wells (inputs, segmented tracks). */
  surfaceSunken: LX.surfaceSunken,
  /** Hairline dividers, input borders. */
  border: LX.border,
  borderStrong: LX.borderStrong,
  /** Sub-labels, metadata. */
  textSecondary: LX.inkMuted,
  textFaint: LX.inkFaint,
  success: LX.success,
  danger: LX.danger,
  warning: LX.warning,
  info: LX.info,
  tonal: LX.goldSoft,
  onTonal: LX.onGoldSoft,
} as const;

export const FontWeight = {
  regular: '400' as const,
  medium: '500' as const,
  semibold: '600' as const,
  bold: '700' as const,
};

export const FontSize = {
  display: TypeScale.headlineMedium.fontSize,
  h1: TypeScale.titleLarge.fontSize,
  h2: TypeScale.titleMedium.fontSize,
  body: TypeScale.bodyLarge.fontSize,
  bodySmall: TypeScale.bodySmall.fontSize,
  label: TypeScale.labelMedium.fontSize,
} as const;

/** Typography presets — use instead of raw font values. */
export const Typography = {
  /** One large figure, such as the next payout. */
  hero: TypeScale.displaySmall,
  display: TypeScale.headlineMedium,
  h1: TypeScale.titleLarge,
  h2: TypeScale.titleMedium,
  body: TypeScale.bodyLarge,
  bodyMedium: TypeScale.bodyMedium,
  bodySmall: TypeScale.bodySmall,
  label: TypeScale.labelLarge,
  labelSmall: TypeScale.labelMedium,
} as const;

export const Layout = {
  /** Standard screen horizontal padding. */
  screenPaddingH: Spacing.lg,
  /** Card internal padding. */
  cardPadding: Spacing.lg,
  /** Minimum tap target (Material). */
  minTapTarget: 48,
} as const;

export const Radii = {
  card: Shape.md,
  button: Shape.pill,
  pill: Shape.pill,
  badge: Shape.xs,
  input: Shape.sm,
  sm: Shape.sm,
} as const;

export const theme = {
  colors: Colors,
  typography: Typography,
  fontSize: FontSize,
  fontWeight: FontWeight,
  spacing: Spacing,
  layout: Layout,
  radii: Radii,
  type: TypeScale,
  shape: Shape,
} as const;

export type Theme = typeof theme;

export { LX, TypeScale, Shape, Spacing } from './tokens';
