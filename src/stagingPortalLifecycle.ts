import type {
  PrepareStagingPortalProjectAccess,
  StagingPortalPreparedProjectAccess,
  StagingPortalAction,
  StagingPortalProject,
  ValidateStagingPortalAccess,
} from './StagingPortal';

export type RememberedStagingAccessResult = 'granted' | 'expired' | 'failed';

export async function validateRememberedStagingAccess(
  legacyAccessGranted: boolean,
  validateAccess?: ValidateStagingPortalAccess,
): Promise<RememberedStagingAccessResult> {
  if (!validateAccess) return legacyAccessGranted ? 'granted' : 'expired';

  try {
    return (await validateAccess()) ? 'granted' : 'expired';
  } catch {
    return 'failed';
  }
}

export async function resolvePreparedProjectAccess(
  project: StagingPortalProject,
  prepareProjectAccess?: PrepareStagingPortalProjectAccess,
  action?: StagingPortalAction,
): Promise<StagingPortalPreparedProjectAccess | null> {
  if (!prepareProjectAccess) {
    return {
      href: action?.href || project.href,
    };
  }

  const prepared = await prepareProjectAccess(project, action);
  if (!prepared) return null;
  if (!prepared.href.trim()) throw new Error('Prepared project access must include a usable href.');
  return {
    href: prepared.href.trim(),
    expiresAt: prepared.expiresAt,
  };
}

export function stagingPortalProjectActions(project: StagingPortalProject, defaultLabel: string) {
  return project.actions?.length
    ? project.actions
    : [{ label: defaultLabel, href: project.href }];
}

export function millisecondsUntilProjectAccessRefresh(expiresAt: number, now = Date.now()) {
  const refreshSkewMs = 15_000;
  return Math.max(1_000, expiresAt - now - refreshSkewMs);
}
