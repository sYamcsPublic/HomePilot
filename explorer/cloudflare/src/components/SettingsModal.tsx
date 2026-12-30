import React, { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import {
  X,
  Wifi,
  WifiOff,
  Camera,
  Copy,
  Clipboard,
  Check,
  AlertCircle,
  Trash2,
  Glasses,
} from 'lucide-react';
import {
  loadConnectionConfig,
  saveConnectionConfig,
  clearConnectionConfig,
  ConnectionConfig,
} from '../services/ConnectionConfig';
import { QRScanner } from './QRScanner';
import { G2RuntimeState } from '../hud/g2-runtime';
import {
  loadAutoScrollSettings,
  saveAutoScrollSettings,
  AutoScrollSettings,
  AutoScrollInterval,
  AutoScrollAmount,
} from '../services/AutoScrollSettings';
import {
  loadG2StartupScreen,
  saveG2StartupScreen,
  loadPwaStartupScreen,
  savePwaStartupScreen,
  StartupScreen,
} from '../services/StartupScreenSettings';
import {
  loadColorTheme,
  saveColorTheme,
  applyColorTheme,
  ColorTheme,
} from '../services/ColorThemeSettings';
import { StorageSection } from './StorageSection';
import { getLocalFileSystemUsage, getSiteStorageUsage } from '../services/StorageUsage';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onReconnect: () => void;
  isBridgeAvailable: boolean;
  g2RuntimeState: G2RuntimeState;
  onStartG2Runtime: () => void;
  onStopG2Runtime: () => void;
  onClearWidgetText: () => Promise<boolean>;
}

const STARTUP_SCREEN_OPTIONS: { value: StartupScreen; label: string }[] = [
  { value: 'home', label: 'ホーム' },
  { value: 'explorer', label: 'エクスプローラー' },
  { value: 'agent', label: 'エージェント' },
  { value: 'history', label: '履歴' },
  { value: 'lastFile', label: '最後に閲覧したファイル' },
];

const StartupScreenRadioGroup: React.FC<{
  name: string;
  value: StartupScreen;
  onChange: (screen: StartupScreen) => void;
}> = ({ name, value, onChange }) => (
  <div className="settings-radio-group settings-radio-group-vertical">
    {STARTUP_SCREEN_OPTIONS.map((opt) => (
      <label key={opt.value} className="settings-radio">
        <input
          type="radio"
          name={name}
          value={opt.value}
          checked={value === opt.value}
          onChange={() => onChange(opt.value)}
        />
        <span>{opt.label}</span>
      </label>
    ))}
  </div>
);

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  onReconnect,
  isBridgeAvailable,
  g2RuntimeState,
  onStartG2Runtime,
  onStopG2Runtime,
  onClearWidgetText,
}) => {
  const [config, setConfig] = useState<ConnectionConfig | null>(null);
  const [showQRScanner, setShowQRScanner] = useState<boolean>(false);
  const [pasteText, setPasteText] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [copied, setCopied] = useState<boolean>(false);
  const [connected, setConnected] = useState<boolean>(false);
  const [autoScrollSettings, setAutoScrollSettings] = useState<AutoScrollSettings>(() => loadAutoScrollSettings());
  const [g2StartupScreen, setG2StartupScreen] = useState<StartupScreen>(() => loadG2StartupScreen());
  const [pwaStartupScreen, setPwaStartupScreen] = useState<StartupScreen>(() => loadPwaStartupScreen());
  const [colorTheme, setColorTheme] = useState<ColorTheme>(() => loadColorTheme());
  const [clearingWidgetText, setClearingWidgetText] = useState<boolean>(false);
  const [widgetTextCleared, setWidgetTextCleared] = useState<boolean>(false);
  const pasteInputRef = useRef<HTMLTextAreaElement>(null);

  // ストレージ表示: A/B は同期で localStorage を読む、C のみ非同期。
  const localUsage = useMemo(() => getLocalFileSystemUsage(), [isOpen]);
  const [siteUsageBytes, setSiteUsageBytes] = useState<number | null | undefined>(undefined);

  useEffect(() => {
    if (!isOpen) {
      setSiteUsageBytes(undefined);
      return undefined;
    }
    let cancelled = false;
    setSiteUsageBytes(undefined);
    getSiteStorageUsage().then((bytes) => {
      if (!cancelled) setSiteUsageBytes(bytes);
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      const saved = loadConnectionConfig();
      setConfig(saved);
      setConnected(saved !== null);
      setError('');
      setPasteText('');
      setCopied(false);
      setShowQRScanner(false);
      setAutoScrollSettings(loadAutoScrollSettings());
      setG2StartupScreen(loadG2StartupScreen());
      setPwaStartupScreen(loadPwaStartupScreen());
    }
  }, [isOpen]);

  const handleQRScan = useCallback((data: string) => {
    try {
      const parsed = JSON.parse(data);
      if (parsed.type !== 'homepilot-connection') {
        setError('HomePilotの接続情報ではありません。');
        return;
      }
      if (parsed.version !== 1) {
        setError('対応していない接続情報バージョンです。');
        return;
      }
      if (!parsed.url || !parsed.token) {
        setError('接続情報の形式が正しくありません。');
        return;
      }

      const newConfig: ConnectionConfig = {
        type: 'homepilot-connection',
        version: 1,
        url: parsed.url,
        token: parsed.token,
      };
      saveConnectionConfig(newConfig);
      setConfig(newConfig);
      setConnected(true);
      setShowQRScanner(false);
      setError('');
      onReconnect();
    } catch {
      setError('QRコードを読み取れませんでした。');
    }
  }, [onReconnect]);

  const handlePaste = useCallback(() => {
    try {
      const parsed = JSON.parse(pasteText);
      if (parsed.type !== 'homepilot-connection') {
        setError('HomePilotの接続情報ではありません。');
        return;
      }
      if (parsed.version !== 1) {
        setError('対応していない接続情報バージョンです。');
        return;
      }
      if (!parsed.url || !parsed.token) {
        setError('接続情報の形式が正しくありません。');
        return;
      }

      const newConfig: ConnectionConfig = {
        type: 'homepilot-connection',
        version: 1,
        url: parsed.url,
        token: parsed.token,
      };
      saveConnectionConfig(newConfig);
      setConfig(newConfig);
      setConnected(true);
      setPasteText('');
      setError('');
      onReconnect();
    } catch {
      setError('接続情報の形式が正しくありません。');
    }
  }, [pasteText, onReconnect]);

  const handleCopyConnectionInfo = useCallback(async () => {
    if (!config) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(config));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('コピーに失敗しました。');
    }
  }, [config]);

  const handleClearConnection = useCallback(() => {
    clearConnectionConfig();
    setConfig(null);
    setConnected(false);
    onReconnect();
  }, [onReconnect]);

  // 保存のみ。開いているファイルへは即適用せず、次に開いたときから反映する。
  const handleAutoScrollAutoStartChange = useCallback((autoStartOnOpen: boolean) => {
    const newSettings = { ...autoScrollSettings, autoStartOnOpen };
    setAutoScrollSettings(newSettings);
    saveAutoScrollSettings(newSettings);
  }, [autoScrollSettings]);

  const handleAutoScrollIntervalChange = useCallback((interval: AutoScrollInterval) => {
    const newSettings = { ...autoScrollSettings, interval };
    setAutoScrollSettings(newSettings);
    saveAutoScrollSettings(newSettings);
  }, [autoScrollSettings]);

  const handleAutoScrollAmountChange = useCallback((amount: AutoScrollAmount) => {
    const newSettings = { ...autoScrollSettings, amount };
    setAutoScrollSettings(newSettings);
    saveAutoScrollSettings(newSettings);
  }, [autoScrollSettings]);

  const handleG2StartupScreenChange = useCallback((screen: StartupScreen) => {
    setG2StartupScreen(screen);
    saveG2StartupScreen(screen);
  }, []);

  // 保存のみ。その場では遷移せず、次回PWAを開いたときに反映する。
  const handlePwaStartupScreenChange = useCallback((screen: StartupScreen) => {
    setPwaStartupScreen(screen);
    savePwaStartupScreen(screen);
  }, []);

  const handleClearWidgetText = useCallback(async () => {
    const confirmed = window.confirm(
      'Clear the dashboard widget text?\nダッシュボードに残っている本文を消して、案内文へ戻します。',
    );
    if (!confirmed) return;
    setClearingWidgetText(true);
    setWidgetTextCleared(false);
    try {
      const cleared = await onClearWidgetText();
      if (cleared) {
        setWidgetTextCleared(true);
      } else {
        setError('Evenアプリ内から操作してください。');
      }
    } catch {
      setError('ウィジェット本文の削除に失敗しました。');
    } finally {
      setClearingWidgetText(false);
    }
  }, [onClearWidgetText]);

  const handleColorThemeChange = useCallback((theme: ColorTheme) => {
    setColorTheme(theme);
    saveColorTheme(theme);
    applyColorTheme(theme);
  }, []);

  if (!isOpen) return null;

  return (
    <div className="settings-overlay" onClick={onClose}>
      <div className="settings-modal" onClick={(e) => e.stopPropagation()}>
        <div className="settings-header">
          <h2>HomePilot Settings</h2>
          <button className="settings-close" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <div className="settings-body">

          {/* G2 Connection */}
          <section className="settings-section">
            <h3>接続情報</h3>

            <div className="paste-section">
              <p className="settings-description">
                接続情報を貼り付け
              </p>
              <textarea
                ref={pasteInputRef}
                className="paste-input"
                placeholder='{"type":"homepilot-connection",...}'
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                rows={3}
              />
              <div className="settings-actions">
                <button
                  className="btn btn-primary"
                  onClick={handlePaste}
                  disabled={!pasteText.trim()}
                >
                  <Clipboard size={14} />
                  適用
                </button>
              </div>
            </div>

            <p className="settings-description">
              PWAで使用している接続情報
            </p>
            {config ? (
              <div className="g2-connection-box">
                <pre className="g2-connection-data">
                  {JSON.stringify(config)}
                </pre>
                <button
                  className="btn btn-copy"
                  onClick={handleCopyConnectionInfo}
                >
                  {copied ? (
                    <>
                      <Check size={14} />
                      コピー済み
                    </>
                  ) : (
                    <>
                      <Copy size={14} />
                      コピー
                    </>
                  )}
                </button>
              </div>
            ) : (
              <span className="status-disconnected">
                <WifiOff size={14} />
                接続情報なし
              </span>
            )}

          </section>

          {/* Connection Status */}
          <section className="settings-section">
            <h3>接続状況</h3>
            <div className="connection-status">
              {connected ? (
                <span className="status-connected">
                  <Wifi size={14} />
                  Connected
                </span>
              ) : (
                <span className="status-disconnected">
                  <WifiOff size={14} />
                  Not Connected
                </span>
              )}
            </div>

            {config && (
              <div className="connection-info">
                <div className="info-row">
                  <span className="info-label">Tunnel URL</span>
                  <span className="info-value">{config.url}</span>
                </div>
              </div>
            )}

            <div className="settings-actions">
              <button
                className="btn btn-primary"
                onClick={() => setShowQRScanner(true)}
              >
                <Camera size={14} />
                QRコードを読み取る
              </button>
              {config && (
                <button className="btn btn-danger" onClick={handleClearConnection}>
                  <Trash2 size={14} />
                  接続を解除
                </button>
              )}
            </div>
          </section>

          {/* QR Scanner */}
          {showQRScanner && (
            <section className="settings-section">
              <h3>QR Scanner</h3>
              <QRScanner
                onScan={handleQRScan}
                onError={(err) => setError(err)}
                onClose={() => setShowQRScanner(false)}
              />
            </section>
          )}

          {/* Error Display */}
          {error && (
            <div className="settings-error">
              <AlertCircle size={14} />
              {error}
            </div>
          )}

          {/* Storage usage (Local FileSystem / browser estimate) */}
          <StorageSection info={{ ...localUsage, siteUsageBytes }} />

          {/* PWA Startup Screen */}
          <section className="settings-section">
            <h3>PWA起動時の画面</h3>

            <div className="settings-field">
              <label className="settings-label">起動時に表示する画面</label>
              <StartupScreenRadioGroup
                name="pwaStartupScreen"
                value={pwaStartupScreen}
                onChange={handlePwaStartupScreenChange}
              />
              <p className="settings-description">
                スマホやPCでPWAを開いたときに表示する画面です。変更は次回開いたときに反映されます。「エクスプローラー」「エージェント」「履歴」は自宅PC側を開き、接続できない場合はホームを表示します。「最後に閲覧したファイル」は、アプリ／自宅PCのうち最後に見たファイルを既読位置から開きます。
              </p>
            </div>
          </section>

          {/* G2 Startup Screen */}
          <section className="settings-section">
            <h3>グラス起動時の画面</h3>

            <div className="settings-field">
              <label className="settings-label">起動時に表示する画面</label>
              <StartupScreenRadioGroup
                name="g2StartupScreen"
                value={g2StartupScreen}
                onChange={handleG2StartupScreenChange}
              />
              <p className="settings-description">
                「最後に閲覧したファイル」は、アプリ／自宅PCのうち最後に見たファイルを既読位置から開きます。履歴がない場合やファイルが見つからない場合は、履歴画面を表示します。
              </p>
            </div>
          </section>

          {/* G2 Glass Control */}
          {isBridgeAvailable && (
            <section className="settings-section">
              <h3>グラス起動・停止</h3>
              <p className="settings-description">
                EvenHub内PWAからグラス上で HomePilot を起動・停止します
              </p>

              <div className="settings-actions">
                {g2RuntimeState === 'inactive' ? (
                  <button
                    className="btn btn-primary"
                    onClick={onStartG2Runtime}
                  >
                    <Glasses size={14} />
                    グラス起動
                  </button>
                ) : g2RuntimeState === 'active' ? (
                  <button
                    className="btn btn-danger"
                    onClick={onStopG2Runtime}
                  >
                    <X size={14} />
                    グラスを閉じる
                  </button>
                ) : (
                  <button
                    className="btn btn-secondary"
                    disabled
                  >
                    {g2RuntimeState === 'starting' ? '起動中...' : '終了中...'}
                  </button>
                )}
              </div>

              {g2RuntimeState === 'active' && (
                <div className="g2-status-active">
                  <span className="status-dot active"></span>
                  グラス起動中
                </div>
              )}
            </section>
          )}

          {/* Auto Scroll Settings */}
          <section className="settings-section">
            <h3>ファイルビューア</h3>

            <div className="settings-field">
              <label className="settings-label">ファイルを開いたときに自動スクロール</label>
              <div className="settings-radio-group">
                {([
                  { value: false, label: 'しない' },
                  { value: true, label: 'する' },
                ]).map((opt) => (
                  <label key={String(opt.value)} className="settings-radio">
                    <input
                      type="radio"
                      name="autoScrollAutoStartOnOpen"
                      value={String(opt.value)}
                      checked={autoScrollSettings.autoStartOnOpen === opt.value}
                      onChange={() => handleAutoScrollAutoStartChange(opt.value)}
                    />
                    <span>{opt.label}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="settings-field">
              <label className="settings-label">自動スクロール間隔</label>
              <div className="settings-radio-group">
                {([20, 30, 40] as const).map((sec) => (
                  <label key={sec} className="settings-radio">
                    <input
                      type="radio"
                      name="autoScrollInterval"
                      value={sec}
                      checked={autoScrollSettings.interval === sec}
                      onChange={() => handleAutoScrollIntervalChange(sec)}
                    />
                    <span>{sec}秒</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="settings-field">
              <label className="settings-label">自動スクロール量</label>
              <div className="settings-radio-group">
                {([
                  { value: 'small' as const, label: '少ない' },
                  { value: 'normal' as const, label: '普通' },
                  { value: 'large' as const, label: '多い' },
                ]).map((opt) => (
                  <label key={opt.value} className="settings-radio">
                    <input
                      type="radio"
                      name="autoScrollAmount"
                      value={opt.value}
                      checked={autoScrollSettings.amount === opt.value}
                      onChange={() => handleAutoScrollAmountChange(opt.value)}
                    />
                    <span>{opt.label}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="settings-field">
              <label className="settings-label">ダッシュボードウィジェット</label>
              <p className="settings-description">
                グラスで最後に見た本文がダッシュボードに残ります。消すと案内文へ戻り、次にグラスでファイルを読むと再び表示されます。
              </p>
              <div className="settings-actions">
                <button
                  className="btn btn-secondary"
                  onClick={handleClearWidgetText}
                  disabled={!isBridgeAvailable || clearingWidgetText}
                >
                  Clear Widget Text
                </button>
              </div>
              {!isBridgeAvailable && (
                <p className="settings-description">
                  Evenアプリ内から操作してください。
                </p>
              )}
              {widgetTextCleared && (
                <p className="settings-description">案内文へ戻しました。</p>
              )}
            </div>
          </section>

          {/* Color Theme */}
          <section className="settings-section">
            <h3>カラーテーマ</h3>

            <div className="settings-field">
              <label className="settings-label">表示テーマ</label>
              <div className="settings-radio-group">
                {([
                  { value: 'system' as const, label: 'システム' },
                  { value: 'light' as const, label: 'ライト' },
                  { value: 'dark' as const, label: 'ダーク' },
                ]).map((opt) => (
                  <label key={opt.value} className="settings-radio">
                    <input
                      type="radio"
                      name="colorTheme"
                      value={opt.value}
                      checked={colorTheme === opt.value}
                      onChange={() => handleColorThemeChange(opt.value)}
                    />
                    <span>{opt.label}</span>
                  </label>
                ))}
              </div>
            </div>
          </section>

        </div>
      </div>
    </div>
  );
};
