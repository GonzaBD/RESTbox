import { theme } from 'antd';
import type { ThemeConfig } from 'antd';

/**
 * Deep Lagoon — source of truth for all RestBox colors.
 * Dark is the official palette. Light is derived from the same hues
 * darkened where needed to keep WCAG AA contrast on white surfaces.
 */
export interface LagoonPalette {
  primary: string; primaryHover: string; primaryActive: string;
  primarySubtle: string; primaryBorder: string; primaryText: string;
  secondary: string; secondaryHover: string; secondaryActive: string;
  secondarySubtle: string; secondaryBorder: string; secondaryText: string;
  tertiary: string; tertiaryHover: string; tertiaryActive: string;
  tertiarySubtle: string; tertiaryBorder: string; tertiaryText: string;
  background: string; surface: string; surfaceElevated: string;
  surfaceHover: string; surfaceActive: string;
  border: string; borderSubtle: string; borderStrong: string;
  text: string; textSecondary: string; textMuted: string; textDisabled: string; textInverse: string;
  success: string; successSubtle: string;
  warning: string; warningSubtle: string;
  error: string; errorSubtle: string;
  info: string; infoSubtle: string;
}

export const lagoonDark: LagoonPalette = {
  primary: '#38BDF8', primaryHover: '#7DD3FC', primaryActive: '#0EA5E9',
  primarySubtle: '#0C2A3D', primaryBorder: '#155E86', primaryText: '#082F49',
  secondary: '#A78BFA', secondaryHover: '#B9A3FF', secondaryActive: '#8B6BE8',
  secondarySubtle: '#2B2444', secondaryBorder: '#59468A', secondaryText: '#241A3B',
  tertiary: '#C5D86D', tertiaryHover: '#D4E58A', tertiaryActive: '#AFC34F',
  tertiarySubtle: '#303A20', tertiaryBorder: '#59672F', tertiaryText: '#283016',
  background: '#0B1117', surface: '#111B22', surfaceElevated: '#17242D',
  surfaceHover: '#1C2B35', surfaceActive: '#20333D',
  border: '#263640', borderSubtle: '#1C2A32', borderStrong: '#354954',
  text: '#E6F0F2', textSecondary: '#9AADB5', textMuted: '#647983', textDisabled: '#465760', textInverse: '#092522',
  success: '#34D399', successSubtle: '#12372D',
  warning: '#FBBF24', warningSubtle: '#3D321B',
  error: '#F87171', errorSubtle: '#402426',
  info: '#60A5FA', infoSubtle: '#1C3046',
};

export const lagoonLight: LagoonPalette = {
  primary: '#0284C7', primaryHover: '#0EA5E9', primaryActive: '#0369A1',
  primarySubtle: '#E0F2FE', primaryBorder: '#7DD3FC', primaryText: '#FFFFFF',
  secondary: '#7C5CD6', secondaryHover: '#8D6FE0', secondaryActive: '#6843C4',
  secondarySubtle: '#ECE7FB', secondaryBorder: '#B9A8EE', secondaryText: '#241A3B',
  tertiary: '#77871F', tertiaryHover: '#869A2B', tertiaryActive: '#5F6D17',
  tertiarySubtle: '#F0F4DC', tertiaryBorder: '#C3D18A', tertiaryText: '#283016',
  background: '#EEF3F4', surface: '#FFFFFF', surfaceElevated: '#FFFFFF',
  surfaceHover: '#EEF5F5', surfaceActive: '#E2EFEF',
  border: '#CFDEE2', borderSubtle: '#E3ECEE', borderStrong: '#AFC6CC',
  text: '#12262B', textSecondary: '#47616C', textMuted: '#6E8894', textDisabled: '#9DB4BC', textInverse: '#F2FBF9',
  success: '#059669', successSubtle: '#DDF3EA',
  warning: '#D97706', warningSubtle: '#FDF0DC',
  error: '#DC2626', errorSubtle: '#FBE3E3',
  info: '#2563EB', infoSubtle: '#E1EBFD',
};

export type LagoonMode = 'dark' | 'light';
export const lagoon = (mode: LagoonMode): LagoonPalette => (mode === 'dark' ? lagoonDark : lagoonLight);

export function cssVars(p: LagoonPalette): Record<string, string> {
  return {
    '--rb-primary': p.primary,
    '--rb-primary-hover': p.primaryHover,
    '--rb-primary-active': p.primaryActive,
    '--rb-primary-subtle': p.primarySubtle,
    '--rb-primary-border': p.primaryBorder,
    '--rb-primary-text': p.primaryText,
    '--rb-secondary': p.secondary,
    '--rb-secondary-hover': p.secondaryHover,
    '--rb-secondary-active': p.secondaryActive,
    '--rb-secondary-subtle': p.secondarySubtle,
    '--rb-secondary-border': p.secondaryBorder,
    '--rb-secondary-text': p.secondaryText,
    '--rb-tertiary': p.tertiary,
    '--rb-tertiary-hover': p.tertiaryHover,
    '--rb-tertiary-active': p.tertiaryActive,
    '--rb-tertiary-subtle': p.tertiarySubtle,
    '--rb-tertiary-border': p.tertiaryBorder,
    '--rb-tertiary-text': p.tertiaryText,
    '--rb-bg': p.background,
    '--rb-surface': p.surface,
    '--rb-surface-elevated': p.surfaceElevated,
    '--rb-surface-hover': p.surfaceHover,
    '--rb-surface-active': p.surfaceActive,
    '--rb-border': p.border,
    '--rb-border-subtle': p.borderSubtle,
    '--rb-border-strong': p.borderStrong,
    '--rb-text': p.text,
    '--rb-text-secondary': p.textSecondary,
    '--rb-text-muted': p.textMuted,
    '--rb-text-disabled': p.textDisabled,
    '--rb-text-inverse': p.textInverse,
    '--rb-success': p.success,
    '--rb-success-subtle': p.successSubtle,
    '--rb-warning': p.warning,
    '--rb-warning-subtle': p.warningSubtle,
    '--rb-error': p.error,
    '--rb-error-subtle': p.errorSubtle,
    '--rb-info': p.info,
    '--rb-info-subtle': p.infoSubtle,
  };
}

export function applyCssVars(mode: LagoonMode) {
  const vars = cssVars(lagoon(mode));
  const root = document.documentElement;
  Object.entries(vars).forEach(([k, v]) => root.style.setProperty(k, v));
}

export function antdThemeFor(mode: LagoonMode): ThemeConfig {
  const p = lagoon(mode);
  const dark = mode === 'dark';
  return {
    algorithm: dark ? theme.darkAlgorithm : theme.defaultAlgorithm,
    token: {
      colorPrimary: p.primary,
      colorPrimaryHover: p.primaryHover,
      colorPrimaryActive: p.primaryActive,
      colorPrimaryBg: p.primarySubtle,
      colorPrimaryBorder: p.primaryBorder,
      colorInfo: p.info,
      colorSuccess: p.success,
      colorWarning: p.warning,
      colorError: p.error,
      colorBgBase: p.background,
      colorBgLayout: p.background,
      colorBgContainer: p.surface,
      colorBgElevated: p.surfaceElevated,
      colorBgSpotlight: dark ? p.surfaceActive : '#12262B',
      colorBorder: p.border,
      colorBorderSecondary: p.borderSubtle,
      colorText: p.text,
      colorTextSecondary: p.textSecondary,
      colorTextTertiary: p.textMuted,
      colorTextQuaternary: p.textDisabled,
      colorTextLightSolid: dark ? p.text : '#FFFFFF',
      colorLink: p.primary,
      colorLinkHover: p.primaryHover,
      colorLinkActive: p.primaryActive,
      controlOutline: dark ? 'rgba(56,189,248,0.35)' : 'rgba(2,132,199,0.25)',
      borderRadius: 8,
      fontSize: 13,
    },
    components: {
      Button: {
        primaryColor: p.primaryText,
        defaultColor: p.text,
        primaryShadow: 'none',
        defaultShadow: 'none',
        dangerShadow: 'none',
      },
      Input: {
        hoverBorderColor: p.primaryBorder,
        activeBorderColor: p.primary,
        activeShadow: `0 0 0 2px ${dark ? 'rgba(56,189,248,0.25)' : 'rgba(2,132,199,0.18)'}`,
      },
      Select: {
        hoverBorderColor: p.primaryBorder,
        activeBorderColor: p.primary,
        activeOutlineColor: dark ? 'rgba(56,189,248,0.35)' : 'rgba(2,132,199,0.25)',
        optionSelectedBg: p.primarySubtle,
        optionSelectedColor: p.text,
      },
      Modal: {
        contentBg: p.surfaceElevated,
        headerBg: p.surfaceElevated,
        footerBg: p.surfaceElevated,
        titleColor: p.text,
      },
      Tabs: {
        inkBarColor: p.primary,
        itemSelectedColor: p.primary,
        itemHoverColor: p.primaryHover,
      },
      Tree: {
        nodeHoverBg: p.surfaceHover,
        nodeSelectedBg: p.primarySubtle,
        nodeSelectedColor: p.text,
        indentSize: 18,
      },
      Menu: {
        itemHoverBg: p.surfaceHover,
        itemSelectedBg: p.primarySubtle,
        itemSelectedColor: p.text,
      },
      Table: {
        headerBg: p.surface,
        headerColor: p.textSecondary,
        rowHoverBg: p.surfaceElevated,
        borderColor: p.borderSubtle,
      },
      Tag: {
        defaultBg: dark ? 'rgba(154,173,181,0.14)' : 'rgba(18,38,43,0.06)',
        defaultColor: p.textSecondary,
      },
    },
  };
}
