import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bomb,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Coins,
  Cpu,
  Crosshair,
  Crown,
  Flame,
  Heart,
  HelpCircle,
  Home,
  Infinity as InfinityIcon,
  Languages,
  Menu,
  Mountain,
  Radar,
  Shield,
  Snowflake,
  Sparkles,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import {
  BattlefieldCanvas,
  BattlefieldCanvasHandle,
  DragCandidate,
} from './components/BattlefieldCanvas';
import { HandTray } from './components/HandTray';
import { ItemIcon } from './components/ItemIcon';
import {
  AdSimulationModal,
  GameOverModal,
  TechLabModal,
  TitleScreen,
  UnitGuideModal,
  VictoryChoiceModal,
} from './components/Modals';
import { ShopModal } from './components/ShopModal';
import { EnemySilhouetteSvg, UnitSilhouetteSvg } from './components/UnitGlyph';
import { ALL_META_UPGRADES, META_UPGRADE_SPECS } from './game/catalog';
import {
  advanceToNextStage,
  advanceWave,
  applyCoreRepairConsumable,
  applyEmpFreezeConsumable,
  applyEnergyBatteryConsumable,
  applyQuickMerge,
  applyReviveBlast,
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
  generateShopOfferings,
  getPredictedEnemyPaths,
  getRunMvpUnit,
  getUnitActiveSynergies,
  GRID_SIZE,
  MAX_CONSUMABLES,
  MAX_RELICS,
  mergeDraftCards,
  moveOrMergeBoardUnit,
  overclockBattleUnit,
  rebootBattleUnit,
  rerollDraftTray,
  rerollShopPaid,
  rotateBattleRam,
  rotateBoardUnit,
  rotateDirection,
  sellBoardUnit,
  setWaveFocusTarget,
  startWaveBattle,
  stepCombatTick,
  TACTICAL_BOMB_COST,
  throwTacticalBomb,
  transitionToShop,
  triggerCoreShockwave,
} from './game/engine';
import {
  BLOCK_MOD_COPY,
  BOSS_COPY,
  CONSUMABLE_COPY,
  DIFFICULTY_COPY,
  ENEMY_COPY,
  RELIC_COPY,
  SYNERGY_COPY,
  t,
  TERRAIN_COPY,
  UNIT_COPY,
} from './game/i18n';
import { getStageAffix, getStageTheme } from './game/stageThemes';
import { getActiveTutorialStep } from './game/tutorial';
import {
  BlockModId,
  ConsumableId,
  Coord,
  DifficultyId,
  DraftCard,
  EnemyKind,
  Language,
  MetaUpgradeId,
  PersistentStats,
  RelicId,
  RunState,
  ShopCard,
  TerrainType,
  UnitInstance,
} from './game/types';
import { ActiveAdOverlay, AdManager } from './services/adManager';
import { AudioManager } from './services/audioManager';
import {
  clearRunState,
  createDefaultMetaUpgrades,
  loadRunState,
  loadStats,
  saveRunState,
  saveStats,
} from './services/storage';

type DragSource =
  | { kind: 'draft'; card: DraftCard }
  | { kind: 'board'; from: Coord; unit: UnitInstance };

interface DragSession {
  source: DragSource;
  startX: number;
  startY: number;
  x: number;
  y: number;
  isTouch: boolean;
  moved: boolean;
}

function useAnimatedNumber(target: number, durationMs = 300): number {
  const [display, setDisplay] = useState(target);
  const currentRef = useRef(target);

  useEffect(() => {
    const startVal = currentRef.current;
    if (target <= startVal) {
      currentRef.current = target;
      setDisplay(target);
      return;
    }

    let rafId = 0;
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const tNorm = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - tNorm, 3);
      const nextVal = Math.round(startVal + (target - startVal) * eased);
      currentRef.current = nextVal;
      setDisplay(nextVal);
      if (tNorm < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        currentRef.current = target;
        setDisplay(target);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [target, durationMs]);

  return display;
}

export default function App() {
  const [stats, setStats] = useState<PersistentStats>(() => {
    const loaded = loadStats();
    AudioManager.setUserMuted(loaded.muted);
    return loaded;
  });

  const recoverSavedRun = useCallback((saved: RunState): RunState => {
    if (saved.phase === 'PLAYING' && saved.wave.phase === 'WAVE_CLEAR') {
      return advanceWave(saved);
    }
    if (saved.phase === 'PLAYING' && saved.wave.phase === 'STAGE_CLEAR') {
      return transitionToShop(saved).nextState;
    }
    return saved;
  }, []);

  const [savedRunExists, setSavedRunExists] = useState<boolean>(() => loadRunState() !== null);
  const [run, setRun] = useState<RunState>(() => {
    const existing = loadRunState();
    if (existing) {
      if (existing.phase === 'PLAYING' && existing.wave.phase === 'WAVE_CLEAR') {
        return advanceWave(existing);
      }
      if (existing.phase === 'PLAYING' && existing.wave.phase === 'STAGE_CLEAR') {
        return transitionToShop(existing).nextState;
      }
      return existing;
    }
    return { ...createNewRun(false), phase: 'TITLE' };
  });

  const [stageGoldBonus, setStageGoldBonus] = useState<number>(6);
  const [difficulty, setDifficulty] = useState<DifficultyId>('standard');
  const [selectedDraftUid, setSelectedDraftUid] = useState<string | null>(null);
  const [selectedBoardCoord, setSelectedBoardCoord] = useState<Coord | null>(null);
  const [inspectedCoord, setInspectedCoord] = useState<Coord | null>(null);
  const [dragSession, setDragSession] = useState<DragSession | null>(null);
  const [hoverCoord, setHoverCoord] = useState<Coord | null>(null);
  const [bombTargeting, setBombTargeting] = useState<boolean>(false);
  const [bombHover, setBombHover] = useState<Coord | null>(null);
  const [battleSpeed, setBattleSpeed] = useState<1 | 2>(1);
  const [shakeMode, setShakeMode] = useState<'none' | 'normal' | 'hard'>('none');
  const [turnBanner, setTurnBanner] = useState<{ text: string; tone: 'good' | 'warn' | 'danger' } | null>(null);
  const [inspectedRelic, setInspectedRelic] = useState<RelicId | null>(null);
  const [showUnitGuide, setShowUnitGuide] = useState<boolean>(false);
  const [showRulesModal, setShowRulesModal] = useState<boolean>(false);
  const [showTechLab, setShowTechLab] = useState<boolean>(false);
  const [showHeaderMenu, setShowHeaderMenu] = useState<boolean>(false);
  const [showSectorBrief, setShowSectorBrief] = useState<boolean>(false);
  const [earnedTechCores, setEarnedTechCores] = useState<number>(0);
  const [adOverlay, setAdOverlay] = useState<ActiveAdOverlay | null>(null);

  const canvasRef = useRef<BattlefieldCanvasHandle | null>(null);
  const stageTransitionTimerRef = useRef<number | null>(null);
  const turnBannerTimerRef = useRef<number | null>(null);
  const dragRef = useRef<DragSession | null>(null);
  const techCoresBankedRef = useRef<number>(0);
  const runStateRef = useRef(run);
  runStateRef.current = run;

  const lang = stats.language;
  const animatedScore = useAnimatedNumber(run.totalScore, 340);

  useEffect(() => {
    AdManager.setOverlayListener((overlay) => setAdOverlay(overlay));
    return () => AdManager.setOverlayListener(null);
  }, []);

  useEffect(() => {
    if (run.phase === 'PLAYING' || run.phase === 'SHOP') {
      saveRunState(run);
      setSavedRunExists(true);
    } else if (run.phase === 'GAME_OVER') {
      clearRunState();
      setSavedRunExists(false);
    }
  }, [run]);

  useEffect(() => {
    return () => {
      if (stageTransitionTimerRef.current) window.clearTimeout(stageTransitionTimerRef.current);
      if (turnBannerTimerRef.current) window.clearTimeout(turnBannerTimerRef.current);
    };
  }, []);

  const showBanner = useCallback((text: string, tone: 'good' | 'warn' | 'danger' = 'good', ms = 1600) => {
    if (turnBannerTimerRef.current) window.clearTimeout(turnBannerTimerRef.current);
    setTurnBanner({ text, tone });
    turnBannerTimerRef.current = window.setTimeout(() => setTurnBanner(null), ms);
  }, []);

  const triggerShake = useCallback((hard: boolean) => {
    setShakeMode(hard ? 'hard' : 'normal');
    window.setTimeout(() => setShakeMode('none'), hard ? 340 : 240);
  }, []);

  const updateBestStats = useCallback((score: number, stage: number, endlessMode = false) => {
    setStats((prev) => {
      const next: PersistentStats = {
        ...prev,
        bestScore: Math.max(prev.bestScore, score),
        bestStage: Math.max(prev.bestStage, stage),
        bestEndlessStage: endlessMode
          ? Math.max(prev.bestEndlessStage, stage)
          : prev.bestEndlessStage,
      };
      saveStats(next);
      return next;
    });
  }, []);

  // Award Tech Cores & Victory counter cleanly when entering GAME_OVER
  useEffect(() => {
    if (run.phase !== 'GAME_OVER') return;
    const totalForRun = calculateRunTechCores(run);
    const delta = Math.max(0, totalForRun - techCoresBankedRef.current);
    techCoresBankedRef.current += delta;
    setEarnedTechCores(totalForRun);
    const isVictory = run.gameOverReason === 'campaign_victory';

    setStats((prev) => {
      const next: PersistentStats = {
        ...prev,
        bestScore: Math.max(prev.bestScore, run.totalScore),
        bestStage: Math.max(prev.bestStage, run.stage),
        bestEndlessStage: run.endlessMode
          ? Math.max(prev.bestEndlessStage, run.stage)
          : prev.bestEndlessStage,
        victories: isVictory ? prev.victories + 1 : prev.victories,
        techCores: prev.techCores + delta,
      };
      saveStats(next);
      return next;
    });
  }, [run.phase, run.gameOverReason, run.stage, run.totalScore, run.totalKills, run.difficulty, run.endlessMode]);

  const toggleLanguage = useCallback(() => {
    setStats((prev) => {
      const nextLang: Language = prev.language === 'en' ? 'zh' : 'en';
      const next = { ...prev, language: nextLang };
      saveStats(next);
      return next;
    });
  }, []);

  const toggleMute = useCallback(() => {
    setStats((prev) => {
      const muted = !prev.muted;
      AudioManager.setUserMuted(muted);
      const next = { ...prev, muted };
      saveStats(next);
      return next;
    });
  }, []);

  const clearTimers = useCallback(() => {
    if (stageTransitionTimerRef.current) {
      window.clearTimeout(stageTransitionTimerRef.current);
      stageTransitionTimerRef.current = null;
    }
  }, []);

  const startFreshRun = useCallback(
    (lucky: boolean) => {
      clearTimers();
      techCoresBankedRef.current = 0;
      setEarnedTechCores(0);
      const fresh = createNewRun(lucky, difficulty, stats.metaUpgrades);
      setRun(fresh);
      setSelectedDraftUid(null);
      setSelectedBoardCoord(null);
      setInspectedCoord(null);
      setBombTargeting(false);
      setTurnBanner(null);
      setStats((prev) => {
        const next = { ...prev, runsPlayed: prev.runsPlayed + 1 };
        saveStats(next);
        return next;
      });
      AdManager.gameplayStart();
      if (lucky) {
        AudioManager.playRelic();
        showBanner(t(lang, 'Lucky Relic Equipped!', '已装配开局稀有遗物！'), 'good');
      } else {
        AudioManager.playStageClear();
      }
    },
    [clearTimers, difficulty, stats.metaUpgrades, lang, showBanner]
  );

  const handleContinueRun = useCallback(() => {
    clearTimers();
    techCoresBankedRef.current = 0;
    setEarnedTechCores(0);
    const existing = loadRunState();
    if (!existing) {
      startFreshRun(false);
      return;
    }
    setRun(recoverSavedRun(existing));
    setSelectedDraftUid(null);
    setSelectedBoardCoord(null);
    setInspectedCoord(null);
    setBombTargeting(false);
    AdManager.gameplayStart();
  }, [clearTimers, recoverSavedRun, startFreshRun]);

  const handleLuckyStart = useCallback(() => {
    AdManager.showRewarded('lucky_start', () => {
      startFreshRun(true);
    });
  }, [startFreshRun]);

  const handleUpgradeMeta = useCallback((id: MetaUpgradeId) => {
    setStats((prev) => {
      const curLv = prev.metaUpgrades[id] || 0;
      const spec = META_UPGRADE_SPECS[id];
      if (curLv >= spec.maxLevel) return prev;
      const cost = spec.costs[curLv];
      if (prev.techCores < cost) return prev;
      AudioManager.playRelic();
      const next: PersistentStats = {
        ...prev,
        techCores: prev.techCores - cost,
        metaUpgrades: {
          ...prev.metaUpgrades,
          [id]: curLv + 1,
        },
      };
      saveStats(next);
      return next;
    });
  }, []);

  const handleRefundAllMeta = useCallback(() => {
    setStats((prev) => {
      let refund = 0;
      for (const id of ALL_META_UPGRADES) {
        const lv = prev.metaUpgrades[id] || 0;
        const costs = META_UPGRADE_SPECS[id].costs;
        for (let i = 0; i < lv; i += 1) {
          refund += costs[i] || 0;
        }
      }
      if (refund <= 0) return prev;
      AudioManager.playCoin();
      const next: PersistentStats = {
        ...prev,
        techCores: prev.techCores + refund,
        metaUpgrades: createDefaultMetaUpgrades(),
      };
      saveStats(next);
      return next;
    });
  }, []);

  // Derived board helpers
  const predictedPaths = useMemo(() => getPredictedEnemyPaths(run), [run]);

  const remainingEnemies = useMemo(() => {
    let onBoard = 0;
    for (let r = 0; r < GRID_SIZE; r += 1) {
      for (let c = 0; c < GRID_SIZE; c += 1) {
        if (run.board[r][c]?.faction === 'enemy') onBoard += 1;
      }
    }
    return onBoard + run.wave.spawnQueue.length;
  }, [run.board, run.wave.spawnQueue]);

  const selectedDraftCard = useMemo(
    () => run.draft.find((d) => d.uid === selectedDraftUid && !d.purchased) || null,
    [run.draft, selectedDraftUid]
  );

  const selectedBoardUnit = useMemo(() => {
    if (!selectedBoardCoord) return null;
    const cell = run.board[selectedBoardCoord.r]?.[selectedBoardCoord.c];
    if (cell?.faction === 'unit' && cell.unit) {
      return { coord: selectedBoardCoord, unit: cell.unit };
    }
    return null;
  }, [run.board, selectedBoardCoord]);

  const dragCandidate: DragCandidate | null = useMemo(() => {
    if (dragSession && dragSession.moved) {
      if (dragSession.source.kind === 'draft') {
        return {
          unitType: dragSession.source.card.unitType,
          star: dragSession.source.card.star,
          direction: dragSession.source.card.direction,
        };
      }
      return {
        unitType: dragSession.source.unit.unitType,
        star: dragSession.source.unit.star,
        direction: dragSession.source.unit.direction,
        fromBoard: dragSession.source.from,
      };
    }
    if (selectedDraftCard && run.wave.phase === 'PREP') {
      return {
        unitType: selectedDraftCard.unitType,
        star: selectedDraftCard.star,
        direction: selectedDraftCard.direction,
      };
    }
    return null;
  }, [dragSession, selectedDraftCard, run.wave.phase]);

  const quickMergeAction = useMemo(() => findQuickMergeAction(run), [run]);

  // Real-time Auto-Combat Beat Loop
  useEffect(() => {
    if (run.phase !== 'PLAYING' || run.wave.phase !== 'BATTLE' || adOverlay) return;

    const intervalMs = battleSpeed === 2 ? 360 : 720;
    const timer = window.setInterval(() => {
      const latest = runStateRef.current;
      if (latest.phase !== 'PLAYING' || latest.wave.phase !== 'BATTLE') return;

      const outcome = stepCombatTick(latest);
      setRun(outcome.nextState);

      canvasRef.current?.emitBeatFx({
        beams: outcome.beams,
        explosions: outcome.explosions,
        pushes: outcome.pushes,
        floats: outcome.floats,
        killedCoords: outcome.killedCoords,
      });

      if (outcome.coreDamaged > 0) {
        AudioManager.playBossEffect();
        triggerShake(true);
      } else if (outcome.explosions.length > 0) {
        AudioManager.playExplosion();
        triggerShake(false);
      } else if (outcome.killedCoords.length > 0) {
        AudioManager.playClear(1, Math.max(1, outcome.killedCoords.length));
      }
      if (outcome.pushes.length > 0) {
        AudioManager.playRamCrush(outcome.pushes.some((p) => p.isCrush));
      }

      if (outcome.gameOver) {
        AudioManager.playGameOver();
        updateBestStats(
          outcome.nextState.totalScore,
          outcome.nextState.stage,
          outcome.nextState.endlessMode
        );
        AdManager.gameplayStop();
        return;
      }

      if (outcome.stageCleared) {
        AudioManager.playStageClear();
        updateBestStats(
          outcome.nextState.totalScore,
          outcome.nextState.stage,
          outcome.nextState.endlessMode
        );
        if (outcome.nextState.victoryPromptPending) {
          showBanner(
            t(lang, 'Stage 6 Campaign Boss Defeated!', '第 6 关战役首领已被击破！'),
            'good',
            1800
          );
          return;
        }
        showBanner(
          t(lang, `Stage ${outcome.nextState.stage} Cleared!`, `第 ${outcome.nextState.stage} 关防守成功！`),
          'good',
          1400
        );
        if (stageTransitionTimerRef.current) window.clearTimeout(stageTransitionTimerRef.current);
        stageTransitionTimerRef.current = window.setTimeout(() => {
          const { nextState, stageGoldBonus: bonus } = transitionToShop(runStateRef.current);
          setStageGoldBonus(bonus);
          setRun(nextState);
          setSelectedDraftUid(null);
          setSelectedBoardCoord(null);
          setInspectedCoord(null);
          setBombTargeting(false);
        }, 680);
      } else if (outcome.waveCleared) {
        AudioManager.playStageClear();
        const mvp = getRunMvpUnit(outcome.nextState);
        const mvpNote =
          mvp && (mvp.unit.damageDealt || 0) > 0
            ? ` · MVP ${t(
                lang,
                UNIT_COPY[mvp.unit.unitType].shortEn,
                UNIT_COPY[mvp.unit.unitType].shortZh
              )} (${mvp.unit.damageDealt})`
            : '';
        showBanner(
          t(
            lang,
            `Wave ${outcome.nextState.wave.index}/${outcome.nextState.wave.total} Cleared!${mvpNote}`,
            `第 ${outcome.nextState.wave.index}/${outcome.nextState.wave.total} 波肃清！${mvpNote}`
          ),
          'good',
          1300
        );
        if (stageTransitionTimerRef.current) window.clearTimeout(stageTransitionTimerRef.current);
        stageTransitionTimerRef.current = window.setTimeout(() => {
          setBombTargeting(false);
          setBombHover(null);
          setRun((prev) => advanceWave(prev));
        }, 650);
      }
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [
    run.phase,
    run.wave.phase,
    battleSpeed,
    adOverlay,
    lang,
    showBanner,
    triggerShake,
    updateBestStats,
  ]);

  // Global drag tracking for both Draft Cards and Board Units
  useEffect(() => {
    if (!dragSession) return;

    const onPointerMove = (e: PointerEvent) => {
      const cur = dragRef.current;
      if (!cur) return;
      const dist = Math.hypot(e.clientX - cur.startX, e.clientY - cur.startY);
      const moved = cur.moved || dist > 8;
      const next: DragSession = { ...cur, x: e.clientX, y: e.clientY, moved };
      dragRef.current = next;
      setDragSession(next);

      if (moved) {
        const pt = canvasRef.current?.clientToGridCoord(e.clientX, e.clientY, cur.isTouch) ?? null;
        setHoverCoord(pt);
      }
    };

    const finishDrag = (e: PointerEvent, cancelled: boolean) => {
      const cur = dragRef.current;
      dragRef.current = null;
      setDragSession(null);
      setHoverCoord(null);
      if (!cur || cancelled) return;

      if (!cur.moved) {
        if (cur.source.kind === 'draft') {
          const uid = cur.source.card.uid;
          setSelectedBoardCoord(null);
          setInspectedCoord(null);
          const curSelUid = selectedDraftUid;
          if (curSelUid && curSelUid !== uid) {
            const merged = mergeDraftCards(runStateRef.current, curSelUid, uid);
            if (merged) {
              setRun(merged.nextState);
              setSelectedDraftUid(uid);
              AudioManager.playRelic();
              showBanner(
                t(lang, `Cards Merged ★${merged.newStar}!`, `卡片合成 ★${merged.newStar}！`),
                'good',
                1100
              );
              return;
            }
          }
          setSelectedDraftUid((prev) => (prev === uid ? null : uid));
        }
        return;
      }

      const latest = runStateRef.current;

      // Allow dropping a Draft Card directly onto another matching Draft Card in the tray
      if (cur.source.kind === 'draft') {
        const underEl = document.elementFromPoint(e.clientX, e.clientY);
        const targetUid = underEl?.closest<HTMLElement>('[data-draft-uid]')?.dataset.draftUid;
        if (targetUid && targetUid !== cur.source.card.uid) {
          const merged = mergeDraftCards(latest, cur.source.card.uid, targetUid);
          if (merged) {
            setRun(merged.nextState);
            setSelectedDraftUid(targetUid);
            setSelectedBoardCoord(null);
            AudioManager.playRelic();
            showBanner(
              t(lang, `Cards Merged ★${merged.newStar}!`, `卡片合成 ★${merged.newStar}！`),
              'good',
              1100
            );
            return;
          }
          AudioManager.playInvalid();
          return;
        }
      }

      const pt = canvasRef.current?.clientToGridCoord(e.clientX, e.clientY, cur.isTouch) ?? null;
      if (!pt) {
        AudioManager.playInvalid();
        return;
      }

      if (cur.source.kind === 'draft') {
        const res = buyAndPlaceDraftCard(latest, cur.source.card.uid, pt.r, pt.c);
        if (!res) {
          AudioManager.playInvalid();
          return;
        }
        setRun(res.nextState);
        setSelectedDraftUid(null);
        setSelectedBoardCoord(null);
        if (res.merged) {
          AudioManager.playRelic();
          showBanner(t(lang, 'Merged & Upgraded ★!', '合成升星成功！'), 'good', 1100);
        } else {
          AudioManager.playPlace();
        }
      } else {
        const res = moveOrMergeBoardUnit(latest, cur.source.from, pt);
        if (!res) {
          AudioManager.playInvalid();
          return;
        }
        setRun(res.nextState);
        setSelectedBoardCoord(null);
        if (res.merged) {
          AudioManager.playRelic();
          showBanner(t(lang, 'Merged & Upgraded ★!', '合成升星成功！'), 'good', 1100);
        } else {
          AudioManager.playPlace();
        }
      }
    };

    const onPointerUp = (e: PointerEvent) => finishDrag(e, false);
    const onPointerCancel = (e: PointerEvent) => finishDrag(e, true);

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
    };
  }, [dragSession !== null, selectedDraftUid, lang, showBanner]);

  // HandTray & Board Actions
  const handleDraftPointerDown = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>, card: DraftCard) => {
      if (e.button !== 0 && e.pointerType !== 'touch') return;
      if (bombTargeting || run.wave.phase !== 'PREP' || card.purchased) {
        return;
      }
      const isMergingSelected =
        selectedDraftUid !== null &&
        selectedDraftUid !== card.uid &&
        run.draft.some(
          (d) =>
            d.uid === selectedDraftUid &&
            !d.purchased &&
            d.unitType === card.unitType &&
            d.star === card.star &&
            card.star < 3
        );
      const hasTrayMergePartner =
        card.star < 3 &&
        run.draft.some(
          (d) =>
            d.uid !== card.uid &&
            !d.purchased &&
            d.unitType === card.unitType &&
            d.star === card.star
        );
      if (run.wave.energy < card.cost && !isMergingSelected && !hasTrayMergePartner) {
        return;
      }
      AudioManager.playPickup();
      const session: DragSession = {
        source: { kind: 'draft', card },
        startX: e.clientX,
        startY: e.clientY,
        x: e.clientX,
        y: e.clientY,
        isTouch: e.pointerType === 'touch',
        moved: false,
      };
      dragRef.current = session;
      setDragSession(session);
    },
    [bombTargeting, run.wave.phase, run.wave.energy, run.draft, selectedDraftUid]
  );

  const handleBoardUnitDragStart = useCallback(
    (coord: Coord, clientX: number, clientY: number, isTouch: boolean) => {
      if (runStateRef.current.wave.phase !== 'PREP' || bombTargeting) return;
      const cell = runStateRef.current.board[coord.r]?.[coord.c];
      if (!cell || cell.faction !== 'unit' || !cell.unit) return;
      AudioManager.playPickup();
      setSelectedDraftUid(null);
      setSelectedBoardCoord(null);
      setInspectedCoord(null);
      const session: DragSession = {
        source: { kind: 'board', from: coord, unit: cell.unit },
        startX: clientX,
        startY: clientY,
        x: clientX,
        y: clientY,
        isTouch,
        moved: true,
      };
      dragRef.current = session;
      setDragSession(session);
      setHoverCoord(coord);
    },
    [bombTargeting]
  );

  const handleRotateDraft = useCallback((uid: string) => {
    AudioManager.playPickup();
    setRun((prev) => ({
      ...prev,
      draft: prev.draft.map((c) =>
        c.uid === uid ? { ...c, direction: rotateDirection(c.direction) } : c
      ),
    }));
  }, []);

  const handleRotateBoardUnit = useCallback((coord: Coord) => {
    const next = rotateBoardUnit(runStateRef.current, coord);
    if (!next) return;
    AudioManager.playPickup();
    setRun(next);
  }, []);

  const handleSellBoardUnit = useCallback(
    (coord: Coord) => {
      const res = sellBoardUnit(runStateRef.current, coord);
      if (!res) return;
      AudioManager.playCoin();
      setRun(res.nextState);
      setSelectedBoardCoord(null);
      showBanner(
        t(lang, `Sold tower for +${res.refund}⚡`, `回收炮塔，返还 +${res.refund}⚡ 能量`),
        'good',
        1100
      );
    },
    [lang, showBanner]
  );

  const handleRerollDraft = useCallback(() => {
    const next = rerollDraftTray(runStateRef.current);
    if (!next) {
      AudioManager.playInvalid();
      return;
    }
    AudioManager.playPickup();
    setSelectedDraftUid(null);
    setRun(next);
  }, []);

  const handleQuickMerge = useCallback(() => {
    const res = applyQuickMerge(runStateRef.current);
    if (!res) {
      AudioManager.playInvalid();
      return;
    }
    AudioManager.playRelic();
    setSelectedDraftUid(null);
    setSelectedBoardCoord(null);
    setRun(res.nextState);
    showBanner(
      t(lang, `Merged to ★${res.nextStar}!`, `一键合成 ★${res.nextStar} 成功！`),
      'good',
      1100
    );
  }, [lang, showBanner]);

  const handleStartWave = useCallback(() => {
    setSelectedDraftUid(null);
    setSelectedBoardCoord(null);
    setInspectedCoord(null);
    setBombTargeting(false);
    AudioManager.playStageClear();
    setRun((prev) => startWaveBattle(prev));
  }, []);

  const handleCoreShockwave = useCallback(() => {
    const res = triggerCoreShockwave(runStateRef.current);
    if (!res) {
      AudioManager.playInvalid();
      return;
    }
    setRun(res.nextState);
    canvasRef.current?.emitBeatFx({
      beams: [],
      explosions: res.explosions,
      pushes: res.pushes,
      floats: res.floats,
      killedCoords: res.killedCoords,
    });
    AudioManager.playExplosion();
    triggerShake(true);
    showBanner(t(lang, 'Core Shockwave Unleashed!', '核心震荡波释放！'), 'warn', 1100);
  }, [lang, showBanner, triggerShake]);

  const handleOverclockBattleUnit = useCallback(
    (coord: Coord) => {
      const next = overclockBattleUnit(runStateRef.current, coord);
      if (!next) {
        AudioManager.playInvalid();
        return;
      }
      AudioManager.playRelic();
      setRun(next);
      showBanner(t(lang, 'Tower Overclocked (+2 DMG)!', '炮塔已超频 (+2 伤害)！'), 'good', 1000);
    },
    [lang, showBanner]
  );

  const handleRebootBattleUnit = useCallback(
    (coord: Coord) => {
      const next = rebootBattleUnit(runStateRef.current, coord);
      if (!next) {
        AudioManager.playInvalid();
        return;
      }
      AudioManager.playPlace();
      setRun(next);
      showBanner(t(lang, 'Shield Restored & Rebooted!', '护盾满格修复并重启！'), 'good', 1000);
    },
    [lang, showBanner]
  );

  const handleRotateBattleRam = useCallback((coord: Coord) => {
    const next = rotateBattleRam(runStateRef.current, coord);
    if (!next) {
      AudioManager.playInvalid();
      return;
    }
    AudioManager.playPickup();
    setRun(next);
  }, []);

  const handleDismissTutorial = useCallback(() => {
    const cur = runStateRef.current;
    const step = getActiveTutorialStep(cur);
    if (!step) return;
    setRun({ ...cur, tutorialStep: step.id });
  }, []);

  // Keyboard 'R' rotates selected/dragged Ram; 'Escape' cancels bomb aiming
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && bombTargeting) {
        setBombTargeting(false);
        setBombHover(null);
        return;
      }
      if (e.key !== 'r' && e.key !== 'R') return;
      if (runStateRef.current.phase !== 'PLAYING' || runStateRef.current.wave.phase !== 'PREP') return;
      if (selectedBoardCoord) {
        const cell = runStateRef.current.board[selectedBoardCoord.r]?.[selectedBoardCoord.c];
        if (cell?.faction === 'unit' && cell.unit?.unitType === 'ram') {
          handleRotateBoardUnit(selectedBoardCoord);
          return;
        }
      }
      if (selectedDraftUid) {
        handleRotateDraft(selectedDraftUid);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [bombTargeting, selectedBoardCoord, selectedDraftUid, handleRotateBoardUnit, handleRotateDraft]);

  const handleToggleBombTargeting = useCallback(() => {
    const latest = runStateRef.current;
    if (latest.phase !== 'PLAYING') return;
    if (bombTargeting) {
      setBombTargeting(false);
      setBombHover(null);
      AudioManager.playPickup();
      return;
    }
    const hasConsumable = latest.consumables.includes('single_bomb');
    const canThrow = latest.wave.phase === 'BATTLE' && latest.wave.energy >= TACTICAL_BOMB_COST;
    if (!hasConsumable && !canThrow) {
      AudioManager.playInvalid();
      return;
    }
    setSelectedDraftUid(null);
    setSelectedBoardCoord(null);
    setInspectedCoord(null);
    setBombTargeting(true);
    AudioManager.playPickup();
  }, [bombTargeting]);

  const handleCellClick = useCallback(
    (r: number, c: number) => {
      const latest = runStateRef.current;
      if (latest.phase !== 'PLAYING') return;

      // 1. Bomb Target Mode (free Orbital Shell consumable first, else 3⚡ Tactical Bomb in BATTLE)
      if (bombTargeting) {
        const usingConsumable = latest.consumables.includes('single_bomb');
        const res = usingConsumable
          ? applySingleBomb(latest, r, c)
          : throwTacticalBomb(latest, r, c);
        setBombTargeting(false);
        setBombHover(null);
        setInspectedCoord(null);
        if (!res) {
          AudioManager.playInvalid();
          return;
        }
        setRun(res.nextState);
        canvasRef.current?.emitBeatFx({
          beams: [
            usingConsumable
              ? {
                  from: { r: 0, c },
                  to: { r, c },
                  color: '#FB7185',
                  kind: 'orbital',
                }
              : {
                  from: latest.core,
                  to: { r, c },
                  color: '#F97316',
                  kind: 'mortar',
                  star: 2,
                },
          ],
          explosions: [res.explosion, ...res.extraExplosions],
          pushes: [],
          floats: res.floats,
          killedCoords: res.killedCoords,
        });
        AudioManager.playExplosion();
        triggerShake(true);
        if (res.kills > 0) {
          showBanner(
            t(lang, `Bomb Hit: ${res.kills} Eliminated!`, `炸弹命中：击杀 ${res.kills} 名敌军！`),
            'good',
            1000
          );
        }
        return;
      }

      const clicked = latest.board[r]?.[c] ?? null;
      const terrainAt = latest.terrain[r]?.[c] ?? null;
      const isCore = r === latest.core.r && c === latest.core.c;

      if (latest.wave.phase !== 'PREP') {
        if (latest.wave.phase === 'BATTLE' && clicked?.faction === 'unit') {
          AudioManager.playPickup();
          setInspectedCoord(null);
          setSelectedBoardCoord((prev) => (prev && prev.r === r && prev.c === c ? null : { r, c }));
        } else if (latest.wave.phase === 'BATTLE' && clicked?.faction === 'enemy' && clicked.enemy) {
          const isSameFocused = latest.wave.priorityTargetId === clicked.enemy.id;
          const nextTargetId = isSameFocused ? null : clicked.enemy.id;
          AudioManager.playPickup();
          setRun((prev) => setWaveFocusTarget(prev, nextTargetId));
          setSelectedBoardCoord(null);
          setInspectedCoord(isSameFocused ? null : { r, c });
          showBanner(
            nextTargetId
              ? t(lang, 'Focus Target Locked (+1 DMG)!', '已集火锁定目标 (+1 伤害)！')
              : t(lang, 'Focus Lock Cleared', '已取消集火锁定'),
            'warn',
            900
          );
        } else if (clicked || terrainAt || isCore) {
          AudioManager.playPickup();
          setSelectedBoardCoord(null);
          setInspectedCoord((prev) => (prev && prev.r === r && prev.c === c ? null : { r, c }));
        } else {
          setSelectedBoardCoord(null);
          setInspectedCoord(null);
        }
        return;
      }

      // 2. Place / Merge currently selected Draft Card
      if (selectedDraftUid) {
        const res = buyAndPlaceDraftCard(latest, selectedDraftUid, r, c);
        if (res) {
          setRun(res.nextState);
          setSelectedDraftUid(null);
          setInspectedCoord(null);
          if (res.merged) {
            AudioManager.playRelic();
            showBanner(t(lang, 'Merged & Upgraded ★!', '合成升星成功！'), 'good', 1100);
          } else {
            AudioManager.playPlace();
          }
          return;
        }
      }

      // 3. Move / Merge / Swap selected Board Unit on click
      if (selectedBoardCoord) {
        if (selectedBoardCoord.r === r && selectedBoardCoord.c === c) {
          setSelectedBoardCoord(null);
          return;
        }
        const res = moveOrMergeBoardUnit(latest, selectedBoardCoord, { r, c });
        if (res) {
          setRun(res.nextState);
          setSelectedBoardCoord(null);
          setInspectedCoord(null);
          if (res.merged) {
            AudioManager.playRelic();
            showBanner(t(lang, 'Merged & Upgraded ★!', '合成升星成功！'), 'good', 1100);
          } else {
            AudioManager.playPlace();
          }
          return;
        }
      }

      // 4. Select friendly unit on board OR inspect non-unit cell (Rift / Enemy / Core / Rock / Terrain)
      if (clicked?.faction === 'unit') {
        AudioManager.playPickup();
        setSelectedDraftUid(null);
        setInspectedCoord(null);
        setSelectedBoardCoord({ r, c });
      } else if (clicked || terrainAt || isCore) {
        AudioManager.playPickup();
        setSelectedDraftUid(null);
        setSelectedBoardCoord(null);
        setInspectedCoord((prev) => (prev && prev.r === r && prev.c === c ? null : { r, c }));
      } else {
        setSelectedDraftUid(null);
        setSelectedBoardCoord(null);
        setInspectedCoord(null);
      }
    },
    [bombTargeting, selectedDraftUid, selectedBoardCoord, lang, showBanner, triggerShake]
  );

  // Consumables
  const handleUseConsumable = useCallback(
    (id: ConsumableId) => {
      const latest = runStateRef.current;
      if (latest.phase !== 'PLAYING') return;

      if (id === 'single_bomb') {
        setBombTargeting((prev) => !prev);
        setSelectedDraftUid(null);
        setSelectedBoardCoord(null);
        AudioManager.playPickup();
        return;
      }
      if (id === 'core_repair') {
        const next = applyCoreRepairConsumable(latest);
        if (!next) return;
        AudioManager.playRelic();
        setRun(next);
        showBanner(t(lang, 'Core Repaired +5 HP!', '核心已紧急修复 +5 HP！'), 'good', 1200);
        return;
      }
      if (id === 'reroll_hand') {
        const next = applyEnergyBatteryConsumable(latest);
        if (!next) return;
        AudioManager.playCoin();
        setRun(next);
        showBanner(t(lang, '+4⚡ Energy Injected!', '充能成功，当前波次 +4⚡ 能量！'), 'good', 1200);
        return;
      }
      if (id === 'extra_swap') {
        const next = applyEmpFreezeConsumable(latest);
        if (!next) return;
        AudioManager.playBossEffect();
        setRun(next);
        showBanner(t(lang, 'EMP Freeze: Enemies Stunned 2 Beats!', '电磁脉冲生效：全体敌军冻结 2 拍！'), 'warn', 1400);
      }
    },
    [lang, showBanner]
  );

  // Shop handlers
  const handleProceedNextStage = useCallback((baseRun: RunState) => {
    const proceed = () => {
      const nextStageRun = advanceToNextStage(baseRun);
      setRun(nextStageRun);
      setSelectedDraftUid(null);
      setSelectedBoardCoord(null);
      setInspectedCoord(null);
      setBombTargeting(false);
    };
    if (baseRun.stage % 3 === 0) {
      AdManager.showInterstitial(proceed);
    } else {
      proceed();
    }
  }, []);

  const handleShopBuyCard = useCallback((card: ShopCard) => {
    const next = buyShopCard(runStateRef.current, card.uid);
    if (!next) {
      AudioManager.playInvalid();
      return;
    }
    AudioManager.playRelic();
    setRun(next);
  }, []);

  const handleShopBuyEnergyBoost = useCallback(() => {
    const next = buyShopEnergyBoost(runStateRef.current);
    if (!next) {
      AudioManager.playInvalid();
      return;
    }
    AudioManager.playCoin();
    setRun(next);
  }, []);

  const handleShopPaidReroll = useCallback(() => {
    const next = rerollShopPaid(runStateRef.current);
    if (!next) {
      AudioManager.playInvalid();
      return;
    }
    AudioManager.playCoin();
    setRun(next);
  }, []);

  const handleShopAdReroll = useCallback(() => {
    const cur = runStateRef.current;
    if (cur.shopRerollUsedAd) return;
    AdManager.showRewarded('free_reroll', () => {
      AudioManager.playRelic();
      setRun((prev) => ({
        ...prev,
        shopRerollUsedAd: true,
        shopOfferings: generateShopOfferings(prev),
      }));
    });
  }, []);

  const handleShopTakeAllAd = useCallback(() => {
    const cur = runStateRef.current;
    if (cur.shopTakeAllUsed) return;
    AdManager.showRewarded('take_all', () => {
      AudioManager.playStageClear();
      let updated = { ...runStateRef.current, shopTakeAllUsed: true };
      const claimedUids = new Set<string>();
      for (const card of updated.shopOfferings) {
        if (!card.purchased) {
          updated = claimShopCard(updated, card);
          claimedUids.add(card.uid);
        }
      }
      updated = {
        ...updated,
        shopOfferings: updated.shopOfferings.map((c) =>
          claimedUids.has(c.uid) ? { ...c, purchased: true } : c
        ),
      };
      handleProceedNextStage(updated);
    });
  }, [handleProceedNextStage]);

  const handleReviveAd = useCallback(() => {
    AdManager.showRewarded('revive_blast', () => {
      AudioManager.playStageClear();
      setRun((prev) => applyReviveBlast(prev));
      AdManager.gameplayStart();
    });
  }, []);

  const handleSurviveWithRepairKit = useCallback(() => {
    const cur = runStateRef.current;
    const repaired = applyCoreRepairConsumable(cur);
    if (!repaired) return;
    AudioManager.playRelic();
    setRun({
      ...repaired,
      phase: 'PLAYING',
      gameOverReason: null,
      wave: {
        ...repaired.wave,
        freezeBeats: Math.max(repaired.wave.freezeBeats, 2),
      },
    });
    AdManager.gameplayStart();
  }, []);

  const handleEnterEndless = useCallback(() => {
    AudioManager.playStageClear();
    const { nextState, stageGoldBonus: bonus } = enterEndlessMode(runStateRef.current);
    setStageGoldBonus(bonus);
    setRun(nextState);
    setSelectedDraftUid(null);
    setSelectedBoardCoord(null);
    setInspectedCoord(null);
    setBombTargeting(false);
    showBanner(t(lang, 'Entered Endless Abyss!', '已开启无尽深渊模式！'), 'warn', 1500);
  }, [lang, showBanner]);

  const handleClaimCampaignVictory = useCallback(() => {
    AudioManager.playStageClear();
    AdManager.gameplayStop();
    setRun((prev) => claimCampaignVictory(prev));
  }, []);

  if (run.phase === 'TITLE') {
    return (
      <>
        <TitleScreen
          stats={stats}
          hasSavedRun={savedRunExists}
          difficulty={difficulty}
          language={lang}
          onSelectDifficulty={setDifficulty}
          onOpenTechLab={() => setShowTechLab(true)}
          onToggleLanguage={toggleLanguage}
          onContinueRun={handleContinueRun}
          onStartNormal={() => startFreshRun(false)}
          onLuckyStart={handleLuckyStart}
        />
        {showTechLab && (
          <TechLabModal
            stats={stats}
            language={lang}
            onUpgrade={handleUpgradeMeta}
            onRefundAll={handleRefundAllMeta}
            onClose={() => setShowTechLab(false)}
          />
        )}
        {adOverlay && <AdSimulationModal overlay={adOverlay} language={lang} />}
      </>
    );
  }

  const stageTheme = getStageTheme(run.stage);
  const stageAffix = getStageAffix(run.stage);
  const bossCopy = run.boss ? BOSS_COPY[run.boss.id] : null;
  const diffCopy = DIFFICULTY_COPY[run.difficulty || 'standard'];
  const coreHpPct = Math.max(0, Math.min(100, (run.core.hp / run.core.maxHp) * 100));
  const leveledUnits = (Object.entries(run.unitLevels) as [keyof RunState['unitLevels'], number][]).filter(
    ([, lv]) => lv > 1
  );
  const activeMods = (Object.entries(run.blockMods) as [BlockModId, number][]).filter(
    ([, stacks]) => stacks > 0
  );

  const activeBossOnBoard = (() => {
    for (let r = 0; r < GRID_SIZE; r += 1) {
      for (let c = 0; c < GRID_SIZE; c += 1) {
        const cell = run.board[r][c];
        if (cell?.faction === 'enemy' && cell.enemy?.kind === 'boss') {
          return cell.enemy;
        }
      }
    }
    return null;
  })();
  const queuedBossSpawn =
    !activeBossOnBoard && run.boss
      ? run.wave.spawnQueue.find((q) => q.kind === 'boss') || null
      : null;

  return (
    <div className="min-h-dvh bg-arena-stage text-slate-100 flex flex-col">
      {/* Top Tactical HUD Bar — clean typographic layout with collapsed menu */}
      <header className="w-full max-w-6xl mx-auto px-3 sm:px-5 pt-2.5 pb-1.5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {/* Core HP */}
          <div className="flex items-center gap-2">
            <Heart
              className={`w-4 h-4 shrink-0 ${
                run.core.hp <= 6 ? 'text-rose-400 animate-pulse fill-rose-500/40' : 'text-cyan-400 fill-cyan-400/20'
              }`}
            />
            <div className="w-20 sm:w-24 h-2 rounded-full bg-slate-800 overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${
                  run.core.hp <= 6 ? 'bg-rose-500' : 'bg-cyan-400'
                }`}
                style={{ width: `${coreHpPct}%` }}
              />
            </div>
            <span
              className={`font-mono-num text-xs sm:text-sm font-extrabold ${
                run.core.hp <= 6 ? 'text-rose-300' : 'text-cyan-200'
              }`}
            >
              {run.core.hp}/{run.core.maxHp}
            </span>
          </div>

          <span aria-hidden="true" className="text-slate-700 hidden sm:inline">·</span>

          {/* Stage & Wave */}
          <div className="flex items-center gap-1.5 text-xs sm:text-sm font-bold font-mono-num">
            {run.endlessMode && (
              <InfinityIcon className="w-4 h-4 text-fuchsia-400 shrink-0" />
            )}
            <span className="text-slate-100">
              {run.endlessMode
                ? t(lang, `Endless ${run.stage}`, `无尽 ${run.stage}`)
                : t(lang, `Stage ${run.stage}`, `第 ${run.stage} 关`)}
            </span>
            <span className="text-slate-600">·</span>
            <span className="text-sky-300">
              {t(lang, `Wave ${run.wave.index}/${run.wave.total}`, `波次 ${run.wave.index}/${run.wave.total}`)}
            </span>
            {run.difficulty !== 'standard' && (
              <>
                <span className="text-slate-600">·</span>
                <span className={run.difficulty === 'abyss' ? 'text-rose-300' : 'text-amber-300'}>
                  {t(lang, diffCopy.nameEn, diffCopy.nameZh)}
                </span>
              </>
            )}
            {run.boss && (
              <Crown className="w-3.5 h-3.5 text-amber-400 ml-0.5" />
            )}
          </div>

          <span aria-hidden="true" className="text-slate-700">·</span>

          {/* Coins & Score */}
          <div className="flex items-center gap-3 font-mono-num text-xs sm:text-sm font-bold">
            <span className="inline-flex items-center gap-1 text-amber-300">
              <Coins className="w-3.5 h-3.5 text-amber-400" />
              {run.coins}
            </span>
            <span className="text-slate-300 hidden xs:inline">
              {animatedScore.toLocaleString()} {t(lang, 'PTS', '分')}
            </span>
          </div>
        </div>

        {/* Collapsed Utility Controls: quick Mute + Menu drawer */}
        <div className="relative flex items-center gap-1.5">
          <button
            type="button"
            onClick={toggleMute}
            aria-label={t(lang, 'Toggle audio', '切换音效')}
            className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 border border-slate-700/80 transition-colors cursor-pointer"
          >
            {stats.muted ? <VolumeX className="w-4 h-4 text-slate-500" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => setShowHeaderMenu((prev) => !prev)}
            aria-expanded={showHeaderMenu}
            aria-label={t(lang, 'Open menu', '打开菜单')}
            className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-bold text-slate-200 hover:text-white hover:bg-slate-800 border border-slate-700/80 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Menu className="w-4 h-4" />
            <span className="hidden sm:inline">{t(lang, 'Menu', '菜单')}</span>
          </button>

          {showHeaderMenu && (
            <>
              <div
                className="fixed inset-0 z-30"
                onClick={() => setShowHeaderMenu(false)}
                aria-hidden="true"
              />
              <div className="absolute right-0 top-full mt-1.5 z-40 w-44 rounded-xl bg-[#151E2E] border border-slate-600/90 shadow-2xl p-1.5 flex flex-col gap-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setShowHeaderMenu(false);
                    setShowUnitGuide(true);
                  }}
                  className="w-full px-2.5 py-2 rounded-lg text-left text-slate-100 hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span>{t(lang, 'Unit & Enemy Guide', '炮塔与敌军图鉴')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowHeaderMenu(false);
                    setShowRulesModal(true);
                  }}
                  className="w-full px-2.5 py-2 rounded-lg text-left text-slate-100 hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                >
                  <HelpCircle className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>{t(lang, 'How to Play', '玩法说明')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowHeaderMenu(false);
                    toggleLanguage();
                  }}
                  className="w-full px-2.5 py-2 rounded-lg text-left text-slate-100 hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                >
                  <Languages className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span>{lang === 'en' ? '切换为中文' : 'Switch to English'}</span>
                </button>
                <div className="my-0.5 border-t border-slate-700/80" />
                <button
                  type="button"
                  onClick={() => {
                    setShowHeaderMenu(false);
                    clearTimers();
                    AdManager.gameplayStop();
                    setRun((prev) => ({ ...prev, phase: 'TITLE' }));
                  }}
                  className="w-full px-2.5 py-2 rounded-lg text-left text-rose-200 hover:bg-rose-950/60 flex items-center gap-2 cursor-pointer"
                >
                  <Home className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                  <span>{t(lang, 'Return to Title', '返回主菜单')}</span>
                </button>
              </div>
            </>
          )}
        </div>
      </header>

      {/* Main Battlefield + Command Sidebar */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-3 sm:px-5 py-2.5 flex flex-col lg:flex-row items-center lg:items-start justify-center gap-4">
        {/* Left/Center Column: Stage Status + 9x9 Battlefield + HandTray */}
        <section className="flex flex-col items-center gap-2">
          {/* Compact Stage Context Strip */}
          <div className="w-[min(95vw,560px)] lg:w-[560px] flex items-center justify-between gap-2 text-xs px-1">
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-bold text-slate-200 truncate">
                {t(lang, stageTheme.nameEn, stageTheme.nameZh)}
              </span>
              {bossCopy && (
                <span className="text-rose-300 font-bold truncate">
                  · {t(lang, bossCopy.nameEn, bossCopy.nameZh)}
                </span>
              )}
              {!bossCopy && stageAffix && (
                <span className="text-amber-300 font-semibold truncate">
                  · {t(lang, stageAffix.nameEn, stageAffix.nameZh)}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {run.wave.phase === 'BATTLE' && run.wave.priorityTargetId && (
                <button
                  type="button"
                  onClick={() => setRun((prev) => setWaveFocusTarget(prev, null))}
                  className="inline-flex items-center gap-1 text-amber-300 hover:text-amber-200 font-bold cursor-pointer"
                >
                  <Crosshair className="w-3.5 h-3.5" />
                  <span>{t(lang, 'Clear Focus', '取消集火')}</span>
                </button>
              )}
              {run.wave.freezeBeats > 0 && (
                <span className="inline-flex items-center gap-1 text-cyan-300 font-bold font-mono-num">
                  <Snowflake className="w-3.5 h-3.5" />
                  {run.wave.freezeBeats}
                </span>
              )}
              {bombTargeting && (
                <button
                  type="button"
                  onClick={() => {
                    setBombTargeting(false);
                    setBombHover(null);
                  }}
                  className="inline-flex items-center gap-1 text-rose-300 hover:text-rose-200 font-bold cursor-pointer"
                >
                  <Bomb className="w-3.5 h-3.5" />
                  <span>{t(lang, 'Cancel Strike', '取消轰炸')}</span>
                </button>
              )}
            </div>
          </div>

          {/* Boss Health / Incoming HUD Bar */}
          {run.boss && bossCopy && (activeBossOnBoard || queuedBossSpawn) && (
            <div className="w-[min(95vw,560px)] lg:w-[560px] bg-[#1B1226] border border-rose-500/70 rounded-xl px-3 py-2 flex items-center gap-2.5 shadow-lg">
              <EnemySilhouetteSvg
                kind="boss"
                bossId={run.boss.id}
                hp={activeBossOnBoard ? activeBossOnBoard.hp : queuedBossSpawn?.hp || 40}
                className="w-8 h-8 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2 text-xs font-extrabold">
                  <span className="text-rose-200 truncate">
                    {t(lang, bossCopy.nameEn, bossCopy.nameZh)}
                    {activeBossOnBoard?.enraged && (
                      <span className="ml-1.5 text-amber-300 text-[10px]">
                        [{t(lang, 'ENRAGED', '狂暴')}]
                      </span>
                    )}
                  </span>
                  <span className="font-mono-num text-rose-300 shrink-0">
                    {activeBossOnBoard
                      ? `${activeBossOnBoard.hp}/${activeBossOnBoard.maxHp} HP`
                      : t(
                          lang,
                          `Arriving in ${Math.max(0, (queuedBossSpawn?.delayBeats || 0) - run.wave.beat)}b`,
                          `${Math.max(0, (queuedBossSpawn?.delayBeats || 0) - run.wave.beat)} 拍后降临`
                        )}
                  </span>
                </div>
                {activeBossOnBoard ? (
                  <div className="w-full h-1.5 rounded-full bg-slate-900 overflow-hidden mt-1">
                    <div
                      className="h-full bg-gradient-to-r from-rose-500 to-fuchsia-400 transition-all duration-200"
                      style={{
                        width: `${Math.max(
                          0,
                          Math.min(
                            100,
                            (activeBossOnBoard.hp / Math.max(1, activeBossOnBoard.maxHp)) * 100
                          )
                        )}%`,
                      }}
                    />
                  </div>
                ) : (
                  <div className="text-[11px] text-purple-200/85 truncate mt-0.5">
                    {t(lang, bossCopy.descEn, bossCopy.descZh)}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Battlefield Canvas with Shake Wrapper & Floating Banner */}
          <div
            className={`relative ${
              shakeMode === 'hard'
                ? 'animate-board-shake-hard'
                : shakeMode === 'normal'
                ? 'animate-board-shake'
                : ''
            }`}
          >
            <BattlefieldCanvas
              ref={canvasRef}
              run={run}
              wavePhase={run.wave.phase}
              board={run.board}
              terrain={run.terrain}
              core={run.core}
              predictedPaths={predictedPaths}
              spawnQueue={run.wave.spawnQueue}
              hoverCoord={hoverCoord}
              dragCandidate={dragCandidate}
              selectedBoardCoord={selectedBoardCoord}
              inspectedCoord={inspectedCoord}
              bombTargeting={bombTargeting}
              bombHover={bombHover}
              battleSpeed={battleSpeed}
              language={lang}
              onCellClick={handleCellClick}
              onBoardUnitDragStart={handleBoardUnitDragStart}
              onBoardPointerMove={(r, c) => {
                if (bombTargeting) setBombHover({ r, c });
                else if (selectedDraftUid) setHoverCoord({ r, c });
              }}
              onBoardPointerLeave={() => {
                setBombHover(null);
                if (!dragSession) setHoverCoord(null);
              }}
            />

            {turnBanner && (
              <div
                className={`pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-lg border text-xs font-extrabold shadow-xl whitespace-nowrap ${
                  turnBanner.tone === 'danger'
                    ? 'bg-rose-950/95 border-rose-400 text-rose-100'
                    : turnBanner.tone === 'warn'
                    ? 'bg-cyan-950/95 border-cyan-400 text-cyan-100'
                    : 'bg-emerald-950/95 border-emerald-400 text-emerald-100'
                }`}
              >
                {turnBanner.text}
              </div>
            )}
          </div>

          {/* Non-Unit Cell Inspector (Rift / Enemy / Core / Rock / Terrain / Battle Unit) */}
          {inspectedCoord && !(run.wave.phase === 'PREP' && selectedBoardUnit) && (() => {
            const { r, c } = inspectedCoord;
            const cell = run.board[r]?.[c] ?? null;
            const terrainHere = run.terrain[r]?.[c] ?? null;
            const isCore = r === run.core.r && c === run.core.c;
            if (!cell && !terrainHere && !isCore) return null;

            const terrainLabel = (tt: TerrainType) => {
              const tc = TERRAIN_COPY[tt];
              const cls =
                tt === 'power_pad'
                  ? 'text-sky-300'
                  : tt === 'gold_vein'
                  ? 'text-yellow-300'
                  : tt === 'repair'
                  ? 'text-emerald-300'
                  : tt === 'volatile_barrel'
                  ? 'text-orange-300'
                  : tt === 'overclock_rune'
                  ? 'text-purple-300'
                  : 'text-indigo-300';
              return {
                name: t(lang, tc.nameEn, tc.nameZh),
                desc: t(lang, tc.descEn, tc.descZh),
                cls,
              };
            };

            if (isCore) {
              return (
                <div className="w-[min(95vw,560px)] lg:w-[560px] bg-[#151E2E] border border-cyan-500/70 rounded-xl px-3 py-2 flex items-center justify-between gap-2 shadow-lg">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-cyan-950/90 border border-cyan-400/70 flex items-center justify-center shrink-0">
                      <Heart className="w-4 h-4 text-cyan-300 fill-cyan-400/30" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-cyan-200">
                        {t(lang, 'Core Beacon', '核心信标')} ·{' '}
                        <span className="font-mono-num">
                          {run.core.hp}/{run.core.maxHp} HP
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-300 truncate">
                        {t(
                          lang,
                          'Defend at all costs — hostiles reaching here damage Core HP.',
                          '务必守住此处！敌军闯入核心格将直接扣除核心生命。'
                        )}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setInspectedCoord(null)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0"
                    aria-label={t(lang, 'Close inspector', '关闭')}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            }

            if (cell?.faction === 'rift') {
              const queuedHere = run.wave.spawnQueue.filter(
                (q) => q.riftCoord.r === r && q.riftCoord.c === c
              );
              const counts = new Map<EnemyKind, number>();
              let nextBeat = Infinity;
              for (const q of queuedHere) {
                counts.set(q.kind, (counts.get(q.kind) ?? 0) + 1);
                if (q.delayBeats < nextBeat) nextBeat = q.delayBeats;
              }
              const summaryText = Array.from(counts.entries())
                .map(([k, n]) => `${t(lang, ENEMY_COPY[k].nameEn, ENEMY_COPY[k].nameZh)} ×${n}`)
                .join(' · ');

              return (
                <div className="w-[min(95vw,560px)] lg:w-[560px] bg-[#151E2E] border border-fuchsia-500/70 rounded-xl px-3 py-2 flex items-center justify-between gap-2 shadow-lg">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-fuchsia-950/90 border border-fuchsia-400/70 flex items-center justify-center shrink-0">
                      <Radar className="w-4 h-4 text-fuchsia-300" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-fuchsia-200 truncate">
                        {t(
                          lang,
                          `Blight Rift #${cell.riftIndex ?? 1}`,
                          `腐化裂隙 #${cell.riftIndex ?? 1}`
                        )}{' '}
                        <span className="font-mono-num text-fuchsia-300">
                          ({queuedHere.length} {t(lang, 'queued', '待出兵')})
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-300 truncate">
                        {queuedHere.length > 0
                          ? `${summaryText}${
                              Number.isFinite(nextBeat) && nextBeat > 0
                                ? ` · ${t(lang, `next in ${nextBeat}b`, `${nextBeat}拍后增援`)}`
                                : ''
                            }`
                          : t(
                              lang,
                              'All hostiles from this rift have deployed.',
                              '该裂隙本波敌军已全部涌出。'
                            )}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setInspectedCoord(null)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0"
                    aria-label={t(lang, 'Close inspector', '关闭')}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            }

            if (cell?.faction === 'enemy' && cell.enemy) {
              const enemy = cell.enemy;
              const copy = ENEMY_COPY[enemy.kind];
              const isFocused = run.wave.priorityTargetId === enemy.id;
              const bossLabel =
                enemy.kind === 'boss' && enemy.bossId
                  ? t(lang, BOSS_COPY[enemy.bossId].nameEn, BOSS_COPY[enemy.bossId].nameZh)
                  : null;
              return (
                <div className="w-[min(95vw,560px)] lg:w-[560px] bg-[#151E2E] border border-rose-500/70 rounded-xl px-3 py-2 flex items-center justify-between gap-2 shadow-lg">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <EnemySilhouetteSvg
                      kind={enemy.kind}
                      bossId={enemy.bossId}
                      hp={enemy.hp}
                      className="w-9 h-9 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">
                        {bossLabel ?? t(lang, copy.nameEn, copy.nameZh)}{' '}
                        {isFocused && (
                          <span className="text-amber-300 font-mono-num">
                            [{t(lang, 'FOCUSED +1 DMG', '已集火 +1伤')}]
                          </span>
                        )}
                        {enemy.stunnedBeats > 0 && (
                          <span className="ml-1 text-cyan-300 font-mono-num">
                            [{t(lang, `Stunned ${enemy.stunnedBeats}b`, `眩晕 ${enemy.stunnedBeats}拍`)}]
                          </span>
                        )}
                        {(enemy.slowedBeats || 0) > 0 && (
                          <span className="ml-1 text-indigo-300 font-mono-num">
                            [{t(lang, `Slow ${enemy.slowedBeats}b`, `减速 ${enemy.slowedBeats}拍`)}]
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-mono-num text-slate-300 truncate">
                        {(enemy.maxShield || 0) > 0 && (
                          <span className="text-cyan-300 mr-1.5">
                            🛡{enemy.shield || 0}/{enemy.maxShield} ·
                          </span>
                        )}
                        HP {enemy.hp}/{enemy.maxHp} ·{' '}
                        {t(lang, `Speed ${enemy.moveInterval}b`, `每${enemy.moveInterval}拍移动`)} ·{' '}
                        {t(lang, `Core -${enemy.coreDmg}`, `核心-${enemy.coreDmg}`)} ·{' '}
                        {t(lang, `Shield -${enemy.shieldDmg}`, `破盾-${enemy.shieldDmg}`)}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {run.wave.phase === 'BATTLE' && (
                      <button
                        type="button"
                        onClick={() =>
                          setRun((prev) => setWaveFocusTarget(prev, isFocused ? null : enemy.id))
                        }
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold border cursor-pointer whitespace-nowrap ${
                          isFocused
                            ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                            : 'bg-slate-800 border-slate-600 text-slate-200 hover:border-amber-400'
                        }`}
                      >
                        <Crosshair className="w-3 h-3" />
                        <span>
                          {isFocused
                            ? t(lang, 'Unfocus', '取消集火')
                            : t(lang, 'Focus', '集火')}
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setInspectedCoord(null)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0"
                      aria-label={t(lang, 'Close inspector', '关闭')}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            }

            if (cell?.faction === 'unit' && cell.unit) {
              const u = cell.unit;
              const uCopy = UNIT_COPY[u.unitType];
              const synergies = getUnitActiveSynergies(run.board, r, c).map((syn) =>
                t(lang, SYNERGY_COPY[syn].nameEn, SYNERGY_COPY[syn].nameZh)
              );
              return (
                <div className="w-[min(95vw,560px)] lg:w-[560px] bg-[#151E2E] border border-sky-500/70 rounded-xl px-3 py-2 flex items-center justify-between gap-2 shadow-lg">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <UnitSilhouetteSvg
                      unitType={u.unitType}
                      direction={u.direction}
                      star={u.star}
                      className="w-9 h-9 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">
                        {t(lang, uCopy.nameEn, uCopy.nameZh)}{' '}
                        <span className="text-amber-300 font-mono-num">
                          {'★'.repeat(u.star)}
                        </span>
                        {u.offline && (
                          <span className="ml-1.5 text-rose-300">
                            [{t(lang, 'Offline', '离线重启中')}]
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-mono-num text-slate-300 truncate">
                        {t(lang, 'Shield', '护盾')} {u.shieldHp}/{u.maxShield}
                        {(u.damageDealt || 0) > 0 ? ` · ${u.damageDealt} DMG` : ''}
                        {synergies.length > 0 ? ` · ${synergies.join(' · ')}` : ''}
                        {terrainHere ? ` · ${terrainLabel(terrainHere).name}` : ''}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setInspectedCoord(null)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0"
                    aria-label={t(lang, 'Close inspector', '关闭')}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            }

            if (cell?.faction === 'rock') {
              return (
                <div className="w-[min(95vw,560px)] lg:w-[560px] bg-[#151E2E] border border-slate-500/80 rounded-xl px-3 py-2 flex items-center justify-between gap-2 shadow-lg">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-slate-800 border border-slate-600 flex items-center justify-center shrink-0">
                      <Mountain className="w-4 h-4 text-slate-300" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-200">
                        {t(lang, 'Obsidian Rock', '黑曜石壁')}
                      </div>
                      <div className="text-[11px] text-slate-300 truncate">
                        {t(
                          lang,
                          'Blocks movement and triggers Ram Wall Crush (+2 DMG).',
                          '阻挡双方通行，推土机撞击此处可触发 +2 碾压伤害。'
                        )}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setInspectedCoord(null)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0"
                    aria-label={t(lang, 'Close inspector', '关闭')}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            }

            if (terrainHere) {
              const info = terrainLabel(terrainHere);
              return (
                <div className="w-[min(95vw,560px)] lg:w-[560px] bg-[#151E2E] border border-slate-600 rounded-xl px-3 py-2 flex items-center justify-between gap-2 shadow-lg">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-slate-900 border border-slate-700 flex items-center justify-center shrink-0">
                      {terrainHere === 'power_pad' ? (
                        <Zap className="w-4 h-4 text-sky-300" />
                      ) : terrainHere === 'gold_vein' ? (
                        <Coins className="w-4 h-4 text-yellow-300" />
                      ) : terrainHere === 'repair' ? (
                        <Shield className="w-4 h-4 text-emerald-300" />
                      ) : terrainHere === 'volatile_barrel' ? (
                        <Flame className="w-4 h-4 text-orange-400" />
                      ) : terrainHere === 'overclock_rune' ? (
                        <Sparkles className="w-4 h-4 text-purple-300" />
                      ) : (
                        <Snowflake className="w-4 h-4 text-indigo-300" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className={`text-xs font-bold ${info.cls}`}>{info.name}</div>
                      <div className="text-[11px] text-slate-300 truncate">{info.desc}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setInspectedCoord(null)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0"
                    aria-label={t(lang, 'Close inspector', '关闭')}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            }

            return null;
          })()}

          {/* Command Deck & Draft Shop */}
          <HandTray
            run={run}
            selectedDraftUid={selectedDraftUid}
            draggingDraftUid={
              dragSession?.moved && dragSession.source.kind === 'draft'
                ? dragSession.source.card.uid
                : null
            }
            activeDragDraftCard={
              dragSession?.moved && dragSession.source.kind === 'draft'
                ? dragSession.source.card
                : null
            }
            selectedBoardUnit={selectedBoardUnit}
            quickMergeAction={quickMergeAction}
            bombTargeting={bombTargeting}
            battleSpeed={battleSpeed}
            remainingEnemies={remainingEnemies}
            language={lang}
            onDraftPointerDown={handleDraftPointerDown}
            onRotateDraft={handleRotateDraft}
            onRerollDraft={handleRerollDraft}
            onQuickMerge={handleQuickMerge}
            onStartWave={handleStartWave}
            onToggleSpeed={() => setBattleSpeed((s) => (s === 1 ? 2 : 1))}
            onRotateBoardUnit={handleRotateBoardUnit}
            onSellBoardUnit={handleSellBoardUnit}
            onClearBoardSelection={() => setSelectedBoardCoord(null)}
            onCoreShockwave={handleCoreShockwave}
            onToggleBombTargeting={handleToggleBombTargeting}
            onOverclockUnit={handleOverclockBattleUnit}
            onRebootUnit={handleRebootBattleUnit}
            onRotateBattleRam={handleRotateBattleRam}
            onDismissTutorial={handleDismissTutorial}
          />
        </section>

        {/* Right Tactical Loadout Sidebar */}
        <aside className="w-[min(95vw,560px)] lg:w-64 flex flex-col gap-2.5">
          {/* Tactical Consumables */}
          <div className="bg-[#121824]/95 border border-slate-700/90 rounded-xl p-2.5 shadow-lg">
            <div className="flex items-center justify-between text-xs font-bold text-slate-300 mb-2">
              <span>{t(lang, 'Tactical Items', '战地支援道具')}</span>
              <span className="font-mono-num text-slate-400">
                {run.consumables.length}/{MAX_CONSUMABLES}
              </span>
            </div>

            {run.consumables.length === 0 ? (
              <p className="text-xs text-slate-500">
                {t(
                  lang,
                  'No items held — acquire tactical tools between stages.',
                  '暂无可用道具，通关后可在补给商店选取。'
                )}
              </p>
            ) : (
              <div className="flex flex-col gap-1.5">
                {run.consumables.map((cid, idx) => {
                  const copy = CONSUMABLE_COPY[cid];
                  const isBombActive = cid === 'single_bomb' && bombTargeting;
                  return (
                    <button
                      key={`${cid}_${idx}`}
                      type="button"
                      onClick={() => handleUseConsumable(cid)}
                      className={`w-full text-left px-2.5 py-2 rounded-lg border flex items-center gap-2.5 transition-colors cursor-pointer ${
                        isBombActive
                          ? 'bg-rose-950/80 border-rose-400 text-rose-100'
                          : 'bg-[#182132] border-slate-700 hover:border-slate-500 text-slate-100'
                      }`}
                    >
                      <div className="w-8 h-8 rounded-md bg-slate-900 border border-slate-700 flex items-center justify-center shrink-0">
                        <ItemIcon id={cid} className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold truncate">
                          {t(lang, copy.nameEn, copy.nameZh)}
                        </div>
                        <div className="text-[11px] text-slate-400 leading-snug line-clamp-2">
                          {t(lang, copy.descEn, copy.descZh)}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Relics Rack */}
          <div className="bg-[#121824]/95 border border-slate-700/90 rounded-xl p-2.5 shadow-lg">
            <div className="flex items-center justify-between text-xs font-bold text-slate-300 mb-2">
              <span>{t(lang, 'Passive Relics', '被动遗物')}</span>
              <span className="font-mono-num text-slate-400">
                {run.relics.length}/{MAX_RELICS}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {Array.from({ length: MAX_RELICS }).map((_, idx) => {
                const relicId = run.relics[idx];
                if (!relicId) {
                  return (
                    <div
                      key={`empty_${idx}`}
                      className="w-10 h-10 rounded-lg border border-dashed border-slate-700/90 bg-slate-900/50 flex items-center justify-center"
                    >
                      <span aria-hidden="true" className="w-1.5 h-1.5 rotate-45 rounded-[1px] bg-slate-700" />
                    </div>
                  );
                }
                const isSelected = inspectedRelic === relicId;
                return (
                  <button
                    key={relicId}
                    type="button"
                    onClick={() => setInspectedRelic((prev) => (prev === relicId ? null : relicId))}
                    aria-label={t(lang, RELIC_COPY[relicId].nameEn, RELIC_COPY[relicId].nameZh)}
                    className={`w-10 h-10 rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-amber-950/70 border-amber-400'
                        : 'bg-[#182132] border-slate-600 hover:border-slate-400'
                    }`}
                  >
                    <ItemIcon id={relicId} className="w-5 h-5" />
                  </button>
                );
              })}
            </div>

            {inspectedRelic && (
              <div className="mt-2.5 p-2.5 rounded-lg bg-[#182132] border border-slate-700 text-xs">
                <div className="font-bold text-amber-300">
                  {t(lang, RELIC_COPY[inspectedRelic].nameEn, RELIC_COPY[inspectedRelic].nameZh)}
                </div>
                <p className="text-slate-300 mt-0.5 leading-snug">
                  {t(lang, RELIC_COPY[inspectedRelic].descEn, RELIC_COPY[inspectedRelic].descZh)}
                </p>
              </div>
            )}
          </div>

          {/* Collapsible Upgrades & Stage Brief */}
          <div className="bg-[#121824]/95 border border-slate-700/90 rounded-xl p-2.5 shadow-lg text-xs">
            <button
              type="button"
              onClick={() => setShowSectorBrief((prev) => !prev)}
              className="w-full flex items-center justify-between gap-2 font-bold text-slate-200 cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5 truncate">
                <Flame className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>{t(lang, 'Sector Brief', '战场情报')}</span>
              </span>
              {showSectorBrief ? (
                <ChevronUp className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              )}
            </button>

            {showSectorBrief && (
              <div className="mt-2">
                <p className="text-slate-400 leading-relaxed">
                  {t(lang, stageTheme.descEn, stageTheme.descZh)}
                </p>
                {bossCopy && (
                  <p className="text-rose-300 mt-1.5 leading-snug font-medium">
                    {t(lang, bossCopy.descEn, bossCopy.descZh)}
                  </p>
                )}
                {!bossCopy && stageAffix && (
                  <p className="text-amber-300 mt-1.5 leading-snug font-medium">
                    {t(lang, stageAffix.descEn, stageAffix.descZh)}
                  </p>
                )}
                {run.endlessMode && (
                  <p className="text-fuchsia-300 mt-1.5 leading-snug font-medium">
                    {t(
                      lang,
                      `Endless Abyss S${run.stage}: enemy HP & wave density escalate each sector.`,
                      `无尽深渊第 ${run.stage} 关：敌军生命与波次密度持续攀升，突破极限！`
                    )}
                  </p>
                )}
              </div>
            )}

            {(leveledUnits.length > 0 || activeMods.length > 0 || run.bonusMaxEnergy > 0) && (
              <div className="mt-2 pt-2 border-t border-slate-800 flex flex-wrap gap-x-3 gap-y-1 font-mono-num text-[11px] text-emerald-300">
                {run.bonusMaxEnergy > 0 && (
                  <span>+{run.bonusMaxEnergy}⚡ {t(lang, 'Base', '初始能量')}</span>
                )}
                {leveledUnits.map(([uid, lv]) => (
                  <span key={uid}>
                    {t(lang, UNIT_COPY[uid].shortEn, UNIT_COPY[uid].shortZh)} Lv.{lv}
                  </span>
                ))}
                {activeMods.map(([modId, stacks]) => (
                  <span key={modId} className="text-sky-300">
                    {t(lang, BLOCK_MOD_COPY[modId].nameEn, BLOCK_MOD_COPY[modId].nameZh)} ×{stacks}
                  </span>
                ))}
              </div>
            )}
          </div>
        </aside>
      </main>

      {/* Floating Drag Ghost */}
      {dragSession && dragSession.moved && (
        <div
          aria-hidden="true"
          className="fixed z-50 pointer-events-none -translate-x-1/2 -translate-y-1/2 drop-shadow-[0_12px_24px_rgba(0,0,0,0.7)]"
          style={{
            left: dragSession.x,
            top: dragSession.y + (dragSession.isTouch ? -28 : 0),
          }}
        >
          <div className="w-14 h-14 rounded-xl bg-slate-900/90 border-2 border-sky-400 flex items-center justify-center">
            <UnitSilhouetteSvg
              unitType={
                dragSession.source.kind === 'draft'
                  ? dragSession.source.card.unitType
                  : dragSession.source.unit.unitType
              }
              direction={
                dragSession.source.kind === 'draft'
                  ? dragSession.source.card.direction
                  : dragSession.source.unit.direction
              }
              star={
                dragSession.source.kind === 'draft'
                  ? dragSession.source.card.star
                  : dragSession.source.unit.star
              }
              className="w-11 h-11"
            />
          </div>
        </div>
      )}

      {/* Rules Modal */}
      {showRulesModal && (
        <div className="fixed inset-0 z-40 bg-slate-950/75 backdrop-blur-sm overflow-y-auto">
          <div className="min-h-full flex items-center justify-center p-3 sm:p-4">
            <div className="w-full max-w-md bg-[#121824] border border-slate-700 rounded-2xl p-5 shadow-2xl text-slate-100">
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-display text-lg font-extrabold text-white">
                  {t(lang, 'How to Play Block Rogue', 'Block Rogue 玩法指南')}
                </h2>
                <button
                  type="button"
                  onClick={() => setShowRulesModal(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="space-y-2.5 text-xs sm:text-sm text-slate-300 list-decimal list-inside leading-relaxed">
                <li>
                  <span className="font-bold text-white">
                    {t(lang, 'Prep Phase (Free Reposition):', '布防期（自由调整）：')}
                  </span>{' '}
                  {t(
                    lang,
                    'Spend ⚡ Energy to draft towers onto the 9×9 grid. Drag any placed tower for 0⚡ to rearrange or swap!',
                    '消耗 ⚡ 能量从招募栏放置炮塔，场上炮塔可免费拖拽换位以迎击红色预演路线！'
                  )}
                </li>
                <li>
                  <span className="font-bold text-amber-300">
                    {t(lang, 'Merge to Star Up (★1 → ★2 → ★3):', '同星合成升星：')}
                  </span>{' '}
                  {t(
                    lang,
                    'Drop identical units of the same ★ tier together to merge into stronger ★2 and ★3 evolutions!',
                    '将同兵种同星级的单位拖到一起即可合成升星，伤害、射程、攻速全面跃升！'
                  )}
                </li>
                <li>
                  <span className="font-bold text-emerald-300">
                    {t(lang, 'Auto-Battle Phase:', '全自动交火波次：')}
                  </span>{' '}
                  {t(
                    lang,
                    'Click Start Wave! Enemies march along dashed routes while every tower fires automatically each beat.',
                    '点击「开始交战」后，敌军从裂隙涌出，我方炮塔按节拍全自动激光、电网、重锤、轰炸齐射！'
                  )}
                </li>
                <li>
                  <span className="font-bold text-sky-300">
                    {t(lang, 'Special Tiles & Synergies:', '地形与连携：')}
                  </span>{' '}
                  {t(
                    lang,
                    '+1⚔ pads boost unit DMG; +2g veins pay Gold when occupied at wave clear; Pulse Towers boost adjacent Mortars by +1 DMG!',
                    '+1⚔ 增幅台加伤，+2g 金矿波次结算给金币；脉冲塔相邻炼金迫击炮时触发 +1 超载伤害！'
                  )}
                </li>
              </ol>
              <div className="mt-4 flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowRulesModal(false)}
                  className="px-4 py-2 rounded-lg text-xs font-bold bg-sky-500 text-slate-950 hover:bg-sky-400 cursor-pointer"
                >
                  {t(lang, 'Got It', '明白')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showUnitGuide && (
        <UnitGuideModal
          unitLevels={run.unitLevels}
          language={lang}
          onClose={() => setShowUnitGuide(false)}
        />
      )}

      {run.phase === 'PLAYING' && run.victoryPromptPending && (
        <VictoryChoiceModal
          run={run}
          language={lang}
          onEnterEndless={handleEnterEndless}
          onClaimVictory={handleClaimCampaignVictory}
        />
      )}

      {run.phase === 'SHOP' && (
        <ShopModal
          run={run}
          stageGoldBonus={stageGoldBonus}
          language={lang}
          onBuyCard={handleShopBuyCard}
          onBuyEnergyBoost={handleShopBuyEnergyBoost}
          onTakeAllAd={handleShopTakeAllAd}
          onPaidReroll={handleShopPaidReroll}
          onAdReroll={handleShopAdReroll}
          onProceedNext={() => void handleProceedNextStage(run)}
        />
      )}

      {run.phase === 'GAME_OVER' && (
        <GameOverModal
          run={run}
          bestScore={stats.bestScore}
          earnedTechCores={earnedTechCores}
          language={lang}
          onReviveAd={handleReviveAd}
          onBackToUseConsumable={handleSurviveWithRepairKit}
          onRestart={() => startFreshRun(false)}
        />
      )}

      {adOverlay && <AdSimulationModal overlay={adOverlay} language={lang} />}
    </div>
  );
}
