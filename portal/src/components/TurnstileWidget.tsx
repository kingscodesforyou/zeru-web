import { useEffect, useRef } from 'react';
import { useI18n } from '../i18n';

/**
 * Cloudflare Turnstile（explicit 渲染）。
 *
 * 硬约束：`siteKey` 为空时直接返回 `null`，**绝不**向页面注入任何外部脚本 ——
 * 未配置 Turnstile 的站点在构建产物中因此不会出现 challenges.cloudflare.com 请求。
 */
const TURNSTILE_SCRIPT_SRC =
  'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const TURNSTILE_SCRIPT_ATTR = 'data-zeru-turnstile';

export interface TurnstileRenderOptions {
  sitekey: string;
  language?: string;
  theme?: 'light' | 'dark' | 'auto';
  callback?: (token: string) => void;
  'expired-callback'?: () => void;
  'error-callback'?: () => void;
}

export interface TurnstileApi {
  render: (container: HTMLElement, options: TurnstileRenderOptions) => string | number;
  reset: (widgetId?: string | number) => void;
  remove: (widgetId: string | number) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let scriptPromise: Promise<void> | null = null;

/** 幂等加载 Turnstile 脚本：同一页面只注入一次，重复调用复用同一个 Promise。 */
export function loadTurnstileScript(): Promise<void> {
  if (typeof document === 'undefined') return Promise.resolve();
  if (typeof window !== 'undefined' && window.turnstile) return Promise.resolve();
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[${TURNSTILE_SCRIPT_ATTR}]`,
    );
    if (existing) {
      existing.addEventListener('load', () => resolve());
      existing.addEventListener('error', () => reject(new Error('turnstile_script_error')));
      return;
    }

    const script = document.createElement('script');
    script.src = TURNSTILE_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.setAttribute(TURNSTILE_SCRIPT_ATTR, 'true');
    script.addEventListener('load', () => resolve());
    script.addEventListener('error', () => {
      scriptPromise = null;
      script.remove();
      reject(new Error('turnstile_script_error'));
    });
    document.head.appendChild(script);
  });

  return scriptPromise;
}

export interface TurnstileWidgetProps {
  siteKey?: string | null;
  onVerify: (token: string) => void;
  onExpire: () => void;
  /** 变化即重置 widget（例如验证码发送后 token 已一次性消费） */
  resetNonce?: number;
}

export function TurnstileWidget({
  siteKey,
  onVerify,
  onExpire,
  resetNonce = 0,
}: TurnstileWidgetProps) {
  const { locale } = useI18n();
  const holderRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | number | null>(null);
  const callbacksRef = useRef({ onVerify, onExpire });
  callbacksRef.current = { onVerify, onExpire };

  useEffect(() => {
    if (!siteKey) return undefined;
    let active = true;

    void loadTurnstileScript()
      .then(() => {
        if (!active || !holderRef.current) return;
        const turnstile = window.turnstile;
        if (!turnstile) return;
        holderRef.current.innerHTML = '';
        widgetIdRef.current = turnstile.render(holderRef.current, {
          sitekey: siteKey,
          language: locale === 'zh-CN' ? 'zh-cn' : 'en',
          theme: 'light',
          callback: (token: string) => callbacksRef.current.onVerify(token),
          'expired-callback': () => callbacksRef.current.onExpire(),
          'error-callback': () => callbacksRef.current.onExpire(),
        });
      })
      .catch(() => {
        // 脚本加载失败按 fail-closed 处理：不给出 token，由服务端拒绝放行。
      });

    return () => {
      active = false;
      const turnstile = window.turnstile;
      if (widgetIdRef.current !== null && turnstile) {
        try {
          turnstile.remove(widgetIdRef.current);
        } catch {
          // Ignore removal failures on unmount
        }
      }
      widgetIdRef.current = null;
    };
  }, [locale, siteKey]);

  useEffect(() => {
    if (!siteKey) return;
    const turnstile = window.turnstile;
    if (!turnstile || widgetIdRef.current === null) return;
    try {
      turnstile.reset(widgetIdRef.current);
    } catch {
      // Ignore reset failures; the widget will re-render on next mount
    }
  }, [resetNonce, siteKey]);

  if (!siteKey) return null;

  return <div className="turnstile-holder" ref={holderRef} />;
}

export default TurnstileWidget;
