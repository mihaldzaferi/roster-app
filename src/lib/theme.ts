import { useColorScheme } from 'react-native';

const light = {
  bg: '#f5f4f0',
  panel: '#ffffff',
  sunk: '#efede8',
  raised: '#ffffff',
  ink: '#1b1a18',
  mute: '#6d6961',
  faint: '#9b968d',
  line: '#e3e0d9',
  acc: '#4b3fd1',
  accSoft: '#ecebfb',
  onAcc: '#ffffff',
  ok: '#1d855a',
  okSoft: '#e3f3ea',
  warn: '#a86400',
  warnSoft: '#fbf0dc',
  bad: '#c0392f',
  badSoft: '#fbe6e3',
  hold: '#7a3fb0',
  holdSoft: '#f1e7fa',
};

const dark: typeof light = {
  bg: '#131312',
  panel: '#1c1b19',
  sunk: '#262522',
  raised: '#3a3835',
  ink: '#eeebe4',
  mute: '#a19c92',
  faint: '#77736b',
  line: '#2f2d2a',
  acc: '#8d84ff',
  accSoft: '#27254a',
  onAcc: '#ffffff',
  ok: '#4dc48b',
  okSoft: '#173026',
  warn: '#e3a53c',
  warnSoft: '#352914',
  bad: '#f07b72',
  badSoft: '#3a1e1b',
  hold: '#c197ee',
  holdSoft: '#2e2140',
};

export type Colors = typeof light;

export function useColors(): Colors {
  return useColorScheme() === 'dark' ? dark : light;
}

export type Tone = 'neutral' | 'acc' | 'ok' | 'warn' | 'bad' | 'hold' | 'plain';

export function toneColors(c: Colors, tone: Tone): { fg: string; bg: string } {
  switch (tone) {
    case 'acc':
      return { fg: c.acc, bg: c.accSoft };
    case 'ok':
      return { fg: c.ok, bg: c.okSoft };
    case 'warn':
      return { fg: c.warn, bg: c.warnSoft };
    case 'bad':
      return { fg: c.bad, bg: c.badSoft };
    case 'hold':
      return { fg: c.hold, bg: c.holdSoft };
    default:
      return { fg: c.mute, bg: c.sunk };
  }
}
