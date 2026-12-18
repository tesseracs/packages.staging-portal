import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Image,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import {
  millisecondsUntilProjectAccessRefresh,
  resolvePreparedProjectAccess,
  stagingPortalProjectActions,
  validateRememberedStagingAccess,
} from './stagingPortalLifecycle';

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

export type StagingProjectVersion = { version: string; build: string };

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

export type PrepareStagingPortalProjectAccess = (
  project: StagingPortalProject,
  action?: StagingPortalAction,
) => Promise<StagingPortalPreparedProjectAccess | null>;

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
  projects: Record<
    string,
    {
      title: string;
      text: string;
      actionLabel: string;
      qrLabel?: string;
    }
  >;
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

export function createStandardStagingProjects({
  hrefs,
  versions,
}: {
  hrefs: StandardStagingProjectHrefs;
  versions: StandardStagingProjectVersions;
}): readonly StagingPortalProject[] {
  const projects: StagingPortalProject[] = [
    {
      id: 'web',
      href: hrefs.web,
      version: versions.web.version,
      build: versions.web.build,
      variant: 'primary',
    },
    {
      id: 'mobile',
      href: hrefs.mobile,
      qrData: hrefs.mobileQrData || hrefs.mobile,
      version: versions.mobile.version,
      build: versions.mobile.build,
      variant: 'qr',
    },
  ];

  const desktopDownloads = createDesktopInstallerDownloads(
    hrefs.desktopInstallers || (hrefs.desktop ? { windows: hrefs.desktop } : {}),
    versions.desktop,
  );
  if (desktopDownloads[0]?.href) {
    projects.splice(1, 0, {
      id: 'desktop',
      href: desktopDownloads[0].href,
      version: desktopDownloads[0].version,
      build: desktopDownloads[0].build,
      variant: 'secondary',
      downloads: desktopDownloads,
    });
  }

  if (hrefs.logotypeLab && versions.logotypeLab) {
    projects.push({
      id: 'logotypeLab',
      href: hrefs.logotypeLab,
      version: versions.logotypeLab.version,
      build: versions.logotypeLab.build,
      variant: 'secondary',
    });
  }

  return projects;
}

const desktopInstallerPlatforms = [
  { id: 'windows', label: 'Windows', packageName: 'TesseracsInstaller.exe' },
  { id: 'linux', label: 'Linux', packageName: 'tesseracs-installer.AppImage' },
  { id: 'macos', label: 'macOS', packageName: 'TesseracsInstaller.pkg' },
] as const;

function createDesktopInstallerDownloads(
  installers: NonNullable<StandardStagingProjectHrefs['desktopInstallers']>,
  versions: StandardStagingProjectVersions['desktop'],
): readonly StagingPortalDownload[] {
  const downloads: StagingPortalDownload[] = [];
  for (const platform of desktopInstallerPlatforms) {
    const input = installers[platform.id];
    if (!input) continue;
    const installer = typeof input === 'string' ? { href: input } : input;
    const version = versionForDesktopPlatform(versions, platform.id);
    downloads.push({
      id: platform.id,
      label: installer.label || platform.label,
      href: installer.href,
      available: Boolean(installer.href),
      version: installer.version || version.version,
      build: installer.build || version.build,
      packageName: installer.packageName || platform.packageName,
    });
  }
  return downloads;
}

function versionForDesktopPlatform(
  versions: StandardStagingProjectVersions['desktop'],
  platformId: 'windows' | 'linux' | 'macos',
) {
  if ('version' in versions) return versions;
  return versions[platformId] || { version: '', build: '' };
}

const defaultTheme = {
  background: '#f7f4ec',
  surface: '#ffffff',
  text: '#17131f',
  mutedText: '#5f5769',
  border: '#ddd5e7',
  primary: '#b800ff',
  primaryText: '#16091d',
  secondary: '#17131f',
  secondaryText: '#ffffff',
  inputBackground: '#f4f0fa',
  danger: '#d72655',
} satisfies Required<StagingPortalTheme>;

export function StagingPortal({ config }: { config: StagingPortalConfig }) {
  const theme = { ...defaultTheme, ...(config.theme || {}) };
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { width } = useWindowDimensions();
  const compact = width < 720;
  const [languageCode, setLanguageCode] = useState(() => readPreferredLanguageCode(config));
  const text = textsForLanguage(config, languageCode);
  const [accessState, setAccessState] = useState<'checking' | 'granted' | 'locked'>(() =>
    config.validateAccess ? 'checking' : readStagingAccess(config) ? 'granted' : 'locked',
  );
  const [username, setUsername] = useState(stagingUsername(config));
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const expireAccess = useCallback(() => {
    clearStagingAccess(config);
    setMessage(null);
    setAccessState('locked');
  }, [config.accessStorageKey]);

  useEffect(() => {
    if (!config.validateAccess) return;
    let active = true;
    clearStagingAccess(config);

    void validateRememberedStagingAccess(false, config.validateAccess).then((result) => {
      if (!active) return;
      if (result === 'granted') {
        setMessage(null);
        setAccessState('granted');
        return;
      }

      clearStagingAccess(config);
      setMessage(result === 'failed' ? text.verifyError : null);
      setAccessState('locked');
    });

    return () => {
      active = false;
    };
  }, [config, text.verifyError]);

  async function unlock() {
    if (submitting) return;
    setSubmitting(true);

    try {
      let accepted = false;
      if (config.authenticateAccess) {
        accepted = await config.authenticateAccess({ username: username.trim(), password });
      } else {
        const passwordHash = await sha256(password);
        accepted = username.trim().toLowerCase() === stagingUsername(config)
          && passwordHash === stagingPasswordSha256(config);
      }

      if (!accepted) {
        setMessage(text.wrongCredentials);
        return;
      }

      if (!config.authenticateAccess) globalThis.localStorage?.setItem(config.accessStorageKey, 'ok');
      setAccessState('granted');
      setPassword('');
      setMessage(null);
    } catch {
      setMessage(text.verifyError);
    } finally {
      setSubmitting(false);
    }
  }

  const openPath = useCallback((path: string) => {
    globalThis.location.assign(path);
  }, []);

  function selectLanguage(nextLanguageCode: string) {
    writePreferredLanguageCode(config, nextLanguageCode);
    setLanguageCode(readPreferredLanguageCode(config));
  }

  return (
    <SafeAreaView style={styles.root}>
      <ScrollView contentContainerStyle={[styles.scrollContent, compact ? styles.scrollContentCompact : null]} keyboardShouldPersistTaps="handled">
        <View style={[styles.shell, compact ? styles.shellCompact : null]}>
          <View style={[styles.header, compact ? styles.headerCompact : null]}>
            <Text style={styles.brand}>{config.brand}</Text>
            <View style={[styles.headerActions, compact ? styles.headerActionsCompact : null]}>
              <View accessibilityLabel={text.languageLabel} style={styles.languageToggle}>
                {config.supportedLanguageCodes.map((code) => {
                  const active = languageCode === code;
                  return (
                    <Pressable
                      accessibilityRole="button"
                      key={code}
                      onPress={() => selectLanguage(code)}
                      style={[styles.languageButton, active ? styles.languageButtonActive : null]}
                    >
                      <Text style={[styles.languageButtonText, active ? styles.languageButtonTextActive : null]}>
                        {text.languageNames[code] || code}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              <Text style={styles.badge}>{text.badge}</Text>
            </View>
          </View>

          <View style={[styles.hero, compact ? styles.heroCompact : null]}>
            <Text style={[styles.title, compact ? styles.titleCompact : null]}>{text.title}</Text>
            <Text style={[styles.subtitle, compact ? styles.subtitleCompact : null]}>{text.subtitle}</Text>
          </View>

          {accessState === 'checking' ? (
            <View style={styles.loginPanel}>
              <Text style={styles.panelTitle}>{text.validatingAccess || text.checking}</Text>
            </View>
          ) : accessState === 'granted' ? (
            <View style={[styles.grid, compact ? styles.gridCompact : null]}>
              {config.projects.map((project) => (
                <ProjectCard
                  compact={compact}
                  key={project.id}
                  autoOpen={config.autoOpenProjectId === project.id}
                  openPath={openPath}
                  onAccessExpired={expireAccess}
                  prepareProjectAccess={config.prepareProjectAccess}
                  project={project}
                  styles={styles}
                  text={text}
                />
              ))}
            </View>
          ) : (
            <View style={styles.loginPanel}>
              <Text style={styles.panelTitle}>{text.loginTitle}</Text>
              <TextInput
                autoCapitalize="none"
                autoComplete="username"
                onChangeText={setUsername}
                placeholder={text.usernamePlaceholder}
                placeholderTextColor="#7f748c"
                style={styles.input}
                textContentType="username"
                value={username}
              />
              <TextInput
                autoCapitalize="none"
                autoComplete="current-password"
                onChangeText={setPassword}
                onSubmitEditing={() => void unlock()}
                placeholder={text.passwordPlaceholder}
                placeholderTextColor="#7f748c"
                secureTextEntry
                style={styles.input}
                textContentType="password"
                value={password}
              />
              {message ? <Text style={styles.errorText}>{message}</Text> : null}
              <Pressable accessibilityRole="button" disabled={submitting} onPress={() => void unlock()} style={[styles.primaryButton, submitting ? styles.disabledButton : null]}>
                <Text style={styles.primaryButtonText}>{submitting ? text.checking : text.enter}</Text>
              </Pressable>
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function ProjectCard({
  autoOpen,
  compact,
  openPath,
  onAccessExpired,
  prepareProjectAccess,
  project,
  styles,
  text,
}: {
  autoOpen: boolean;
  compact: boolean;
  openPath: (path: string) => void;
  onAccessExpired: () => void;
  prepareProjectAccess?: PrepareStagingPortalProjectAccess;
  project: StagingPortalProject;
  styles: ReturnType<typeof createStyles>;
  text: StagingPortalTexts;
}) {
  const copy = text.projects[project.id];
  const hasDownloads = Boolean(project.downloads?.length);
  const actions = useMemo(
    () => stagingPortalProjectActions(project, copy?.actionLabel || ''),
    [copy?.actionLabel, project],
  );
  const defaultAction = actions[0];
  const [preparedAccess, setPreparedAccess] = useState<StagingPortalPreparedProjectAccess | null>(() =>
    prepareProjectAccess ? null : { href: project.href },
  );
  const [preparedAction, setPreparedAction] = useState<StagingPortalAction | undefined>();
  const [preparing, setPreparing] = useState(Boolean(prepareProjectAccess) && !hasDownloads);
  const [preparationFailed, setPreparationFailed] = useState(false);

  const prepare = useCallback(async (openWhenReady: boolean, action?: StagingPortalAction) => {
    if (!prepareProjectAccess) {
      openPath(action?.href || project.href);
      return;
    }

    setPreparing(true);
    setPreparationFailed(false);
    try {
      const nextAccess = await resolvePreparedProjectAccess(project, prepareProjectAccess, action);
      if (!nextAccess) {
        onAccessExpired();
        return;
      }
      setPreparedAccess(nextAccess);
      setPreparedAction(action);
      if (openWhenReady) openPath(nextAccess.href);
    } catch {
      setPreparationFailed(true);
    } finally {
      setPreparing(false);
    }
  }, [onAccessExpired, openPath, prepareProjectAccess, project]);

  useEffect(() => {
    if (hasDownloads || (!prepareProjectAccess && !autoOpen)) return;
    void prepare(autoOpen, defaultAction);
  }, [autoOpen, defaultAction, hasDownloads, prepare, prepareProjectAccess]);

  useEffect(() => {
    if (hasDownloads || !prepareProjectAccess || !preparedAccess?.expiresAt) return;
    const timer = setTimeout(
      () => void prepare(false, preparedAction),
      millisecondsUntilProjectAccessRefresh(preparedAccess.expiresAt),
    );
    return () => clearTimeout(timer);
  }, [hasDownloads, prepare, prepareProjectAccess, preparedAccess?.expiresAt, preparedAction]);

  if (!copy) return null;
  const variant = project.variant || 'secondary';
  const qrData = project.qrData || project.href;
  const qrUrl = qrData
    ? `https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=12&data=${encodeURIComponent(qrData)}`
    : null;
  const actionButtons = (
    <View style={[styles.actionGrid, compact ? styles.actionGridCompact : null]}>
      {actions.map((action) => (
        <Pressable
          accessibilityRole={action.href.startsWith('/') ? 'button' : 'link'}
          disabled={preparing}
          key={`${action.label}:${action.href}`}
          onPress={() => void prepare(true, action)}
          style={[variant === 'primary' ? styles.primaryButton : styles.secondaryButton, styles.projectAction, preparing ? styles.disabledButton : null]}
        >
          <Text style={variant === 'primary' ? styles.primaryButtonText : styles.secondaryButtonText}>
            {preparing ? text.preparingLaunch || text.checking : action.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );

  if (variant === 'qr') {
    return (
      <View style={[styles.qrPanel, compact ? styles.qrPanelCompact : null]}>
        <View style={styles.qrCopy}>
          <Text style={styles.panelTitle}>{copy.title}</Text>
          <VersionText build={project.build} version={project.version} versionText={text.version} styles={styles} />
          <Text style={styles.panelText}>{copy.text}</Text>
          {qrData ? <Text selectable style={[styles.codeText, compact ? styles.codeTextCompact : null]}>{qrData}</Text> : null}
          {preparationFailed ? <Text style={styles.errorText}>{text.launchError || text.verifyError}</Text> : null}
          {actionButtons}
        </View>
        {qrUrl ? <Image accessibilityLabel={copy.qrLabel || copy.title} source={{ uri: qrUrl }} style={[styles.qr, compact ? styles.qrCompact : null]} /> : null}
      </View>
    );
  }

  if (project.downloads?.length) {
    return (
      <View style={styles.panel}>
        <Text style={styles.panelTitle}>{copy.title}</Text>
        <VersionText build={project.build} version={project.version} versionText={text.version} styles={styles} />
        <Text style={styles.panelText}>{copy.text}</Text>
        <View style={[styles.actionGrid, compact ? styles.actionGridCompact : null]}>
          {project.downloads.map((download) => {
            const enabled = download.available !== false && Boolean(download.href);
            return (
              <Pressable
                accessibilityLabel={`${copy.actionLabel} ${download.label}`}
                accessibilityRole={enabled ? 'link' : 'button'}
                disabled={!enabled}
                key={download.id}
                onPress={enabled ? () => openPath(download.href as string) : undefined}
                style={[styles.secondaryButton, styles.downloadButton, !enabled ? styles.disabledButton : null]}
              >
                <Text style={styles.secondaryButtonText}>{download.label}</Text>
                <Text style={styles.downloadMeta}>{text.version(download.version, download.build)}</Text>
                {download.packageName ? <Text style={styles.downloadMeta}>{download.packageName}</Text> : null}
              </Pressable>
            );
          })}
        </View>
      </View>
    );
  }

  return (
    <View style={styles.panel}>
      <Text style={styles.panelTitle}>{copy.title}</Text>
      <VersionText build={project.build} version={project.version} versionText={text.version} styles={styles} />
      <Text style={styles.panelText}>{copy.text}</Text>
      {preparationFailed ? <Text style={styles.errorText}>{text.launchError || text.verifyError}</Text> : null}
      {actionButtons}
    </View>
  );
}

function VersionText({
  build,
  styles,
  version,
  versionText,
}: {
  build: string;
  styles: ReturnType<typeof createStyles>;
  version: string;
  versionText: (version: string, build: string) => string;
}) {
  const shortBuild = build.length > 12 ? build.slice(0, 12) : build;
  return <Text selectable style={styles.versionText}>{versionText(version, shortBuild)}</Text>;
}

export function stagingUsername(config: Pick<StagingPortalConfig, 'organizationSlug'>) {
  return config.organizationSlug.trim().toLowerCase();
}

export function stagingPasswordSha256(config: Pick<StagingPortalConfig, 'passwordSha256ByStage' | 'stage'>) {
  return config.passwordSha256ByStage[config.stage] || '';
}

export function hasStagingAccess(config: StagingPortalConfig) {
  return readStagingAccess(config);
}

function readStagingAccess(config: StagingPortalConfig) {
  return globalThis.localStorage?.getItem(config.accessStorageKey) === 'ok';
}

function clearStagingAccess(config: StagingPortalConfig) {
  globalThis.localStorage?.removeItem(config.accessStorageKey);
}

export function readPreferredLanguageCode(config: StagingPortalConfig) {
  return normalizeLanguageCode(config, globalThis.localStorage?.getItem(config.languageStorageKey) ?? detectLocalLanguageCode());
}

export function writePreferredLanguageCode(config: StagingPortalConfig, languageCode: string) {
  globalThis.localStorage?.setItem(config.languageStorageKey, normalizeLanguageCode(config, languageCode));
}

function textsForLanguage(config: StagingPortalConfig, languageCode: string) {
  return config.textsByLanguage[normalizeLanguageCode(config, languageCode)] || config.textsByLanguage[config.defaultLanguageCode || 'en'];
}

function normalizeLanguageCode(config: StagingPortalConfig, value: string | null | undefined) {
  const fallback = config.defaultLanguageCode || config.supportedLanguageCodes[0] || 'en';
  return config.supportedLanguageCodes.includes(String(value || '')) ? String(value) : fallback;
}

function detectLocalLanguageCode() {
  const nav = typeof navigator === 'undefined' ? undefined : navigator;
  const languages = Array.isArray(nav?.languages) ? nav.languages : [];
  const language = typeof nav?.language === 'string' ? [nav.language] : [];
  const intlLocale = Intl.DateTimeFormat().resolvedOptions().locale;
  return [...languages, ...language, intlLocale]
    .filter((value): value is string => Boolean(value))
    .map((locale) => locale.toLowerCase().split(/[-_]/)[0])[0];
}

async function sha256(value: string) {
  if (!globalThis.crypto?.subtle) {
    throw new Error('Secure password verification is not available in this browser.');
  }
  const bytes = new TextEncoder().encode(value);
  const hash = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

function createStyles(theme: Required<StagingPortalTheme>) {
  return StyleSheet.create({
    root: {
      backgroundColor: theme.background,
      flex: 1,
    },
    scrollContent: {
      flexGrow: 1,
    },
    scrollContentCompact: {
      paddingBottom: 24,
    },
    shell: {
      alignSelf: 'center',
      gap: 22,
      maxWidth: 980,
      paddingHorizontal: 22,
      paddingVertical: 26,
      width: '100%',
    },
    shellCompact: {
      gap: 16,
      paddingHorizontal: 14,
      paddingVertical: 16,
    },
    header: {
      alignItems: 'center',
      flexDirection: 'row',
      gap: 12,
      justifyContent: 'space-between',
    },
    headerCompact: {
      alignItems: 'flex-start',
      flexDirection: 'column',
    },
    headerActions: {
      alignItems: 'center',
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 10,
      justifyContent: 'flex-end',
    },
    headerActionsCompact: {
      justifyContent: 'flex-start',
      width: '100%',
    },
    brand: {
      color: theme.text,
      fontSize: 38,
      fontWeight: '900',
    },
    badge: {
      backgroundColor: theme.secondary,
      borderRadius: 8,
      color: theme.secondaryText,
      fontSize: 13,
      fontWeight: '900',
      overflow: 'hidden',
      paddingHorizontal: 12,
      paddingVertical: 8,
      textTransform: 'uppercase',
    },
    languageToggle: {
      backgroundColor: theme.surface,
      borderColor: theme.border,
      borderRadius: 8,
      borderWidth: 1,
      flexDirection: 'row',
      overflow: 'hidden',
    },
    languageButton: {
      justifyContent: 'center',
      minHeight: 38,
      paddingHorizontal: 12,
    },
    languageButtonActive: {
      backgroundColor: theme.secondary,
    },
    languageButtonText: {
      color: theme.mutedText,
      fontSize: 13,
      fontWeight: '900',
    },
    languageButtonTextActive: {
      color: theme.secondaryText,
    },
    hero: {
      gap: 8,
      maxWidth: 680,
    },
    heroCompact: {
      maxWidth: '100%',
    },
    title: {
      color: theme.text,
      fontSize: 48,
      fontWeight: '900',
      lineHeight: 54,
    },
    titleCompact: {
      fontSize: 34,
      lineHeight: 39,
    },
    subtitle: {
      color: theme.mutedText,
      fontSize: 20,
      fontWeight: '800',
      lineHeight: 27,
    },
    subtitleCompact: {
      fontSize: 16,
      lineHeight: 22,
    },
    grid: {
      display: 'flex',
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 14,
    },
    gridCompact: {
      flexDirection: 'column',
      flexWrap: 'nowrap',
    },
    panel: {
      backgroundColor: theme.surface,
      borderColor: theme.border,
      borderRadius: 8,
      borderWidth: 1,
      flexBasis: 260,
      flexGrow: 1,
      gap: 14,
      padding: 18,
    },
    qrPanel: {
      alignItems: 'center',
      backgroundColor: theme.surface,
      borderColor: theme.border,
      borderRadius: 8,
      borderWidth: 1,
      flexBasis: 420,
      flexDirection: 'row',
      flexGrow: 1,
      gap: 16,
      justifyContent: 'space-between',
      padding: 18,
    },
    qrPanelCompact: {
      alignItems: 'stretch',
      flexBasis: 'auto',
      flexDirection: 'column',
    },
    qrCopy: {
      flex: 1,
      gap: 10,
      minWidth: 190,
    },
    loginPanel: {
      backgroundColor: theme.surface,
      borderColor: theme.border,
      borderRadius: 8,
      borderWidth: 1,
      gap: 14,
      maxWidth: 430,
      padding: 18,
      width: '100%',
    },
    panelTitle: {
      color: theme.text,
      fontSize: 22,
      fontWeight: '900',
    },
    panelText: {
      color: theme.mutedText,
      fontSize: 15,
      fontWeight: '800',
      lineHeight: 21,
    },
    actionGrid: {
      alignItems: 'stretch',
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 10,
      width: '100%',
    },
    actionGridCompact: {
      flexDirection: 'column',
      flexWrap: 'nowrap',
    },
    projectAction: {
      flexBasis: 160,
      flexGrow: 1,
      flexShrink: 1,
    },
    downloadButton: {
      flexBasis: 150,
      flexGrow: 1,
      gap: 4,
    },
    downloadMeta: {
      color: theme.secondaryText,
      fontSize: 11,
      fontWeight: '700',
      opacity: 0.8,
    },
    versionText: {
      color: '#7f748c',
      fontSize: 13,
      fontWeight: '900',
    },
    input: {
      backgroundColor: theme.inputBackground,
      borderColor: theme.border,
      borderRadius: 8,
      borderWidth: 1,
      color: theme.text,
      fontSize: 18,
      minHeight: 58,
      paddingHorizontal: 16,
    },
    primaryButton: {
      alignItems: 'center',
      backgroundColor: theme.primary,
      borderRadius: 8,
      justifyContent: 'center',
      minHeight: 56,
      paddingHorizontal: 18,
    },
    primaryButtonText: {
      color: theme.primaryText,
      fontSize: 16,
      fontWeight: '900',
    },
    disabledButton: {
      opacity: 0.45,
    },
    secondaryButton: {
      alignItems: 'center',
      backgroundColor: theme.secondary,
      borderRadius: 8,
      justifyContent: 'center',
      minHeight: 56,
      paddingHorizontal: 18,
    },
    secondaryButtonText: {
      color: theme.secondaryText,
      fontSize: 16,
      fontWeight: '900',
    },
    codeText: {
      backgroundColor: theme.inputBackground,
      borderColor: theme.border,
      borderRadius: 8,
      borderWidth: 1,
      color: theme.text,
      fontSize: 13,
      fontWeight: '900',
      padding: 10,
    },
    codeTextCompact: {
      fontSize: 11,
    },
    qr: {
      backgroundColor: theme.surface,
      borderRadius: 8,
      height: 190,
      width: 190,
    },
    qrCompact: {
      alignSelf: 'center',
      height: 160,
      width: 160,
    },
    errorText: {
      color: theme.danger,
      fontSize: 14,
      fontWeight: '900',
    },
  });
}
