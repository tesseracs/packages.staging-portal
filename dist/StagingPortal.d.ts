export type StagingPortalProject = {
    id: string;
    version: string;
    build: string;
    href: string;
    actions?: readonly StagingPortalAction[];
    variant?: 'primary' | 'secondary' | 'qr';
    qrData?: string;
    downloads?: readonly StagingPortalDownload[];
};
export type StandardStagingProjectId = 'web' | 'desktop' | 'mobile' | 'logotypeLab';
export type StagingProjectVersion = {
    version: string;
    build: string;
};
export type StandardStagingProjectVersions = {
    web: StagingProjectVersion;
    desktop: StagingProjectVersion | Partial<Record<'windows' | 'linux' | 'macos', StagingProjectVersion>>;
    mobile: StagingProjectVersion;
    logotypeLab?: StagingProjectVersion;
};
export type StandardStagingProjectHrefs = {
    web: string;
    desktop?: string;
    desktopInstallers?: {
        windows?: string | StandardStagingInstallerHref;
        linux?: string | StandardStagingInstallerHref;
        macos?: string | StandardStagingInstallerHref;
    };
    mobile: string;
    mobileQrData?: string;
    logotypeLab?: string;
};
export type StandardStagingInstallerHref = {
    href: string;
    version?: string;
    build?: string;
    packageName?: string;
    label?: string;
};
export type StagingPortalAction = {
    label: string;
    href: string;
};
export type StagingPortalDownload = {
    id: string;
    label: string;
    href?: string;
    version: string;
    build: string;
    packageName?: string;
    available?: boolean;
};
export type StagingPortalPreparedProjectAccess = {
    href: string;
    /** Unix epoch milliseconds. The portal refreshes shortly before this time. */
    expiresAt?: number;
};
export type ValidateStagingPortalAccess = () => Promise<boolean>;
export type AuthenticateStagingPortalAccess = (credentials: {
    username: string;
    password: string;
}) => Promise<boolean>;
export type PrepareStagingPortalProjectAccess = (project: StagingPortalProject, action?: StagingPortalAction) => Promise<StagingPortalPreparedProjectAccess | null>;
export type StagingPortalTexts = {
    languageNames: Record<string, string>;
    badge: string;
    title: string;
    subtitle: string;
    loginTitle: string;
    usernamePlaceholder: string;
    passwordPlaceholder: string;
    checking: string;
    enter: string;
    wrongCredentials: string;
    verifyError: string;
    secureUnavailable: string;
    validatingAccess?: string;
    preparingLaunch?: string;
    launchError?: string;
    languageLabel: string;
    version: (version: string, build: string) => string;
    projects: Record<string, {
        title: string;
        text: string;
        actionLabel: string;
        qrLabel?: string;
    }>;
};
export type StagingPortalTheme = {
    background?: string;
    surface?: string;
    text?: string;
    mutedText?: string;
    border?: string;
    primary?: string;
    primaryText?: string;
    secondary?: string;
    secondaryText?: string;
    inputBackground?: string;
    danger?: string;
};
export type StagingPortalConfig = {
    brand: string;
    organizationSlug: string;
    stage: string;
    passwordSha256ByStage: Record<string, string>;
    accessStorageKey: string;
    languageStorageKey: string;
    supportedLanguageCodes: readonly string[];
    defaultLanguageCode?: string;
    textsByLanguage: Record<string, StagingPortalTexts>;
    projects: readonly StagingPortalProject[];
    theme?: StagingPortalTheme;
    /** Project opened after remembered access validation or a successful login. */
    autoOpenProjectId?: string;
    /** Validate or refresh a server-owned browser session, normally an HttpOnly cookie. */
    validateAccess?: ValidateStagingPortalAccess;
    /** Authenticate without persisting credentials in browser storage. */
    authenticateAccess?: AuthenticateStagingPortalAccess;
    /** Mint short-lived, project-scoped launch access for links and QR codes. */
    prepareProjectAccess?: PrepareStagingPortalProjectAccess;
};
export declare function createStandardStagingProjects({ hrefs, versions, }: {
    hrefs: StandardStagingProjectHrefs;
    versions: StandardStagingProjectVersions;
}): readonly StagingPortalProject[];
export declare function StagingPortal({ config }: {
    config: StagingPortalConfig;
}): import("react/jsx-runtime").JSX.Element;
export declare function stagingUsername(config: Pick<StagingPortalConfig, 'organizationSlug'>): string;
export declare function stagingPasswordSha256(config: Pick<StagingPortalConfig, 'passwordSha256ByStage' | 'stage'>): string;
export declare function hasStagingAccess(config: StagingPortalConfig): boolean;
export declare function readPreferredLanguageCode(config: StagingPortalConfig): string;
export declare function writePreferredLanguageCode(config: StagingPortalConfig, languageCode: string): void;
