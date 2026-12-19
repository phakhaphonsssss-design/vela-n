// `/?action=...`: what a home-screen shortcut or a shared photo asks the app to open. Pure.

const LAUNCH_ACTIONS = ['mood', 'task', 'habit', 'photo', 'share-failed'] as const;
export type LaunchAction = (typeof LAUNCH_ACTIONS)[number];

/** The action in `href` (null if none or unknown) and the same address without it; other parameters (?demo=1) stay. */
export function readLaunchAction(href: string): { action: LaunchAction | null; cleanUrl: string } {
  const url = new URL(href);
  const value = url.searchParams.get('action');
  url.searchParams.delete('action');
  return {
    action: LAUNCH_ACTIONS.find((a) => a === value) ?? null,
    cleanUrl: url.pathname + url.search + url.hash,
  };
}
