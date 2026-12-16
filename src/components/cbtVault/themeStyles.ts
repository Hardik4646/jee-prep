import { CbtTheme } from '../../types/cbtVault';

export interface CbtThemeTokens {
  isLight: boolean;
  pageBg: string;
  surfaceBg: string;
  secondaryBg: string;
  elevatedBg: string;
  headerBg: string;
  headerText: string;
  border: string;
  borderStrong: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accentBlue: string;
  accentBlueHover: string;
  inputBg: string;
  inputBorder: string;
  tableHeaderBg: string;
  rowHover: string;
}

export function getCbtThemeTokens(theme: CbtTheme): CbtThemeTokens {
  if (theme === 'nta-light') {
    return {
      isLight: true,
      pageBg: '#F1F5F9',
      surfaceBg: '#FFFFFF',
      secondaryBg: '#F1F5F9',
      elevatedBg: '#F8FAFC',
      headerBg: '#1E3A8A',
      headerText: '#FFFFFF',
      border: '#CBD5E1',
      borderStrong: '#94A3B8',
      textPrimary: '#0F172A',
      textSecondary: '#334155',
      textMuted: '#64748B',
      accentBlue: '#2563EB',
      accentBlueHover: '#1D4ED8',
      inputBg: '#FFFFFF',
      inputBorder: '#CBD5E1',
      tableHeaderBg: '#E2E8F0',
      rowHover: '#F8FAFC',
    };
  }

  return {
    isLight: false,
    pageBg: '#090D16',
    surfaceBg: '#111827',
    secondaryBg: '#0F172A',
    elevatedBg: '#1E293B',
    headerBg: '#0F172A',
    headerText: '#F8FAFC',
    border: '#1E293B',
    borderStrong: '#334155',
    textPrimary: '#F8FAFC',
    textSecondary: '#CBD5E1',
    textMuted: '#94A3B8',
    accentBlue: '#2563EB',
    accentBlueHover: '#3B82F6',
    inputBg: '#090D16',
    inputBorder: '#334155',
    tableHeaderBg: '#1E293B',
    rowHover: '#172033',
  };
}
