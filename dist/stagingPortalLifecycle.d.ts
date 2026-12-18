import type { PrepareStagingPortalProjectAccess, StagingPortalPreparedProjectAccess, StagingPortalAction, StagingPortalProject, ValidateStagingPortalAccess } from './StagingPortal';
export type RememberedStagingAccessResult = 'granted' | 'expired' | 'failed';
export declare function validateRememberedStagingAccess(legacyAccessGranted: boolean, validateAccess?: ValidateStagingPortalAccess): Promise<RememberedStagingAccessResult>;
export declare function resolvePreparedProjectAccess(project: StagingPortalProject, prepareProjectAccess?: PrepareStagingPortalProjectAccess, action?: StagingPortalAction): Promise<StagingPortalPreparedProjectAccess | null>;
export declare function stagingPortalProjectActions(project: StagingPortalProject, defaultLabel: string): readonly StagingPortalAction[];
export declare function millisecondsUntilProjectAccessRefresh(expiresAt: number, now?: number): number;
