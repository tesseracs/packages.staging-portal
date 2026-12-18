import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Image, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions, } from 'react-native';
import { millisecondsUntilProjectAccessRefresh, resolvePreparedProjectAccess, stagingPortalProjectActions, validateRememberedStagingAccess, } from './stagingPortalLifecycle';
export function createStandardStagingProjects({ hrefs, versions, }) {
    const projects = [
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
    const desktopDownloads = createDesktopInstallerDownloads(hrefs.desktopInstallers || (hrefs.desktop ? { windows: hrefs.desktop } : {}), versions.desktop);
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
];
function createDesktopInstallerDownloads(installers, versions) {
    const downloads = [];
    for (const platform of desktopInstallerPlatforms) {
        const input = installers[platform.id];
        if (!input)
            continue;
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
function versionForDesktopPlatform(versions, platformId) {
    if ('version' in versions)
        return versions;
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
};
export function StagingPortal({ config }) {
    const theme = { ...defaultTheme, ...(config.theme || {}) };
    const styles = useMemo(() => createStyles(theme), [theme]);
    const { width } = useWindowDimensions();
    const compact = width < 720;
    const [languageCode, setLanguageCode] = useState(() => readPreferredLanguageCode(config));
    const text = textsForLanguage(config, languageCode);
    const [accessState, setAccessState] = useState(() => config.validateAccess ? 'checking' : readStagingAccess(config) ? 'granted' : 'locked');
    const [username, setUsername] = useState(stagingUsername(config));
    const [password, setPassword] = useState('');
    const [message, setMessage] = useState(null);
    const [submitting, setSubmitting] = useState(false);
    const expireAccess = useCallback(() => {
        clearStagingAccess(config);
        setMessage(null);
        setAccessState('locked');
    }, [config.accessStorageKey]);
    useEffect(() => {
        if (!config.validateAccess)
            return;
        let active = true;
        clearStagingAccess(config);
        void validateRememberedStagingAccess(false, config.validateAccess).then((result) => {
            if (!active)
                return;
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
        if (submitting)
            return;
        setSubmitting(true);
        try {
            let accepted = false;
            if (config.authenticateAccess) {
                accepted = await config.authenticateAccess({ username: username.trim(), password });
            }
            else {
                const passwordHash = await sha256(password);
                accepted = username.trim().toLowerCase() === stagingUsername(config)
                    && passwordHash === stagingPasswordSha256(config);
            }
            if (!accepted) {
                setMessage(text.wrongCredentials);
                return;
            }
            if (!config.authenticateAccess)
                globalThis.localStorage?.setItem(config.accessStorageKey, 'ok');
            setAccessState('granted');
            setPassword('');
            setMessage(null);
        }
        catch {
            setMessage(text.verifyError);
        }
        finally {
            setSubmitting(false);
        }
    }
    const openPath = useCallback((path) => {
        globalThis.location.assign(path);
    }, []);
    function selectLanguage(nextLanguageCode) {
        writePreferredLanguageCode(config, nextLanguageCode);
        setLanguageCode(readPreferredLanguageCode(config));
    }
    return (_jsx(SafeAreaView, { style: styles.root, children: _jsx(ScrollView, { contentContainerStyle: [styles.scrollContent, compact ? styles.scrollContentCompact : null], keyboardShouldPersistTaps: "handled", children: _jsxs(View, { style: [styles.shell, compact ? styles.shellCompact : null], children: [_jsxs(View, { style: [styles.header, compact ? styles.headerCompact : null], children: [_jsx(Text, { style: styles.brand, children: config.brand }), _jsxs(View, { style: [styles.headerActions, compact ? styles.headerActionsCompact : null], children: [_jsx(View, { accessibilityLabel: text.languageLabel, style: styles.languageToggle, children: config.supportedLanguageCodes.map((code) => {
                                            const active = languageCode === code;
                                            return (_jsx(Pressable, { accessibilityRole: "button", onPress: () => selectLanguage(code), style: [styles.languageButton, active ? styles.languageButtonActive : null], children: _jsx(Text, { style: [styles.languageButtonText, active ? styles.languageButtonTextActive : null], children: text.languageNames[code] || code }) }, code));
                                        }) }), _jsx(Text, { style: styles.badge, children: text.badge })] })] }), _jsxs(View, { style: [styles.hero, compact ? styles.heroCompact : null], children: [_jsx(Text, { style: [styles.title, compact ? styles.titleCompact : null], children: text.title }), _jsx(Text, { style: [styles.subtitle, compact ? styles.subtitleCompact : null], children: text.subtitle })] }), accessState === 'checking' ? (_jsx(View, { style: styles.loginPanel, children: _jsx(Text, { style: styles.panelTitle, children: text.validatingAccess || text.checking }) })) : accessState === 'granted' ? (_jsx(View, { style: [styles.grid, compact ? styles.gridCompact : null], children: config.projects.map((project) => (_jsx(ProjectCard, { compact: compact, autoOpen: config.autoOpenProjectId === project.id, openPath: openPath, onAccessExpired: expireAccess, prepareProjectAccess: config.prepareProjectAccess, project: project, styles: styles, text: text }, project.id))) })) : (_jsxs(View, { style: styles.loginPanel, children: [_jsx(Text, { style: styles.panelTitle, children: text.loginTitle }), _jsx(TextInput, { autoCapitalize: "none", autoComplete: "username", onChangeText: setUsername, placeholder: text.usernamePlaceholder, placeholderTextColor: "#7f748c", style: styles.input, textContentType: "username", value: username }), _jsx(TextInput, { autoCapitalize: "none", autoComplete: "current-password", onChangeText: setPassword, onSubmitEditing: () => void unlock(), placeholder: text.passwordPlaceholder, placeholderTextColor: "#7f748c", secureTextEntry: true, style: styles.input, textContentType: "password", value: password }), message ? _jsx(Text, { style: styles.errorText, children: message }) : null, _jsx(Pressable, { accessibilityRole: "button", disabled: submitting, onPress: () => void unlock(), style: [styles.primaryButton, submitting ? styles.disabledButton : null], children: _jsx(Text, { style: styles.primaryButtonText, children: submitting ? text.checking : text.enter }) })] }))] }) }) }));
}
function ProjectCard({ autoOpen, compact, openPath, onAccessExpired, prepareProjectAccess, project, styles, text, }) {
    const copy = text.projects[project.id];
    const hasDownloads = Boolean(project.downloads?.length);
    const actions = useMemo(() => stagingPortalProjectActions(project, copy?.actionLabel || ''), [copy?.actionLabel, project]);
    const defaultAction = actions[0];
    const [preparedAccess, setPreparedAccess] = useState(() => prepareProjectAccess ? null : { href: project.href });
    const [preparedAction, setPreparedAction] = useState();
    const [preparing, setPreparing] = useState(Boolean(prepareProjectAccess) && !hasDownloads);
    const [preparationFailed, setPreparationFailed] = useState(false);
    const prepare = useCallback(async (openWhenReady, action) => {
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
            if (openWhenReady)
                openPath(nextAccess.href);
        }
        catch {
            setPreparationFailed(true);
        }
        finally {
            setPreparing(false);
        }
    }, [onAccessExpired, openPath, prepareProjectAccess, project]);
    useEffect(() => {
        if (hasDownloads || (!prepareProjectAccess && !autoOpen))
            return;
        void prepare(autoOpen, defaultAction);
    }, [autoOpen, defaultAction, hasDownloads, prepare, prepareProjectAccess]);
    useEffect(() => {
        if (hasDownloads || !prepareProjectAccess || !preparedAccess?.expiresAt)
            return;
        const timer = setTimeout(() => void prepare(false, preparedAction), millisecondsUntilProjectAccessRefresh(preparedAccess.expiresAt));
        return () => clearTimeout(timer);
    }, [hasDownloads, prepare, prepareProjectAccess, preparedAccess?.expiresAt, preparedAction]);
    if (!copy)
        return null;
    const variant = project.variant || 'secondary';
    const qrData = project.qrData || project.href;
    const qrUrl = qrData
        ? `https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=12&data=${encodeURIComponent(qrData)}`
        : null;
    const actionButtons = (_jsx(View, { style: [styles.actionGrid, compact ? styles.actionGridCompact : null], children: actions.map((action) => (_jsx(Pressable, { accessibilityRole: action.href.startsWith('/') ? 'button' : 'link', disabled: preparing, onPress: () => void prepare(true, action), style: [variant === 'primary' ? styles.primaryButton : styles.secondaryButton, styles.projectAction, preparing ? styles.disabledButton : null], children: _jsx(Text, { style: variant === 'primary' ? styles.primaryButtonText : styles.secondaryButtonText, children: preparing ? text.preparingLaunch || text.checking : action.label }) }, `${action.label}:${action.href}`))) }));
    if (variant === 'qr') {
        return (_jsxs(View, { style: [styles.qrPanel, compact ? styles.qrPanelCompact : null], children: [_jsxs(View, { style: styles.qrCopy, children: [_jsx(Text, { style: styles.panelTitle, children: copy.title }), _jsx(VersionText, { build: project.build, version: project.version, versionText: text.version, styles: styles }), _jsx(Text, { style: styles.panelText, children: copy.text }), qrData ? _jsx(Text, { selectable: true, style: [styles.codeText, compact ? styles.codeTextCompact : null], children: qrData }) : null, preparationFailed ? _jsx(Text, { style: styles.errorText, children: text.launchError || text.verifyError }) : null, actionButtons] }), qrUrl ? _jsx(Image, { accessibilityLabel: copy.qrLabel || copy.title, source: { uri: qrUrl }, style: [styles.qr, compact ? styles.qrCompact : null] }) : null] }));
    }
    if (project.downloads?.length) {
        return (_jsxs(View, { style: styles.panel, children: [_jsx(Text, { style: styles.panelTitle, children: copy.title }), _jsx(VersionText, { build: project.build, version: project.version, versionText: text.version, styles: styles }), _jsx(Text, { style: styles.panelText, children: copy.text }), _jsx(View, { style: [styles.actionGrid, compact ? styles.actionGridCompact : null], children: project.downloads.map((download) => {
                        const enabled = download.available !== false && Boolean(download.href);
                        return (_jsxs(Pressable, { accessibilityLabel: `${copy.actionLabel} ${download.label}`, accessibilityRole: enabled ? 'link' : 'button', disabled: !enabled, onPress: enabled ? () => openPath(download.href) : undefined, style: [styles.secondaryButton, styles.downloadButton, !enabled ? styles.disabledButton : null], children: [_jsx(Text, { style: styles.secondaryButtonText, children: download.label }), _jsx(Text, { style: styles.downloadMeta, children: text.version(download.version, download.build) }), download.packageName ? _jsx(Text, { style: styles.downloadMeta, children: download.packageName }) : null] }, download.id));
                    }) })] }));
    }
    return (_jsxs(View, { style: styles.panel, children: [_jsx(Text, { style: styles.panelTitle, children: copy.title }), _jsx(VersionText, { build: project.build, version: project.version, versionText: text.version, styles: styles }), _jsx(Text, { style: styles.panelText, children: copy.text }), preparationFailed ? _jsx(Text, { style: styles.errorText, children: text.launchError || text.verifyError }) : null, actionButtons] }));
}
function VersionText({ build, styles, version, versionText, }) {
    const shortBuild = build.length > 12 ? build.slice(0, 12) : build;
    return _jsx(Text, { selectable: true, style: styles.versionText, children: versionText(version, shortBuild) });
}
export function stagingUsername(config) {
    return config.organizationSlug.trim().toLowerCase();
}
export function stagingPasswordSha256(config) {
    return config.passwordSha256ByStage[config.stage] || '';
}
export function hasStagingAccess(config) {
    return readStagingAccess(config);
}
function readStagingAccess(config) {
    return globalThis.localStorage?.getItem(config.accessStorageKey) === 'ok';
}
function clearStagingAccess(config) {
    globalThis.localStorage?.removeItem(config.accessStorageKey);
}
export function readPreferredLanguageCode(config) {
    return normalizeLanguageCode(config, globalThis.localStorage?.getItem(config.languageStorageKey) ?? detectLocalLanguageCode());
}
export function writePreferredLanguageCode(config, languageCode) {
    globalThis.localStorage?.setItem(config.languageStorageKey, normalizeLanguageCode(config, languageCode));
}
function textsForLanguage(config, languageCode) {
    return config.textsByLanguage[normalizeLanguageCode(config, languageCode)] || config.textsByLanguage[config.defaultLanguageCode || 'en'];
}
function normalizeLanguageCode(config, value) {
    const fallback = config.defaultLanguageCode || config.supportedLanguageCodes[0] || 'en';
    return config.supportedLanguageCodes.includes(String(value || '')) ? String(value) : fallback;
}
function detectLocalLanguageCode() {
    const nav = typeof navigator === 'undefined' ? undefined : navigator;
    const languages = Array.isArray(nav?.languages) ? nav.languages : [];
    const language = typeof nav?.language === 'string' ? [nav.language] : [];
    const intlLocale = Intl.DateTimeFormat().resolvedOptions().locale;
    return [...languages, ...language, intlLocale]
        .filter((value) => Boolean(value))
        .map((locale) => locale.toLowerCase().split(/[-_]/)[0])[0];
}
async function sha256(value) {
    if (!globalThis.crypto?.subtle) {
        throw new Error('Secure password verification is not available in this browser.');
    }
    const bytes = new TextEncoder().encode(value);
    const hash = await globalThis.crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(hash))
        .map((byte) => byte.toString(16).padStart(2, '0'))
        .join('');
}
function createStyles(theme) {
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
