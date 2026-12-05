import { useEffect } from 'react';

export const SITE_NAME = 'Game Parlour';

/**
 * Set document.title for the current screen (WCAG 2.4.2). Screen readers
 * announce it on navigation, and it's what players see on a background tab.
 */
export default function usePageTitle(title) {
  useEffect(() => {
    if (!title) return;
    document.title = title.includes(SITE_NAME) ? title : `${title} · ${SITE_NAME}`;
  }, [title]);
}
