import {
  advanceToNextStage,
  advanceWave,
  applyCoreRepairConsumable,
  applyEmpFreezeConsumable,
  applyEnergyBatteryConsumable,
  applyQuickMerge,
  applySingleBomb,
  buyAndPlaceDraftCard,
  buyShopCard,
  buyShopEnergyBoost,
  calculateRunTechCores,
  claimCampaignVictory,
  claimShopCard,
  createNewRun,
  enterEndlessMode,
  findQuickMergeAction,
  getEffectiveUnitMaxShield,
  getPredictedAirPaths,
  getPredictedEnemyPaths,
  getRunMvpUnit,
  getUnitActiveSynergies,
  getUnitCombatStats,
  GRID_SIZE,
  makeEnemyCell,
  makeRockCell,
  makeUnitCell,
  mergeDraftCards,
  moveOrMergeBoardUnit,
  overclockBattleUnit,
  rebootBattleUnit,
  rerollShopPaid,
  rotateBattleRam,
  sellBoardUnit,
  setWaveFocusTarget,
  startWaveBattle,
  stepCombatTick,
  TACTICAL_BOMB_COST,
  throwTacticalBomb,
  transitionToShop,
  triggerCoreShockwave,
} from '../src/game/engine';
import { ENEMY_BASE_STATS, SHOP_ENERGY_BOOST_AMOUNT, SHOP_ENERGY_BOOST_COST, SHOP_REROLL_GOLD_COST } from '../src/game/catalog';

function check(label: string, ok: boolean, extra = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'} · ${label}${extra ? ' · ' + extra : ''}`);
  if (!ok) process.exitCode = 1;
}

let run = createNewRun(false);
check('initial phase is PLAYING / PREP', run.phase === 'PLAYING' && run.wave.phase === 'PREP');
check('opening energy >= 8', run.wave.energy >= 8, `${run.wave.energy}`);
check('draft tray has 4 cards', run.draft.length === 4, `${run.draft.length}`);
check('Stage 1 Wave 1 guarantees mergeable pair/quick-merge', findQuickMergeAction(run) !== null);

// Test in-tray draft card merging
const pairs: Array<[string, string]> = [];
for (let i = 0; i < run.draft.length; i += 1) {
  for (let j = i + 1; j < run.draft.length; j += 1) {
    if (run.draft[i].unitType === run.draft[j].unitType && run.draft[i].star === run.draft[j].star) {
      pairs.push([run.draft[i].uid, run.draft[j].uid]);
    }
  }
}
if (pairs.length > 0) {
  const mergedTray = mergeDraftCards(run, pairs[0][0], pairs[0][1]);
  check('mergeDraftCards merges matching cards into ★2', mergedTray !== null && mergedTray.newStar === 2);
  if (mergedTray) run = mergedTray.nextState;
}

// Test Quick Merge
const qm = applyQuickMerge(run);
if (qm) {
  run = qm.nextState;
  check('applyQuickMerge upgrades to ★2/★3', qm.nextStar >= 2);
}

// Find empty cells
const emptyCells: Array<{ r: number; c: number }> = [];
for (let r = 0; r < GRID_SIZE; r += 1) {
  for (let c = 0; c < GRID_SIZE; c += 1) {
    if (run.board[r][c] === null && (r !== run.core.r || c !== run.core.c)) {
      emptyCells.push({ r, c });
    }
  }
}

// Test merge ★1+★1 -> ★2 -> ★3 on board
const mA = emptyCells[0];
const mB = emptyCells[1];
const mC = emptyCells[2];
const mD = emptyCells[3];
run.board[mA.r][mA.c] = makeUnitCell('pulse', 1, 'right', run.relics);
run.board[mB.r][mB.c] = makeUnitCell('pulse', 1, 'right', run.relics);
run.board[mC.r][mC.c] = makeUnitCell('pulse', 1, 'right', run.relics);
run.board[mD.r][mD.c] = makeUnitCell('pulse', 1, 'right', run.relics);

const merge1 = moveOrMergeBoardUnit(run, mA, mB);
check('board merge ★1+★1 -> ★2', merge1 !== null && merge1.merged && merge1.nextState.board[mB.r][mB.c]?.unit?.star === 2);
if (merge1) run = merge1.nextState;

const merge2 = moveOrMergeBoardUnit(run, mC, mD);
check('second board merge ★1+★1 -> ★2', merge2 !== null && merge2.merged && merge2.nextState.board[mD.r][mD.c]?.unit?.star === 2);
if (merge2) run = merge2.nextState;

const merge3 = moveOrMergeBoardUnit(run, mB, mD);
check('board merge ★2+★2 -> ★3', merge3 !== null && merge3.merged && merge3.nextState.board[mD.r][mD.c]?.unit?.star === 3);
if (merge3) {
  run = merge3.nextState;
  const star3Unit = run.board[mD.r][mD.c]!.unit!;
  const s3Stats = getUnitCombatStats(run, star3Unit, mD.r, mD.c);
  check('★3 unit gains +3 DMG over base', s3Stats.dmg >= 4, `dmg=${s3Stats.dmg}`);
}

// Test startWaveBattle immediately spawns enemies onto the 9x9 board!
const totalWaveEnemies = run.wave.spawnQueue.length;
run = startWaveBattle(run);
const immediateEnemies = run.board.flat().filter((c) => c?.faction === 'enemy').length;
check(
  'startWaveBattle immediately spawns opening enemies onto rift routes from dense wave',
  immediateEnemies >= 2 && totalWaveEnemies >= 16,
  `visible=${immediateEnemies}, total=${totalWaveEnemies}`
);

// Run beats and ensure wave doesn't finish instantly on beat 1
const beat1 = stepCombatTick(run);
run = beat1.nextState;
check('wave still active after beat 1', !beat1.waveCleared && !beat1.gameOver);

let clearedWave = false;
for (let i = 0; i < 80; i += 1) {
  const outcome = stepCombatTick(run);
  run = outcome.nextState;
  if (outcome.waveCleared || outcome.gameOver) {
    clearedWave = outcome.waveCleared;
    break;
  }
}
check('wave resolves within 80 beats', clearedWave || run.phase === 'GAME_OVER', `phase=${run.wave.phase}`);

if (clearedWave && run.wave.phase === 'WAVE_CLEAR') {
  run = advanceWave(run);
  check('advanceWave moves to wave 2 PREP', run.wave.index === 2 && run.wave.phase === 'PREP');
}

// Test low-energy draft tray merging (0⚡ cost)
const lowEnergyBase = createNewRun(false);
const pairForLowEnergy = (() => {
  for (let i = 0; i < lowEnergyBase.draft.length; i += 1) {
    for (let j = i + 1; j < lowEnergyBase.draft.length; j += 1) {
      if (
        lowEnergyBase.draft[i].unitType === lowEnergyBase.draft[j].unitType &&
        lowEnergyBase.draft[i].star === lowEnergyBase.draft[j].star
      ) {
        return [lowEnergyBase.draft[i].uid, lowEnergyBase.draft[j].uid] as const;
      }
    }
  }
  return null;
})();
if (pairForLowEnergy) {
  const zeroEnergyRun = { ...lowEnergyBase, wave: { ...lowEnergyBase.wave, energy: 0 } };
  const mergedZero = mergeDraftCards(zeroEnergyRun, pairForLowEnergy[0], pairForLowEnergy[1]);
  check('mergeDraftCards succeeds even at 0⚡ energy', mergedZero !== null && mergedZero.newStar === 2);
}

// Test Lv.4 unit blueprint scaling beyond Lv.3
const lv4Run = { ...lowEnergyBase, unitLevels: { ...lowEnergyBase.unitLevels, pulse: 4 } };
const lv4Pulse = makeUnitCell('pulse', 1, 'right', []).unit!;
const lv4Stats = getUnitCombatStats(lv4Run, lv4Pulse);
check('Lv.4 pulse unit gains +2 DMG over base (total >= 3)', lv4Stats.dmg === 3, `dmg=${lv4Stats.dmg}`);

// Test populateStageBoard relocation when advancing to Stage 2 (rock at 2,2 in Stage 2)
let stageRelocRun = createNewRun(false);
stageRelocRun.board[2][2] = makeUnitCell('flank', 2, 'right', stageRelocRun.relics);
const beforeUnits = stageRelocRun.board.flat().filter((c) => c?.faction === 'unit').length;
const { nextState: shopRun } = transitionToShop(run);
check('transitionToShop generates 3 shop offerings', shopRun.phase === 'SHOP' && shopRun.shopOfferings.length === 3);
const afterClaim = claimShopCard(shopRun, shopRun.shopOfferings[0]);
const stage2 = advanceToNextStage(afterClaim);
check('advanceToNextStage reaches stage 2', stage2.stage === 2 && stage2.phase === 'PLAYING');

const { nextState: shopReloc } = transitionToShop(stageRelocRun);
const stage2Reloc = advanceToNextStage(shopReloc);
const afterUnits = stage2Reloc.board.flat().filter((c) => c?.faction === 'unit').length;
const rockAt22 = stage2Reloc.board[2][2]?.faction === 'rock';
check(
  'Stage 2 preserves displaced unit from rock (2,2) by relocating it',
  rockAt22 && afterUnits === beforeUnits,
  `before=${beforeUnits}, after=${afterUnits}, rockAt22=${rockAt22}`
);

// Test enemy movement strictly along predicted Rift -> Core routes & spawnedFrom metadata
let moveTestRun = createNewRun(false);
for (let r = 0; r < GRID_SIZE; r += 1) {
  for (let c = 0; c < GRID_SIZE; c += 1) {
    if (moveTestRun.board[r][c]?.faction === 'unit') {
      moveTestRun.board[r][c] = null;
    }
  }
}
// Place a friendly Pulse tower right beside/near the center lane to verify routes don't randomly bend around units
moveTestRun.board[0][3] = makeUnitCell('pulse', 1, 'down', []);
const canonicalRoutes = getPredictedEnemyPaths(moveTestRun);
const laneCellSet = new Set<string>();
for (const path of canonicalRoutes) {
  for (const pt of path) laneCellSet.add(`${pt.r},${pt.c}`);
}

moveTestRun = startWaveBattle(moveTestRun);
const spawnedEnemies: Array<{ id: string; r: number; c: number; dist: number; hasSpawnedFrom: boolean }> = [];
for (let r = 0; r < GRID_SIZE; r += 1) {
  for (let c = 0; c < GRID_SIZE; c += 1) {
    const cell = moveTestRun.board[r][c];
    if (cell?.faction === 'enemy' && cell.enemy) {
      spawnedEnemies.push({
        id: cell.enemy.id,
        r,
        c,
        dist: Math.abs(r - moveTestRun.core.r) + Math.abs(c - moveTestRun.core.c),
        hasSpawnedFrom: Boolean(cell.enemy.spawnedFrom),
      });
    }
  }
}
check(
  'startWaveBattle spawns enemies on predicted route tiles with spawnedFrom',
  spawnedEnemies.length > 0 &&
    spawnedEnemies.every((e) => e.hasSpawnedFrom && laneCellSet.has(`${e.r},${e.c}`)),
  `count=${spawnedEnemies.length}`
);

let postMoveRun = moveTestRun;
let allEnemiesStayedOnRoute = true;
for (let b = 0; b < 6; b += 1) {
  postMoveRun = stepCombatTick(postMoveRun).nextState;
  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      if (postMoveRun.board[r][c]?.faction === 'enemy' && !laneCellSet.has(`${r},${c}`)) {
        allEnemiesStayedOnRoute = false;
      }
    }
  }
}
let movedCloser = false;
for (const prev of spawnedEnemies) {
  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      const cell = postMoveRun.board[r][c];
      if (cell?.faction === 'enemy' && cell.enemy?.id === prev.id) {
        const nextDist = Math.abs(r - postMoveRun.core.r) + Math.abs(c - postMoveRun.core.c);
        if (nextDist < prev.dist) movedCloser = true;
      }
    }
  }
}
check('enemies march closer to Core strictly along drawn route tiles', movedCloser && allEnemiesStayedOnRoute);

// Test trailing enemy queues single-file along lane instead of leaving route, and preserves moveCounter
let queueTestRun = createNewRun(false);
for (let r = 0; r < GRID_SIZE; r += 1) {
  for (let c = 0; c < GRID_SIZE; c += 1) {
    if (queueTestRun.board[r][c]?.faction === 'unit') {
      queueTestRun.board[r][c] = null;
    }
  }
}
queueTestRun.phase = 'PLAYING';
queueTestRun.wave.phase = 'BATTLE';
queueTestRun.wave.spawnQueue = [];
const thornStats = ENEMY_BASE_STATS.thorn;
const sporeStats = ENEMY_BASE_STATS.spore;
// Along column c=4 heading south into Core (4,4): blocker Thorn at (2,4), trailing Spore at (1,4)
const blockerThorn = makeEnemyCell('thorn', thornStats.hp, thornStats.coreDmg, thornStats.shieldDmg, thornStats.moveInterval);
const trailingSpore = makeEnemyCell('spore', sporeStats.hp, sporeStats.coreDmg, sporeStats.shieldDmg, sporeStats.moveInterval);
trailingSpore.enemy!.moveCounter = sporeStats.moveInterval - 1;
const sporeId = trailingSpore.enemy!.id;
queueTestRun.board[2][4] = blockerThorn;
queueTestRun.board[1][4] = trailingSpore;

const queueTick = stepCombatTick(queueTestRun).nextState;
let sporeCoord: { r: number; c: number } | null = null;
let sporeCounterAfter = -1;
for (let r = 0; r < GRID_SIZE; r += 1) {
  for (let c = 0; c < GRID_SIZE; c += 1) {
    const e = queueTick.board[r][c]?.enemy;
    if (e?.id === sporeId) {
      sporeCoord = { r, c };
      sporeCounterAfter = e.moveCounter;
    }
  }
}
check(
  'trailing enemy holds single-file on route behind slower ally instead of drifting off-lane',
  sporeCoord !== null && sporeCoord.r === 1 && sporeCoord.c === 4,
  sporeCoord ? `pos=(${sporeCoord.r},${sporeCoord.c})` : 'missing'
);
check(
  'blocked trailing enemy preserves moveCounter instead of resetting to 0',
  sporeCounterAfter >= sporeStats.moveInterval,
  `moveCounter=${sporeCounterAfter}`
);

// Test stunned Hive does not spawn a Spore
let stunHiveRun = createNewRun(false);
for (let r = 0; r < GRID_SIZE; r += 1) {
  for (let c = 0; c < GRID_SIZE; c += 1) {
    if (stunHiveRun.board[r][c]?.faction === 'unit') {
      stunHiveRun.board[r][c] = null;
    }
  }
}
stunHiveRun.phase = 'PLAYING';
stunHiveRun.wave.phase = 'BATTLE';
stunHiveRun.wave.spawnQueue = [];
const hiveStats = ENEMY_BASE_STATS.hive;
const stunnedHive = makeEnemyCell('hive', hiveStats.hp, hiveStats.coreDmg, hiveStats.shieldDmg, hiveStats.moveInterval);
stunnedHive.enemy!.stunnedBeats = 1;
stunnedHive.enemy!.spawnTimer = 1;
stunHiveRun.board[0][0] = stunnedHive;

const afterStunTick = stepCombatTick(stunHiveRun).nextState;
const enemyCountAfterStun = afterStunTick.board.flat().filter((c) => c?.faction === 'enemy').length;
check(
  'stunned hive does not spawn a spore while stunned',
  enemyCountAfterStun === 1,
  `enemies=${enemyCountAfterStun}`
);

// Test #1 Battle micro-controls: Core Shockwave, Overclock, Repair/Reboot, Battle Ram Rotate
let microRun = createNewRun(false);
for (let r = 0; r < GRID_SIZE; r += 1) {
  for (let c = 0; c < GRID_SIZE; c += 1) {
    if (microRun.board[r][c]?.faction === 'unit') microRun.board[r][c] = null;
    microRun.terrain[r][c] = null;
  }
}
microRun.phase = 'PLAYING';
microRun.wave.phase = 'BATTLE';
microRun.wave.energy = 6;
microRun.wave.coreSkillCooldown = 0;
microRun.board[4][3] = makeEnemyCell('spore', 2, 1, 1, 2);
microRun.board[2][3] = makeUnitCell('ram', 1, 'right', []);
microRun.board[2][3]!.unit!.offline = true;
microRun.board[2][3]!.unit!.shieldHp = 0;
microRun.board[5][5] = makeUnitCell('pulse', 1, 'right', []);

const shockRes = triggerCoreShockwave(microRun);
check(
  'triggerCoreShockwave kills nearby spore and starts cooldown',
  shockRes !== null && shockRes.killedCoords.length === 1 && shockRes.nextState.wave.coreSkillCooldown >= 3
);
if (shockRes) microRun = shockRes.nextState;

const ocRes = overclockBattleUnit(microRun, { r: 5, c: 5 });
check(
  'overclockBattleUnit boosts DMG by +2 and costs 2⚡',
  ocRes !== null &&
    ocRes.wave.energy === 4 &&
    Boolean(ocRes.board[5][5]?.unit?.overclocked) &&
    getUnitCombatStats(ocRes, ocRes.board[5][5]!.unit!, 5, 5).dmg === 3
);
if (ocRes) microRun = ocRes;

const rebRes = rebootBattleUnit(microRun, { r: 2, c: 3 });
check(
  'rebootBattleUnit restores offline unit full shield for 2⚡',
  rebRes !== null &&
    rebRes.wave.energy === 2 &&
    !rebRes.board[2][3]?.unit?.offline &&
    rebRes.board[2][3]?.unit?.shieldHp === rebRes.board[2][3]?.unit?.maxShield
);
if (rebRes) microRun = rebRes;

const rotRes = rotateBattleRam(microRun, { r: 2, c: 3 });
check(
  'rotateBattleRam rotates Ram direction mid-battle for 1⚡',
  rotRes !== null && rotRes.wave.energy === 1 && rotRes.board[2][3]?.unit?.direction === 'down'
);

// Test #3 Cross-Unit Synergies (pulse_blast, flank_pulse, ram_bastion)
const synRun = createNewRun(false);
for (let r = 0; r < GRID_SIZE; r += 1) {
  for (let c = 0; c < GRID_SIZE; c += 1) {
    if (synRun.board[r][c]?.faction === 'unit') synRun.board[r][c] = null;
  }
}
synRun.board[1][1] = makeUnitCell('pulse', 1, 'right', []);
synRun.board[1][2] = makeUnitCell('blast', 1, 'right', []);
synRun.board[2][1] = makeUnitCell('flank', 1, 'right', []);
synRun.board[1][0] = makeUnitCell('ram', 1, 'right', []);
const blastStats = getUnitCombatStats(synRun, synRun.board[1][2]!.unit!, 1, 2);
const pulseSyns = getUnitActiveSynergies(synRun.board, 1, 1);
const pulseStats = getUnitCombatStats(synRun, synRun.board[1][1]!.unit!, 1, 1);
const ramShield = getEffectiveUnitMaxShield(synRun, synRun.board[1][0]!.unit!, 1, 0);
check(
  'pulse_blast + flank_pulse + ram_bastion synergies trigger cleanly',
  blastStats.activeSynergies.includes('pulse_blast') &&
    blastStats.dmg >= 3 &&
    pulseSyns.includes('flank_pulse') &&
    pulseStats.range >= 3 &&
    ramShield >= 7
);

// Test #4 Volatile Barrel detonation via applySingleBomb
const barrelRun = createNewRun(false);
barrelRun.consumables = ['single_bomb'];
for (let r = 0; r < GRID_SIZE; r += 1) {
  for (let c = 0; c < GRID_SIZE; c += 1) {
    barrelRun.terrain[r][c] = null;
    if (barrelRun.board[r][c]?.faction === 'enemy') barrelRun.board[r][c] = null;
  }
}
barrelRun.terrain[1][1] = 'volatile_barrel';
barrelRun.board[1][2] = makeEnemyCell('thorn', 8, 2, 1, 3);
const bombRes = applySingleBomb(barrelRun, 1, 1);
check(
  'applySingleBomb detonates volatile_barrel (extraExplosions & double blast)',
  bombRes !== null &&
    bombRes.extraExplosions.length === 1 &&
    bombRes.nextState.terrain[1][1] === null &&
    bombRes.kills === 1,
  bombRes ? `extra=${bombRes.extraExplosions.length}, kills=${bombRes.kills}` : 'null'
);

// Test #5 Difficulty, Meta Tech Lab upgrades, Endless Mode, Campaign Victory & MVP/Tech Cores
const metaRun = createNewRun(false, 'abyss', {
  core_plating: 2,
  starter_energy: 1,
  reserve_gold: 2,
  blueprint_mastery: 3,
  tactical_kit: 2,
});
check(
  'createNewRun applies difficulty & all 5 meta Tech Lab upgrades',
  metaRun.difficulty === 'abyss' &&
    metaRun.core.maxHp === 24 &&
    metaRun.wave.maxEnergy >= 9 &&
    metaRun.coins >= 6 &&
    metaRun.unitLevels.pulse === 2 &&
    metaRun.unitLevels.ram === 2 &&
    metaRun.consumables.includes('single_bomb') &&
    metaRun.metaShockwaveCdReduction === 1
);

metaRun.stage = 6;
metaRun.totalKills = 24;
metaRun.board[5][5] = makeUnitCell('pulse', 2, 'right', []);
metaRun.board[5][5]!.unit!.damageDealt = 42;
metaRun.board[5][5]!.unit!.kills = 9;
const mvp = getRunMvpUnit(metaRun);
check('getRunMvpUnit selects highest-damage unit', mvp !== null && mvp.unit.damageDealt === 42);

const endlessShop = enterEndlessMode(metaRun);
check('enterEndlessMode enables endlessMode & enters SHOP', endlessShop.nextState.endlessMode && endlessShop.nextState.phase === 'SHOP');

const victoryRun = claimCampaignVictory(metaRun);
const techCores = calculateRunTechCores(victoryRun);
check(
  'claimCampaignVictory sets GAME_OVER & rewards scaled Tech Cores',
  victoryRun.phase === 'GAME_OVER' && victoryRun.gameOverReason === 'campaign_victory' && techCores >= 20,
  `techCores=${techCores}`
);

// Test #6 Multi-buy Gold Shop, Prep Energy Surge, and Repeatable Reroll
let goldShopRun = createNewRun(false);
goldShopRun.coins = 30;
const { nextState: shopWithGold } = transitionToShop(goldShopRun);
const c0 = shopWithGold.shopOfferings[0];
const c1 = shopWithGold.shopOfferings[1];
const afterBuy1 = buyShopCard(shopWithGold, c0.uid);
check(
  'buyShopCard deducts Gold, marks card purchased, and stays in SHOP for multi-buy',
  afterBuy1 !== null &&
    afterBuy1.phase === 'SHOP' &&
    afterBuy1.coins < shopWithGold.coins &&
    Boolean(afterBuy1.shopOfferings.find((x) => x.uid === c0.uid)?.purchased)
);
if (afterBuy1) {
  const afterBuy2 = buyShopCard(afterBuy1, c1.uid);
  check(
    'buyShopCard allows buying a second card in the same shop',
    afterBuy2 !== null && afterBuy2.coins < afterBuy1.coins
  );
  const baseForBoost = afterBuy2 || afterBuy1;
  const afterBoost = buyShopEnergyBoost(baseForBoost);
  check(
    'buyShopEnergyBoost spends Gold and carries +2⚡ to next stage Wave 1',
    afterBoost !== null &&
      afterBoost.coins === baseForBoost.coins - SHOP_ENERGY_BOOST_COST &&
      afterBoost.nextStageBonusEnergy === SHOP_ENERGY_BOOST_AMOUNT
  );
  if (afterBoost) {
    const nextStageRun = advanceToNextStage(afterBoost);
    check(
      'advanceToNextStage applies and clears nextStageBonusEnergy',
      nextStageRun.wave.energy >= 8 + SHOP_ENERGY_BOOST_AMOUNT && (nextStageRun.nextStageBonusEnergy || 0) === 0,
      `energy=${nextStageRun.wave.energy}`
    );
  }
  const coinsBeforeReroll = baseForBoost.coins;
  const afterReroll = rerollShopPaid(baseForBoost);
  check(
    'rerollShopPaid deducts 3g and refreshes offerings',
    afterReroll !== null &&
      afterReroll.coins === coinsBeforeReroll - SHOP_REROLL_GOLD_COST &&
      afterReroll.shopOfferings.every((o) => !o.purchased)
  );
}

// Test #7 Focus Fire Targeting (Mortar cluster priority + +1 Focus DMG + auto-clear on death)
let focusRun = createNewRun(false);
for (let r = 0; r < GRID_SIZE; r += 1) {
  for (let c = 0; c < GRID_SIZE; c += 1) {
    if (focusRun.board[r][c]?.faction === 'unit') focusRun.board[r][c] = null;
  }
}
focusRun.phase = 'PLAYING';
focusRun.wave.phase = 'BATTLE';
focusRun.wave.spawnQueue = [];
// Cluster A (3 spores) at (1,1), (1,2), (2,1); Focused lone Thorn (HP 3) at (7,7) within ★2 Blast Mortar range
focusRun.board[4][3] = makeUnitCell('blast', 2, 'right', []);
focusRun.board[1][1] = makeEnemyCell('spore', 3, 1, 1, 2);
focusRun.board[1][2] = makeEnemyCell('spore', 3, 1, 1, 2);
focusRun.board[2][1] = makeEnemyCell('spore', 3, 1, 1, 2);
const focusTargetCell = makeEnemyCell('thorn', 4, 2, 1, 3); // Mortar ★2 base dmg = 3; +1 Focus = 4 -> lethal!
const focusEnemyId = focusTargetCell.enemy!.id;
focusRun.board[7][7] = focusTargetCell;
focusRun = setWaveFocusTarget(focusRun, focusEnemyId);
check('setWaveFocusTarget stores priorityTargetId', focusRun.wave.priorityTargetId === focusEnemyId);

const focusTick = stepCombatTick(focusRun);
check(
  'Focus Fire directs Blast Mortar onto marked enemy cluster, deals +1 bonus DMG for kill, and clears priorityTargetId',
  focusTick.nextState.board[7][7] === null &&
    focusTick.nextState.wave.priorityTargetId === null &&
    focusTick.nextState.board[1][1]?.faction === 'enemy'
);

// Test #8 Void Wisp flies/phases cleanly over rock wall without overwriting rock
let wispRun = createNewRun(false);
for (let r = 0; r < GRID_SIZE; r += 1) {
  for (let c = 0; c < GRID_SIZE; c += 1) {
    if (wispRun.board[r][c]?.faction === 'unit' || wispRun.board[r][c]?.faction === 'rock') {
      wispRun.board[r][c] = null;
    }
  }
}
wispRun.phase = 'PLAYING';
wispRun.wave.phase = 'BATTLE';
wispRun.wave.spawnQueue = [];
wispRun.board[4][2] = makeRockCell();
const wispCell = makeEnemyCell('wisp', 4, 1, 1, 2);
wispCell.enemy!.moveCounter = 1; // ready to move on beat 1
const wispId = wispCell.enemy!.id;
wispRun.board[4][1] = wispCell;
const airPaths = getPredictedAirPaths(wispRun);
const wispOutcome = stepCombatTick(wispRun);
check(
  'Void Wisp phases over rock at (4,2) onto (4,3) without overwriting rock',
  airPaths.length > 0 &&
    wispOutcome.nextState.board[4][2]?.faction === 'rock' &&
    wispOutcome.nextState.board[4][3]?.enemy?.id === wispId
);

// Test #9 Aegis Beetle (warden) shield absorption: heavy Blast chips 1 shield, rapid Pulse strips 2+ shield
let wardenRun = createNewRun(false);
for (let r = 0; r < GRID_SIZE; r += 1) {
  for (let c = 0; c < GRID_SIZE; c += 1) {
    if (wardenRun.board[r][c]?.faction === 'unit' || wardenRun.board[r][c]?.faction === 'enemy') {
      wardenRun.board[r][c] = null;
    }
    wardenRun.terrain[r][c] = null;
  }
}
wardenRun.phase = 'PLAYING';
wardenRun.wave.phase = 'BATTLE';
wardenRun.wave.spawnQueue = [];
wardenRun.board[0][0] = makeUnitCell('blast', 2, 'right', []);
wardenRun.board[0][3] = makeEnemyCell('warden', 6, 2, 2, 3, undefined, undefined, 3);
const afterHeavyWarden = stepCombatTick(wardenRun);
const wardenAfterHeavy = afterHeavyWarden.nextState.board[0][3]?.enemy;
check(
  'Aegis Beetle reduces heavy Mortar hit to 1 shield damage and preserves full HP',
  wardenAfterHeavy !== undefined && wardenAfterHeavy.shield === 2 && wardenAfterHeavy.hp === 6,
  wardenAfterHeavy ? `shield=${wardenAfterHeavy.shield}, hp=${wardenAfterHeavy.hp}` : 'missing'
);

wardenRun.board[0][0] = null;
wardenRun.board[0][2] = makeUnitCell('pulse', 1, 'right', []);
const afterPulseWarden = stepCombatTick(wardenRun);
const wardenAfterPulse = afterPulseWarden.nextState.board[0][3]?.enemy;
check(
  'Rapid Pulse laser strips 2 shield from Aegis Beetle',
  wardenAfterPulse !== undefined && wardenAfterPulse.shield === 1 && wardenAfterPulse.hp === 6,
  wardenAfterPulse ? `shield=${wardenAfterPulse.shield}, hp=${wardenAfterPulse.hp}` : 'missing'
);

// Test built-in Tactical Bomb throwing (throwTacticalBomb)
const bombPrepRun = createNewRun(false);
check(
  'throwTacticalBomb blocked during PREP phase',
  throwTacticalBomb(bombPrepRun, 2, 2) === null
);

let bombBattleRun = startWaveBattle({
  ...bombPrepRun,
  wave: { ...bombPrepRun.wave, energy: TACTICAL_BOMB_COST },
});
for (let r = 0; r < GRID_SIZE; r += 1) {
  for (let c = 0; c < GRID_SIZE; c += 1) {
    if (bombBattleRun.board[r][c]?.faction === 'enemy') bombBattleRun.board[r][c] = null;
    bombBattleRun.terrain[r][c] = null;
  }
}
bombBattleRun.board[1][1] = makeEnemyCell('spore', 3, 1, 1, 2);
bombBattleRun.board[1][2] = makeEnemyCell('thorn', 7, 2, 1, 3);
const focusedTargetId = bombBattleRun.board[1][1]!.enemy!.id;
bombBattleRun = setWaveFocusTarget(bombBattleRun, focusedTargetId);
bombBattleRun.terrain[2][2] = 'volatile_barrel';

const bombOut = throwTacticalBomb(bombBattleRun, 1, 1);
check(
  'throwTacticalBomb spends 3⚡ energy, kills spore + chains volatile_barrel onto thorn',
  bombOut !== null &&
    bombOut.nextState.wave.energy === 0 &&
    bombOut.kills === 2 &&
    bombOut.killedCoords.length === 2 &&
    bombOut.extraExplosions.length === 1 &&
    bombOut.nextState.terrain[2][2] === null &&
    bombOut.nextState.wave.priorityTargetId === null,
  bombOut
    ? `energy=${bombOut.nextState.wave.energy}, kills=${bombOut.kills}, killedCoords=${bombOut.killedCoords.length}, focus=${bombOut.nextState.wave.priorityTargetId}`
    : 'null'
);

if (bombOut) {
  check(
    'throwTacticalBomb blocked when energy < 3⚡',
    throwTacticalBomb(bombOut.nextState, 1, 1) === null
  );
}



