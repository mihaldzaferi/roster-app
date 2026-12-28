import { Platform, useWindowDimensions } from 'react-native';

/** Browser windows at least this wide get the desktop layout: sidebar, wider pages, forms as dialogs. */
export const DESKTOP_MIN = 900;
export const SIDEBAR_FULL = 256;
/** Icons only, for laptop-sized windows. */
export const SIDEBAR_RAIL = 76;
/** Widest a page's content gets, so lines and cards don't stretch across a big monitor. */
export const PAGE_MAX = 1240;

export function useLayout() {
  const { width } = useWindowDimensions();
  const desktop = Platform.OS === 'web' && width >= DESKTOP_MIN;
  const sidebar = !desktop ? 0 : width >= 1200 ? SIDEBAR_FULL : SIDEBAR_RAIL;
  const content = Math.min(width - sidebar, PAGE_MAX) - 80;
  return {
    desktop,
    rail: sidebar === SIDEBAR_RAIL,
    sidebar,
    /** Enough room for a main column beside a side column. */
    split: desktop && content >= 760,
    /** Columns for grids of cards. */
    cols: !desktop ? 1 : content >= 1000 ? 3 : 2,
  };
}

/** Routes that open over the current page: a dialog on desktop, a sheet on phones. */
const MODAL_ROUTES = ['/new-task', '/new-session', '/calendar-sync', '/new-writer', '/new-song', '/new-contact'];
export const isModalPath = (path: string) => MODAL_ROUTES.includes(path);
