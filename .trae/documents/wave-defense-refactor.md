# Block Rogue 核心循环重构：波次防守 + 能量部署

## Context（为什么改）

现版本本质是「单人刷分消除」：过关门槛是目标分（1100→2600→6200→12500，每关 ×2.1），核心 HP 10~12 且每 tick 最多掉 1 点、还能维修，几乎死不掉。于是失败只剩「分没刷够」一种，没有「我会死」的紧张感；「3 张牌一回合」等价于三消的三次操作，三张之间没有战术递进；关卡差异只是数值换皮（5 个地形循环 + 5 个数值词缀 + 4 个数值型 Boss）。

用户已确认方向：**波次防守 + 能量制部署（彻底去消除）+ 核心 HP 跨关累积**，接受彻底重做核心循环、改动 UI 交互层。

## 目标 / 非目标

**目标**
- 过关条件从「刷够分」改为「守住 N 波」；核心被打穿立即失败（不可逆）。
- 去掉抽牌手牌区，改为「能量池 + 常驻兵种库」自由配比部署。
- 交战阶段敌人按**预告意图**行动，玩家看得见威胁但资源不够。
- 每关有独立的裂隙位置、敌人编队、Boss 机制（不是数值换皮）。
- 分数降级为「战功」→ 金币 / 星级评级，不再拦截过关。

**非目标**
- 不重写 `BattlefieldCanvas` 的渲染内核（复用 threat 高亮、爆发/蔓延动画）。
- 不重写 `simulateCombatPlacement` 的计分逻辑（复用为「放兵即结算」）。
- 不改商店/遗物的既有能力，只接新经济。

## 核心设计

### 1. 波次状态机
每关 3 波，每波两阶段：

```
DEPLOY  ──点「开战」/ 能量耗尽──▶  ASSAULT  ──结算──▶  WAVE_CLEAR
   ▲                                                      │
   └──────────── 非末波：next wave ────────────────────────┘
                                        末波 ──▶ STAGE_CLEAR ──▶ SHOP
```

- **DEPLOY**：玩家用能量自由部署兵种；敌人已生成在场上（裂隙处）但未行动；棋盘高亮显示敌人意图。
- **ASSAULT**：逐条执行敌人意图（移动/攻击单位/攻击核心）→ 每帧后驻防单位自动反击（复用 `performGarrisonActions`）→ 结算核心掉血 → 判定死亡/波清。
- **WAVE_CLEAR**：未用能量结转（有上限），进下一波。
- **STAGE_CLEAR**：按战功 + 核心血量 + 剩余能量评星（0~3 星），发金币，进商店。

### 2. 能量部署（替代手牌）
- 每波能量预算：第 1 波 6 / 第 2 波 7 / 第 3 波（Boss）8；**未用能量可结转，上限 3**。
- 兵种耗能：哨兵 2 / 脉冲 2 / 推土机 3 / 爆破 2。
- 兵种库常驻（4 个兵种，不消耗），可重复部署同一兵种，只受能量约束。
- 保留「放牌即结算」手感：部署立刻触发该兵种的战斗效果（夹击/脉冲/推挤/爆破）与计分。
- 合并保留：新兵部署到同型单位相邻格 → 触发既有 `applyMergeUnits` 升阶（不额外耗能）。
- 棋盘换位（`applySwapCells`）保留，每波重置 1 次。
- 移除：暂存（hold）、弃牌（discard）、回合数、目标分。

### 3. 核心 / 失败
- 核心 `maxHp = 20`，**跨波跨关只降不升**；每关只更换位置，不重置 HP。
- 敌人对核心：普通 1 伤 / 母巢 1 伤 / Boss 2 伤（每波每源至多一次）。
- 维修：消耗品「核心维修包」15g 回 5；商店可买 20g 回 8。
- 失败条件：`core.hp <= 0` → `core_breached`；棋盘腐化占满（无空格）→ `blight_overload`（保留为第二死法）。
- 删除失败原因：`out_of_turns`、`no_moves`。

### 4. 敌人意图预告
- `computeEnemyIntents(state, board, core)` **确定性纯函数**（禁止 `Math.random`）：按「朝核心最近路径 / 相邻单位 / 直线冲撞」推导每个敌人下一步的 `target` 与 `dmg`。
- UI 把这些 `target` 喂给画布现有 `threatCoords`，复用现有威胁高亮；交战前可见，玩家据此封堵。
- 交战结算必须逐条复现同一意图，保证「预告 = 实际」。

### 5. 关卡差异化（新建 wavePlan.ts）
每关定义裂隙位置 + 3 波编队 + Boss 机制，与 `stageThemes.ts` 的地形骨架配对：

| 关 | 主题 | 裂隙/编队特点 | 教学点 |
|---|---|---|---|
| 1 | 孢子潮 | 四角裂隙，大量 1 血孢子 | AOE 清场 |
| 2 | 荆棘阵 | 两翼裂隙，2 血荆棘成墙 | 推挤/绕后 |
| 3 | Boss 腐化女皇 | 中央母巢持续产卵 | 斩首优先级 |
| 4 | 潮汐 | 裂隙位置随波移动 | 适应/预判 |
| 5 | 铁壁 | 高护甲 + 高速突进 | 爆发/拦截 |

### 6. 计分降级
- 保留 `simulateCombatPlacement` 的 `stageScore/totalScore/combo` 作为战功展示与金币来源。
- 评级：3 星 = 核心满血 + 无单位损失；2 星 = 核心损失 ≤ 30%；1 星 = 通关。
- `targetScore` / 分数进度条 HUD 移除。

## 数据模型（types.ts）

```ts
export type WavePhase = 'DEPLOY' | 'ASSAULT' | 'WAVE_CLEAR' | 'STAGE_CLEAR';

export interface DeployBudget { energy: number; maxEnergy: number; carryoverCap: number; }

export interface EnemyIntent {
  id: string;
  origin: Coord;
  target: Coord;
  kind: 'advance' | 'strike_unit' | 'strike_core' | 'spawn' | 'boss';
  dmg?: number;
}

export interface WaveState {
  index: number; total: number; phase: WavePhase;
  budget: DeployBudget;
  intents: EnemyIntent[];
  kills: number;
  coreDamage: number;
}
```

`RunState` 变更：
- **删除**：`heldTile`、`holdUsedThisTurn`、`turnsRemaining`、`maxTurns`、`targetScore`、`earlyClearDismissed`。
- **改名**：`hand` → `loadout`（4 张常驻兵种模板，`placed` 恒 false、不消耗）。
- **新增**：`wave: WaveState`、`stageStars: 0|1|2|3`。
- **保留**：`core`（hp 跨关保留）、`stageScore/totalScore/combo`、`swapsRemaining`（每波重置）、`relics/consumables/blockMods/unitLevels`。
- `gameOverReason`：去掉 `out_of_turns`/`no_moves`。

新建 `src/game/wavePlan.ts`：`WaveEnemySpec`、`WavePlan`、`getWavePlan(stage)`、`getRiftCoords(stage)`。

## 引擎改造（engine.ts）

**保留**：`simulateCombatPlacement`（导出）、`performGarrisonActions`、`applySwapCells`、`applyMergeUnits`、`applySingleBomb`、`cloneBoard/cloneTerrain`、`countBlightCells/countFriendlyUnits`、`getUnitStats`、`createShop` 系列。

**删除**：`generateHand`、`finalizeTurnAdvanceIfEmpty`、`applyHoldAction`、`applyDiscardTile`、`applyTurnEndGravity`、`getTargetScore`、`getNextTurnThreatCoords`。

**新增/重写**：
| 函数 | 职责 |
|---|---|
| `getUnitEnergyCost(t)` | 兵种耗能（catalog.ts 常量） |
| `canAffordUnit(state, t)` | 能量校验 |
| `applyDeployUnit(state, unitType, r, c, dir?)` | 构造临时 HandTile → `simulateCombatPlacement` 计分 → 扣能量/加金币/合并 → 刷新意图 |
| `computeEnemyIntents(state, board, core)` | 确定性意图推导 |
| `startWave(state)` | 结转能量、生成该波敌人到裂隙、进 DEPLOY、算意图 |
| `startAssault(state)` | DEPLOY→ASSAULT |
| `resolveAssault(state)` | 逐条执行意图 + 驻防反击 + 核心扣血 → 返回逐帧事件 |
| `advanceWave(state)` | WAVE_CLEAR→下一波 / 末波→STAGE_CLEAR |
| `rateStage(state)` | 星级 + 金币奖励 |

调用链：
```
applyDeployUnit → simulateCombatPlacement(计分)
「开战」→ startAssault → resolveAssault → 逐帧动画
   → core.hp<=0 ⇒ GAME_OVER(core_breached)
   → 波清 ⇒ advanceWave ⇒ 非末波 startWave / 末波 rateStage ⇒ transitionToShop
```
`advanceToNextStage` 重写：只换 board/terrain/核心位置，**不重置 core.hp**（若新关 maxHp 更小则 `hp=min(hp,maxHp)`）。
`createNewRun`：用 `loadout` 替代 `generateHand`，`core.maxHp=20`。
`transitionToShop`：提前撤离奖励改为 `rateStage` 结算。

## UI 改造

- `App.tsx`：
  - 删除 `handleHoldTile` / `handleDiscardTile` / `handleHoldSlotClick`。
  - 重写 `executePlacement` → `applyDeployUnit`；`handleBoardCellClick` 仅在 `DEPLOY` 且能量够时落子。
  - 新增 `handleStartAssault`、`handleAssaultFrames`（把逐帧事件转 `playCombatSequence`/`playSpreadSequence`）。
  - 过关判定（L701-722）改为 wave 状态驱动；`triggerTurnEndCue` 改为播报 assault 事件。
  - HUD（L1708-1840）：目标分条 → 能量槽 + `Wave X/3` + 阶段徽章 + 「开战」按钮；核心 HP 条保留（跨关）；Blight Threat 改为敌军计数。
- `components/HandTray.tsx` → 改造成 `DeployTray`：4 个兵种卡（显示耗能、可放次数、不可负担态）+ 能量槽 + 开战按钮；移除 Hold/Discard 槽。
- `BattlefieldCanvas.tsx`：`threatCoords` 改喂 `computeEnemyIntents` 的 target 集合（零改动复用）。
- 规则弹窗 + `i18n.ts` 文案重写（能量/波次/意图/失败原因）。
- `services/storage.ts`：存档键升级为 `..._v4`，旧档直接丢弃（结构不兼容）。

## 分阶段实施（4 个 commit，各自可编译）

1. **C1 数据基座**：types 新类型 + `wavePlan.ts` + 能量成本常量 + storage v4。旧循环暂留，保证 `tsc` 通过。
2. **C2 引擎换心**：实现新函数、删除旧函数、重写 `createNewRun/advanceToNextStage/transitionToShop`；App 删死 handler、接 `applyDeployUnit`。可运行。
3. **C3 UI/表现**：HUD、DeployTray、开战按钮、意图高亮、assault 逐帧动画、文案。
4. **C4 平衡收尾**：wavePlan 数值、维修经济、星级→金币、Shop 接线、全量测试。

## 平衡参数（可调）

| 参数 | 值 |
|---|---|
| 每波能量 | 6 / 7 / 8（Boss） |
| 能量结转上限 | 3 |
| 兵种耗能 | 哨兵2 / 脉冲2 / 推土机3 / 爆破2 |
| 核心 maxHp | 20（跨关保留） |
| 核心受伤 | 普通1 / 母巢1 / Boss2 |
| 维修 | 消耗品 15g→5HP；商店 20g→8HP |
| 每关波数 | 3 |
| 敌军配比 | 见 wavePlan，逐关递增孢子 4/5/7… |

## 验证

- `npx tsc --noEmit` + `npm run build`。
- 引擎级测试（esbuild bundle → node，沿用现有 `/tmp/*_test.ts` 手法）：
  1. 能量不足 → `applyDeployUnit` 返回 null；2. 结转不超上限；3. 部署加战功但不掉核心血、不推进波次；4. `computeEnemyIntents` 与 `resolveAssault` 实际伤害一致；5. 过关后 `core.hp` 不变；6. `hp=0` 立即 `core_breached`；7. 三波清 → 进 SHOP 且星级正确；8. 驻防仅在 ASSAULT 开火；9. 爆破不驻场、ram/pulse 驻场带盾；10. 全库 grep 无 `finalizeTurnAdvanceIfEmpty`/`hand` 残留。
- 部署到预览站，人工试玩第 1 关三波，确认「意图可见 → 布防 → 开战 → 掉核心」链路。

## 风险

1. **存档跨相位不一致** → 仅在 `DEPLOY` 落盘。
2. **意图含随机导致预告与结算不符** → `computeEnemyIntents` 禁随机。
3. **驻防齐射清场过强** → 每帧限一次并设上限。
4. **combo 语义随回合消失** → 改为按波重置。
5. **工作量集中在 App.tsx 交互层** → C2 先让引擎可编译运行，C3 再逐块换 UI。
