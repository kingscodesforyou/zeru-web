/**
 * `@command:` 链接约定。
 *
 * 产品文档与桌面端共享一套指令式链接（例如 `@command:trial?type=pro`、
 * `@command:pricing?plan=pro_perpetual`、`@command:login?next=...`）。
 * 在 Portal 内部它们等价于 React Router 的同名路由，本函数负责剥掉前缀并
 * 归一为可被 `<Link to>` / `navigate()` 直接消费的相对路径。
 */
const COMMAND_PREFIX = '@command:';

export function commandPath(target: string, fallback = '/account'): string {
  const raw = (target ?? '').trim();
  if (!raw) return fallback;

  const withoutPrefix = raw.startsWith(COMMAND_PREFIX)
    ? raw.slice(COMMAND_PREFIX.length)
    : raw;
  const normalized = withoutPrefix.trim();
  if (!normalized) return fallback;

  return normalized.startsWith('/') ? normalized : `/${normalized}`;
}
