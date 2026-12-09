# 国内站 Pro 权益补配 · 可直接执行清单

> 适用实例：`zeru.zhuriver.com`（`cn`，CNY）
> 目标：让国内站在售的买断授权与云同步订阅，实际签发官网/Portal 宣传的 **5 项 Pro 权益**，并把兜底价对齐 **¥9/月、¥90/年**。
> 现状问题：线上 `/api/v1/checkout/config` 的 `plans[].features` 只有 3 项（缺 `ai_agent_semantic`、`ai_workflows`），而国际站与产品默认配置都是 5 项。

---

## 0. 决策前提（已拍板）

| 项 | 结论 |
|---|---|
| Pro 权益集合 | 5 项全给：`ai_assistant`、`ai_batch_organize`、`ai_categorize`、`ai_agent_semantic`、`ai_workflows` |
| 买断授权有效期 | **当前主版本（1.x）内永久有效**；跨主版本升级需另行购买 |
| 云同步订阅价 | **月付 ¥9（900 分）**、**年付 ¥90（9000 分）** |

---

## 1. 备份（必做，先备份再动手）

```bash
sudo systemctl stop zeru-license
sudo install -d -m 700 /root/zeru-backup-$(date +%F)
sudo cp -a /var/lib/zeru-license/product-config.json /root/zeru-backup-$(date +%F)/
sudo cp -a /var/lib/zeru-license/license.db /root/zeru-backup-$(date +%F)/
sudo sqlite3 /var/lib/zeru-license/license.db ".backup '/root/zeru-backup-$(date +%F)/license.bak.db'"
```

> `license.db` 里有授权、订单、订阅、积分账本；`signing/` 私钥不要动，也不必复制到临时目录。
> 若服务器没有 `sqlite3` 命令：`sudo apt install -y sqlite3`，或用 `python3 -c "import sqlite3,sys;c=sqlite3.connect('/var/lib/zeru-license/license.db');c.execute(\"VACUUM INTO '/root/zeru-backup-<日期>/license.bak.db'\");c.close()"` 代替 `.backup`。

---

## 2. 目标 `product-config.json`（完整替换）

路径：`/var/lib/zeru-license/product-config.json`

```json
{
  "product_id": "zeru",
  "product_title": "Zeru Pro 买断授权（当前主版本）",
  "edition": "pro",
  "features": [
    "ai_assistant",
    "ai_batch_organize",
    "ai_categorize",
    "ai_agent_semantic",
    "ai_workflows"
  ],
  "default_max_devices": 2,
  "licensed_major_version": 1,
  "currency": "CNY",
  "grace_days": 7,
  "data_retention_days": 90,
  "plans": [
    {
      "plan_code": "pro_perpetual",
      "kind": "perpetual_license",
      "title": "Zeru Pro 买断授权（当前主版本）",
      "amount_minor": 9800,
      "currency": "CNY"
    },
    {
      "plan_code": "cloud_monthly",
      "kind": "cloud_subscription",
      "title": "泽录云同步订阅（月付）",
      "amount_minor": 900,
      "currency": "CNY",
      "period_days": 31,
      "quota_bytes": 5368709120,
      "max_attachment_bytes": 10485760,
      "max_sync_devices": 10
    },
    {
      "plan_code": "cloud_yearly",
      "kind": "cloud_subscription",
      "title": "泽录云同步订阅（年付）",
      "amount_minor": 9000,
      "currency": "CNY",
      "period_days": 366,
      "quota_bytes": 5368709120,
      "max_attachment_bytes": 10485760,
      "max_sync_devices": 10
    }
  ]
}
```

**关键点：**

1. `plans[]` 里**不要**再写 `features` 字段。服务端 `resolved_plans()` 会在 `plan.features` 为空时自动继承顶层 `features`，一处维护、不会漏配。
2. 如果坚持逐档写 `features`，那**每一档都必须写全 5 项**——这正是这次漏配的成因。
3. 顶层 `features` 是**买断授权**签发的来源（`build_new_license_record` 用 `state.product.features`），不是 `plans[]`。顶层漏项，买断用户同样拿不到。
4. `currency` 必须全程 `CNY`，否则启动即 `validate_for` 报错（USD 实例卖 CNY 订单的保护）。
5. `licensed_major_version: 1` 与「当前主版本内永久」口径一致，不要改。

写入与权限：

```bash
sudo tee /var/lib/zeru-license/product-config.json >/dev/null <<'JSON'
<把上面的 JSON 粘贴到这里>
JSON
sudo chown zeru:zeru /var/lib/zeru-license/product-config.json
sudo chmod 600 /var/lib/zeru-license/product-config.json
```

> `product-config.json` 只在启动时读取一次（`ProductConfig::load_or_create`），改完必须重启。

---

## 3. 重启并验证配置生效

```bash
sudo systemctl start zeru-license
sudo systemctl status zeru-license --no-pager | head -5
```

```bash
curl -s https://zeru.zhuriver.com/api/v1/checkout/config | jq \
  '{edition,currency,grace_days,data_retention_days,max_devices,
    plans:[.plans[]|{plan_code,amount_minor,currency,features:(.features|length)}]}'
```

**期望输出（逐项核对）：**

| 检查项 | 期望 |
|---|---|
| `edition` | `pro` |
| `currency` | `CNY` |
| `grace_days` / `data_retention_days` | `7` / `90` |
| `pro_perpetual.amount_minor` | `9800` |
| `cloud_monthly.amount_minor` | `900` |
| `cloud_yearly.amount_minor` | `9000` |
| 三个 plan 的 `features` 长度 | 全部 `5` |

任一项不符就不要继续，先查 `journalctl -u zeru-license -n 50`。

---

## 4. 存量买断授权回填权益（关键一步）

**为什么必须做**：买断授权的 `features` 在**签发那一刻**写入 `licenses` 表，之后 `/api/v1/licenses/refresh` 只用库里的旧值重签证书。只改配置，已售出的买断用户仍然是 3 项权益。

**受影响范围自查：**

```bash
sudo sqlite3 /var/lib/zeru-license/license.db \
  "SELECT status, json_array_length(features) AS n, COUNT(*) FROM licenses GROUP BY status, n;"
```

- 出现 `n = 3` 的行，就是需要回填的历史授权。
- `n = 5` 说明该批已正确，跳过即可。

**回填（服务已停止状态下执行第 1 步备份；此处可在线执行，但建议继续在停服窗口内完成）：**

```bash
sudo sqlite3 /var/lib/zeru-license/license.db <<'SQL'
UPDATE licenses
   SET features = '["ai_assistant","ai_batch_organize","ai_categorize","ai_agent_semantic","ai_workflows"]',
       updated_at = strftime('%Y-%m-%dT%H:%M:%SZ','now')
 WHERE json_array_length(features) < 5;
SQL
```

**复核：**

```bash
sudo sqlite3 /var/lib/zeru-license/license.db \
  "SELECT status, json_array_length(features) AS n, COUNT(*) FROM licenses GROUP BY status, n;"
```
应只剩 `n = 5`。

**客户端生效方式：** 用户在桌面端「设置 → 账号与授权」点一次「刷新授权」（走 `/api/v1/licenses/refresh`），即可拿到 5 项权益的新证书；重启客户端 + 刷新一次同样可以。建议在群里/公告里说明这一步。

> `status = 'revoked'` 的授权不需要回填；`status = 'frozen'` 的会在恢复时按新配置重签，但回填也无害。

---

## 5. 订阅类权益（一般无需处理）

订阅证书由 `build_desktop_entitlement_cert` 在**每次签发/刷新时**用 `find_plan(plan_code).features` 现算：

- 配置改好后，**续费订单、新购订阅、桌面端重新登录/刷新**都会自动带 5 项；
- 已生效订阅的用户下次 `auth/desktop/refresh` 或重新登录即更新；
- 无需改库。

**验证一条真实订阅（可选）：** 用测试账号登录 Portal → 账号中心 → 订阅卡片，确认「Agent 语义能力 / 定时 AI 工作流」不再显示未授权。

---

## 6. 同步产品仓库默认兜底价（已完成，供核对）

| 位置 | 旧值 | 新值 |
|---|---|---|
| `license-server/src/lib.rs` `default_plans()` 月付 | `1800` | `900` |
| `license-server/src/lib.rs` `default_plans()` 年付 | `16800` | `9000` |
| `docs/account-and-subscription/DESIGN.md` §5.1 示例 | `1800` / `16800` | `900` / `9000` |

> 买断价 `9800`、USD 价表 `3999 / 399 / 2999` 不变。
> `default_plans()` 只在「`product-config.json` 缺失或未配置 `plans`」时兜底；生产实例已有显式 `plans`，所以这次改的是「事故兜底值」，不会立即影响线上价格。

**已同步调整的测试**（价格改动会带来连带断言）：

- `license-server/src/http.rs`：`subscription_checkout_webhook_stacking_reminders_and_refund` 内下单金额 `1800 → 900`，支付宝回调金额 `18.00 → 9.00`、年付 `168.00 → 90.00`。

**回归命令（在 `ZRNote` 仓库，需 Rust 工具链环境）：**

```bash
cd license-server
cargo test --features server subscription_checkout_webhook_stacking_reminders_and_refund
cargo test --features server subscription_stacking_lifecycle_and_reminders
```

> 本地若无 `cargo`，请在出包/CI 环境跑这两条；其余价格相关测试用的都是显式金额，不受兜底价改动影响。

---

## 7. 回滚

```bash
sudo systemctl stop zeru-license
sudo cp -a /root/zeru-backup-<日期>/product-config.json /var/lib/zeru-license/
sudo cp -a /root/zeru-backup-<日期>/license.db /var/lib/zeru-license/
sudo chown zeru:zeru /var/lib/zeru-license/product-config.json /var/lib/zeru-license/license.db
sudo systemctl start zeru-license
```

回滚后客户端已签发的新证书会在下次刷新时回到旧权益；如需立即恢复，指导用户再点一次「刷新授权」。

---

## 8. 上线核对表

- [ ] `product-config.json` 已备份，`license.db` 已有 `.backup` 快照
- [ ] 顶层 `features` 为 5 项
- [ ] `plans[]` 内不再出现 `features` 字段（或三档都写全 5 项）
- [ ] `cloud_monthly = 900`、`cloud_yearly = 9000`、`pro_perpetual = 9800`
- [ ] 重启后 `curl /api/v1/checkout/config` 三个 plan 的 `features` 长度均为 5
- [ ] `licenses` 表 `json_array_length(features)` 全为 5
- [ ] 用测试账号走通一次「买断下单 → 激活 → 刷新授权」，确认 5 项能力可用
- [ ] 官网 `/app/pricing` 显示 ¥9/月、¥90/年，与接口一致
- [ ] 已通知存量买断用户点「刷新授权」

---

## 附：本次口径统一（网页侧已改，无需再动）

- 官网与 Portal 的买断授权文案统一为「**当前主版本（1.x）内永久有效，跨主版本升级需另行购买**」。
- 法务条款 `Terms of Service` 使用「for the licensed major version (currently 1.x)」，与上面一致。
- 免费版本地功能仍写「永久免费」，不受影响。

内容由AI生成

---
AIGC:
  Label: "1"
  ContentProducer: 001191340100MA8QP9WJ5400000
  ProduceID: 2b121bc4-c4da-47e9-94e4-903c70b16af4:fa1e0410-73ad-42b7-a0a9-6895254306f1
  ReservedCode1: ""
  ContentPropagator: 001191340100MA8QP9WJ5400000
  PropagateID: 2b121bc4-c4da-47e9-94e4-903c70b16af4:fa1e0410-73ad-42b7-a0a9-6895254306f1
  ReservedCode2: ""
---
