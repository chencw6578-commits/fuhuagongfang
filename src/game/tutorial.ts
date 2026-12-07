import { isBossStageNumber } from './stageThemes';
import type { RunState } from './types';

export interface TutorialStep {
  id: number;
  titleEn: string;
  titleZh: string;
  bodyEn: string;
  bodyZh: string;
  /** Anchor point so the hint points at the right piece of UI. */
  anchor: 'draft' | 'board' | 'core';
}

// 情境化新手引导：只在"玩家真正会遇到这个机制"的时刻出现，教会一个点就推进到下一步。
// 第 1 步：波 1 只发 flank/pulse —— 教"相邻同款 = 连携 / 合成"
// 第 2 步：波 2 首次出现 blast —— 教"脉冲 + 爆破 = 脉冲爆破羁绊"
// 第 3 步：首个 Boss 关 —— 教"核心震荡波"这个保命手段
export const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: 1,
    titleEn: 'Step 1 · Build & Merge',
    titleZh: '第 1 步 · 布防与合成',
    bodyEn:
      'Drag a card onto the board to deploy it. Put two identical towers side by side (or drag one onto the other) to merge them into a ★2.',
    bodyZh:
      '把手牌拖到棋盘上即可布防。把两张同款炮塔并排放置（或直接拖到另一张上）就能合成 ★2，威力大幅提升。',
    anchor: 'draft',
  },
  {
    id: 2,
    titleEn: 'Step 2 · Pulse × Blast Synergy',
    titleZh: '第 2 步 · 脉冲爆破羁绊',
    bodyEn:
      'A Blast Tower next to a Pulse Tower unlocks the PULSE BLAST synergy (+1 shell DMG and extra range). Look for the cyan link marker.',
    bodyZh:
      '把爆破炮放在脉冲炮旁边即可激活「脉冲爆破」羁绊：炮弹伤害 +1、射程更远。相邻时会亮起青色连携标记。',
    anchor: 'board',
  },
  {
    id: 3,
    titleEn: 'Step 3 · Core Shockwave',
    titleZh: '第 3 步 · 核心震荡波',
    bodyEn:
      'Boss waves are coming. The Core Shockwave button costs 0 energy: it deals 2 DMG, knocks back and stuns every enemy within 2 tiles of the Core.',
    bodyZh:
      '首领关来了。核心震荡波按钮不消耗能量：对核心 2 格内的所有敌人造成 2 点伤害、击退并眩晕，是危急时刻的保命手段。',
    anchor: 'core',
  },
];

/**
 * Returns the tutorial step that should currently be shown, or null if the player
 * has finished the onboarding (or the context does not apply yet).
 */
export function getActiveTutorialStep(state: RunState): TutorialStep | null {
  if (state.phase !== 'PLAYING') return null;

  const seen = state.tutorialStep || 0;
  if (seen >= TUTORIAL_STEPS.length) return null;

  if (state.stage === 1) {
    // Steps 1 & 2 only make sense during the first stage's preparation phase
    if (state.wave.phase !== 'PREP') return null;
    if (seen === 0) return TUTORIAL_STEPS[0];
    if (seen === 1 && state.wave.index >= 2) return TUTORIAL_STEPS[1];
    return null;
  }

  // Step 3 unlocks on the first boss stage. It is shown even if the player
  // skipped step 2, so the onboarding never dead-ends.
  if (isBossStageNumber(state.stage)) return TUTORIAL_STEPS[2];
  return null;
}

/** Number of tutorial steps the player still has to acknowledge. */
export function getRemainingTutorialSteps(state: RunState): number {
  return Math.max(0, TUTORIAL_STEPS.length - (state.tutorialStep || 0));
}
