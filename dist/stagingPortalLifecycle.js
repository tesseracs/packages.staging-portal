export async function validateRememberedStagingAccess(legacyAccessGranted, validateAccess) {
    if (!validateAccess)
        return legacyAccessGranted ? 'granted' : 'expired';
    try {
        return (await validateAccess()) ? 'granted' : 'expired';
    }
    catch {
        return 'failed';
    }
}
export async function resolvePreparedProjectAccess(project, prepareProjectAccess, action) {
    if (!prepareProjectAccess) {
        return {
            href: action?.href || project.href,
        };
    }
    const prepared = await prepareProjectAccess(project, action);
    if (!prepared)
        return null;
    if (!prepared.href.trim())
        throw new Error('Prepared project access must include a usable href.');
    return {
        href: prepared.href.trim(),
        expiresAt: prepared.expiresAt,
    };
}
export function stagingPortalProjectActions(project, defaultLabel) {
    return project.actions?.length
        ? project.actions
        : [{ label: defaultLabel, href: project.href }];
}
export function millisecondsUntilProjectAccessRefresh(expiresAt, now = Date.now()) {
    const refreshSkewMs = 15_000;
    return Math.max(1_000, expiresAt - now - refreshSkewMs);
}
