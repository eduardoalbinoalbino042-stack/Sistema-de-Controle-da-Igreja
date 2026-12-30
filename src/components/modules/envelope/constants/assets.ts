import { EnvelopeConfig, VerseFontStyle } from '../geometry/envelopeMath';

export const CLEAN_PALETTE = {
  paperHex: '#FFFFFF',
  flapFillHex: '#F8F7F4',
  glueHatchHex: '#94A3B8',
  cutHex: '#64748B',
  foldHex: '#9F1239',
  textDarkHex: '#1E293B',
  textMutedDarkHex: '#334155',
  textLightHex: '#FFFFFF',
  textMutedLightHex: '#F8FAFC',
};

export const VERSE_FONT_FAMILIES: Record<VerseFontStyle, string> = {
  script: "'Dancing Script', 'Great Vibes', Georgia, cursive",
  serif: "'Cormorant Garamond', 'Playfair Display', Georgia, serif",
  sans: "'DM Sans', 'Plus Jakarta Sans', 'Inter', sans-serif",
};

export const ENVELOPE_ART_PRESETS = {
  frontArt: '/assets/aistudio/envelope_front_art_1798420774012_44a59fd4.jpg',
  backArt: '/assets/aistudio/envelope_back_art_1798420775609_b00e63c4.jpg',
  emblem: '/assets/aistudio/pentecostal_emblem_1798420776053_ae9f679c.jpg',
  wheatBorder: '/assets/aistudio/wheat_grapes_border_1798420777171_9be61019.jpg',
};

export const DEFAULT_ENVELOPE_CONFIG: EnvelopeConfig = {
  panelWidthCm: 11.0,
  panelHeightCm: 17.0,
  sideFlapCm: 1.5,
  topFlapCm: 2.0,
  bottomFlapCm: 1.5,
  sideFlapMode: 'both',
  faceOrder: 'front-left',
  marginLeftCm: 2.35,

  frontImageDataUrl: ENVELOPE_ART_PRESETS.frontArt,
  backImageDataUrl: ENVELOPE_ART_PRESETS.backArt,
  logoDataUrl: ENVELOPE_ART_PRESETS.emblem,
  frontImageFit: 'cover',
  backImageFit: 'cover',
  frontLogoSizeCm: 4.8,
  backLogoSizeCm: 3.4,
  mirrorBackTopOnFlap: true,

  anoText: String(new Date().getFullYear()),
  nomeText: '',
  verseText: 'Cada um contribua segundo propôs no seu coração, não com tristeza ou por necessidade; porque Deus ama ao que dá com alegria.',
  verseRefText: '2 Coríntios 9:7',
  verseFontStyle: 'script',
  backTitleText: 'DÍZIMO',
  backSubtitleText: 'AD Aliança em Cristo',

  textColorMode: 'dark',
  textShadowEnabled: false,
  headerBgEnabled: false,
  headerBgColor: '#FFFFFF',
  headerBgOpacity: 0.72,
};
