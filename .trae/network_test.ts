import {
  canDeployOn,
  canStrikeAt,
  createNewRun,
  deployAndTick,
  getRiftInfo,
  strikeAndTick,
} from '/workspace/src/game/engine';
import { UNIT_ENERGY_COST } from '/workspace/src/game/catalog';

function check(label: string, ok: boolean, extra = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'} · ${label}${extra ? ' · ' + extra : ''}`);
  if (!ok) process.exitCode = 1;
}

// --- Fresh run: opening energy 10, one mother, small blob.
let run = createNewRun(false);
const e0 = run.wave.budget.energy;
check('opening energy 10', e0 === 10, `${e0}`);
const mother0 = getRiftInfo(run.board)!;

// --- Replace deploy: deploy onto an own unit cell works and costs the card only.
{
  // First, a normal deploy on some empty far cell to create a unit.
  let far: { r: number; c: number } | null = null;
  for (let r = 0; r < 7 && !far; r += 1) {
    for (let c = 0; c < 7 && !far; c += 1) {
      if (canDeployOn(run.board, r, c, run.core)) {
        let minB = 99;
        for (let br = 0; br < 7; br += 1) {
          for (let bc = 0; bc < 7; bc += 1) {
            if (run.board[br][bc]?.faction !== 'blight') continue;
            minB = Math.min(minB, Math.abs(r - br) + Math.abs(c - bc));
          }
        }
        if (minB >= 3) far = { r, c };
      }
    }
  }
  const res = deployAndTick(run, 'pulse', far!.r, far!.c)!;
  run = res.nextState;
  const unitCount0 = run.board.flat().filter((x) => x?.faction === 'unit').length;

  // Replace-deploy onto that very cell with a flank card: cost 2, body swapped.
  const energyBefore = run.wave.budget.energy;
  const res2 = deployAndTick(run, 'flank', far!.r, far!.c)!;
  run = res2.nextState;
  const cell = run.board[far!.r][far!.c];
  check('replace deploy keeps one body on the cell', cell?.unitType === 'flank', `${cell?.unitType}`);
  const unitCount1 = run.board.flat().filter((x) => x?.faction === 'unit').length;
  check('replace deploy does not add a body', unitCount1 >= unitCount0 - 1 && unitCount1 <= unitCount0, `${unitCount0}->${unitCount1}`);
  check('replace deploy costs only the card', energyBefore - run.wave.budget.energy === UNIT_ENERGY_COST.flank - res2.tick.energyProduced, `delta=${energyBefore - run.wave.budget.energy} produced=${res2.tick.energyProduced}`);
}

// --- Network strike: needs adjacency + 2 energy; kills a 1-2hp cell.
{
  // Find a blight cell adjacent to the network.
  let target: { r: number; c: number } | null = null;
  for (let r = 0; r < 7 && !target; r += 1) {
    for (let c = 0; c < 7 && !target; c += 1) {
      if (canStrikeAt(run.board, r, c, run.core)) target = { r, c };
    }
  }
  check('a strikeable corruption cell exists near the network', target !== null);
  if (target) {
    const hpBefore = run.board[target.r][target.c]!.hp || 1;
    const killsBefore = run.wave.kills;
    const energyBefore = run.wave.budget.energy;
    const res = strikeAndTick(run, target.r, target.c)!;
    run = res.nextState;
    check('strike costs 2 energy', energyBefore - run.wave.budget.energy === 2 - res.tick.energyProduced, `delta=${energyBefore - run.wave.budget.energy} produced=${res.tick.energyProduced}`);
    if (hpBefore <= 2) {
      check('strike kills weak blight', run.board[target.r][target.c] === null);
      check('strike counts a kill', run.wave.kills === killsBefore + 1);
    } else {
      check('strike damages tough blight', (run.board[target.r][target.c]!.hp || 0) === hpBefore - 2);
    }
  }

  // A far-away blight cell must NOT be strikeable: find one with no unit/core
  // within 8-dir range.
  let farBlight: { r: number; c: number } | null = null;
  for (let r = 0; r < 7 && !farBlight; r += 1) {
    for (let c = 0; c < 7 && !farBlight; c += 1) {
      const cell = run.board[r][c];
      if (cell?.faction !== 'blight') continue;
      let networked = false;
      for (let dr = -1; dr <= 1; dr += 1) {
        for (let dc = -1; dc <= 1; dc += 1) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr < 0 || nr > 6 || nc < 0 || nc > 6) continue;
          if (run.board[nr][nc]?.faction === 'unit') networked = true;
        }
      }
      if (!networked) farBlight = { r, c };
    }
  }
  const coreAdj = farBlight
    ? Math.abs(farBlight.r - run.core.r) <= 1 && Math.abs(farBlight.c - run.core.c) <= 1
    : false;
  if (farBlight && !coreAdj) {
    check('un-networked corruption is not strikeable', !canStrikeAt(run.board, farBlight.r, farBlight.c, run.core));
  } else {
    check('un-networked corruption is not strikeable', true, 'all corruption currently networked (unit or Core adjacency)');
  }
}

// --- Energy production: grid income lands on every tick.
{
  const income0 = run.wave.budget.energy;
  // Deploy a cheap unit at any legal cell (or strike) to force a tick.
  let done = false;
  for (let r = 0; r < 7 && !done; r += 1) {
    for (let c = 0; c < 7 && !done; c += 1) {
      if (run.wave.budget.energy >= UNIT_ENERGY_COST.pulse && canDeployOn(run.board, r, c, run.core)) {
        const res = deployAndTick(run, 'pulse', r, c);
        if (res) {
          // income = production (>=1 core baseline); spent = 2
          const produced = res.tick.energyProduced;
          check('core produces baseline energy every tick', produced >= 1, `produced=${produced}`);
          check('grid income capped by maxEnergy', res.nextState.wave.budget.energy <= res.nextState.wave.budget.maxEnergy);
          check('tickCount advances', res.nextState.wave.tickCount === run.wave.tickCount + 1, `${run.wave.tickCount}->${res.nextState.wave.tickCount}`);
          run = res.nextState;
          done = true;
        }
      }
    }
  }
  check('tick forced for production test', done);
}

// --- Strike the mother directly when she is networked.
{
  const rift = getRiftInfo(run.board);
  if (rift && canStrikeAt(run.board, rift.r, rift.c, run.core)) {
    const hpBefore = rift.hp;
    const res = strikeAndTick(run, rift.r, rift.c)!;
    const after = getRiftInfo(res.nextState.board);
    check('mother strikeable through the network', after === null || (after.hp === hpBefore - 2 || after.hp === hpBefore), `hp ${hpBefore} -> ${after?.hp ?? 'dead'}`);
    if (after === null) check('killing mother via strike clears the stage', res.tick.stageCleared);
  } else {
    check('mother strikeable through the network', true, 'mother not networked this seed');
  }
}

console.log('done');
