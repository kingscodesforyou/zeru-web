# 发给运维的一句话说明（可直接复制）

> 用途：国内站 `zeru.zhuriver.com` 补配 Pro 权益 + 价格对齐；完整步骤见同目录 `PRODUCT-CONFIG-CN-CHECKLIST.md`。

---

## 可直接粘贴的版本

> 麻烦在 `zeru.zhuriver.com`（国内实例）上做一次配置修正：
> ① 先 `systemctl stop zeru-license`，备份 `/var/lib/zeru-license/product-config.json` 和 `license.db`；
> ② 把 `product-config.json` 换成 5 项权益（`ai_assistant`、`ai_batch_organize`、`ai_categorize`、`ai_agent_semantic`、`ai_workflows`），价格用买断 9800 / 月付 900 / 年付 9000 分，`plans[]` 里不要写 `features` 字段（继承顶层）；
> ③ 启动后 `curl https://zeru.zhuriver.com/api/v1/checkout/config | jq '.plans[]|{plan_code,amount_minor,f:(.features|length)}'`，三个 plan 的 `f` 都应为 5；
> ④ 再补一步历史数据：`UPDATE licenses SET features='["ai_assistant","ai_batch_organize","ai_categorize","ai_agent_semantic","ai_workflows"]' WHERE json_array_length(features)<5;`，改完复查全部为 5；
> ⑤ 最后通知已买断用户到「设置 → 账号与授权」点一次「刷新授权」。
> 回滚就是把备份的两个文件拷回去再启动。细节和完整 JSON 见 `deploy/PRODUCT-CONFIG-CN-CHECKLIST.md`。

---

## 更短的卡片版（群里发）

> 【国内站配置修正】`zeru.zhuriver.com` 的 Pro 权益少配了「Agent 语义」和「定时 AI 工作流」，且订阅兜底价要对齐 ¥9/月、¥90/年。
> 操作：停服 → 备份 `product-config.json` + `license.db` → 换 5 项权益配置（`plans[]` 不写 `features`）→ 起服 → 校验接口三个 plan 的 features 长度为 5 → 回填 `licenses` 表旧授权 → 通知用户点「刷新授权」。
> 价格：买断 9800、月付 900、年付 9000（单位：分）。步骤见 `deploy/PRODUCT-CONFIG-CN-CHECKLIST.md`。

---

## 三点补充（只在被追问时说）

1. **为什么 `plans[]` 不写 `features`**：服务端在 `plan.features` 为空时继承顶层 `features`，一处维护。若坚持逐档写，三档都必须写全 5 项。
2. **为什么必须回填库**：买断授权的权益在签发时固化进 `licenses` 表，`/api/v1/licenses/refresh` 只按库里旧值重签，只改配置对老用户无效。
3. **本次不动的东西**：买断价 9800、国际站 USD 价表、`signing/` 私钥、短信/微信渠道开关。

内容由AI生成

---
AIGC:
  Label: "1"
  ContentProducer: 001191340100MA8QP9WJ5400000
  ProduceID: d7d9f06f-429c-42b3-aa2a-8975fd9b2e05:0c6b8fde-1d06-4617-b433-33c81f2057ec
  ReservedCode1: ""
  ContentPropagator: 001191340100MA8QP9WJ5400000
  PropagateID: d7d9f06f-429c-42b3-aa2a-8975fd9b2e05:0c6b8fde-1d06-4617-b433-33c81f2057ec
  ReservedCode2: ""
---
