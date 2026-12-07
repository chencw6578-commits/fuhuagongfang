import type { RunState } from './types';

export interface TutorialStep {
  id: string;
  titleEn: string;
  titleZh: string;
  bodyEn: string;
  bodyZh: string;
  /** Where the player has to go for the hint to advance. */
  anchor: 'wave-intel' | 'build' | 'start-wave' | null;
}

/**
 * A three-beat onboarding flow: read the threat, build a defence, then commit.
 * Steps advance on their own trigger so the player is never stuck waiting.
 */
export const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: 'intel',
    titleEn: 'Read the wave',
    titleZh: '先读懂敌情',
    bodyEn: 'The Intel Bar shows exactly what is coming and which edge it enters from. Build where the lane points.',
    bodyZh: '敌情条会显示本波的敌人构成与进攻方向。顺着进攻方向布防，别把塔堆在死路上。',
    anchor: 'wave-intel',
  },
  {
    id: 'build',
    titleEn: 'Towers reshape the lane',
    titleZh: '塔会改变进攻路线',
    bodyEn: 'Placed towers are soft obstacles: enemies detour around them and take a longer path, which means more shots land. Drop 2-3 towers on the lane to stretch the route.',
    bodyZh: '塔是软障碍：敌人会绕行，路径被拉长，你的输出窗口就更大。在路线上放 2-3 座塔即可拉长敌程。',
    anchor: 'build',
  },
  {
    id: 'commit',
    titleEn: 'Commit and adapt',
    titleZh: '开战并随机应变',
    bodyEn: 'Every wave opens a different corridor, so keep an eye on the Intel Bar between rounds. Sell and rebuild when the lane shifts.',
    bodyZh: '每一波都会开出一条不同的走廊，开战前记得再看一眼敌情条。路线变了就回收重建。',
    anchor: 'start-wave',
  },
];

export interface TutorialProgress {
  /** Index of the step currently shown, -1 when the tutorial is finished. */
  index: number;
  step: TutorialStep | null;
  total: number;
}

/**
 * Work out which tutorial step applies to the current run state.
 * Progress is tracked explicitly on the run state so it survives a reload and
 * never mis-fires (e.g. the run ships with two starter towers already down).
 */
export function getActiveTutorialStep(state: RunState): TutorialProgress {
  const total = TUTORIAL_STEPS.length;
  const index = state.tutorialStep ?? 0;
  if (index >= total) return { index: -1, step: null, total };
  return { index, step: TUTORIAL_STEPS[index], total };
}

/** How many tutorial steps are still ahead of the player. */
export function getRemainingTutorialSteps(state: RunState): number {
  const progress = getActiveTutorialStep(state);
  if (progress.index < 0) return 0;
  return progress.total - progress.index;
}
