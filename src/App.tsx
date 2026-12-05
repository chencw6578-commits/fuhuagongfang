import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  Biohazard,
  BookOpen,
  CheckCircle2,
  CircleDashed,
  Coins,
  Crown,
  Flame,
  Gem,
  HelpCircle,
  Home,
  MapPin,
  RotateCw,
  Shield,
  ShieldAlert,
  Star,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  BattlefieldCanvas,
  BattlefieldCanvasHandle,
  computeFlankBeams,
  computeRamStep,
} from './components/BattlefieldCanvas';
import { HandTray } from './components/HandTray';
import { ItemIcon } from './components/ItemIcon';
import {
  AdSimulationModal,
  GameOverModal,
  TitleScreen,
  UnitGuideModal,
} from './components/Modals';
import { ShopModal } from './components/ShopModal';
import { UnitSilhouetteSvg } from './components/UnitGlyph';
import { ALL_UNIT_TYPES } from './game/catalog';
import {
  advanceToNextStage,
  advanceWave,
  applyMergeUnits,
  applyReviveBlast,
  applySingleBomb,
  applySwapCells,
  BLIGHT_OVERLOAD_LIMIT,
  canAffordUnit,
  canDeployOn,
  canPlaceTileAt,
  canStrikeAt,
  canSwapCells,
  claimShopCard,
  cloneBoard,
  computeEnemyIntents,
  countBlightCells,
  createNewRun,
  deployAndTick,
  evaluatePlacePreview,
  generateShopOfferings,
  getRiftInfo,
  getUnitEnergyCost,
  getUnitStats,
  MAX_CONSUMABLES,
  MAX_RELICS,
  nextUid,
  rateStage,
  rotateDirection,
  strikeAndTick,
  transitionToShop,
} from './game/engine';
import { getStageAffix, getStageTheme } from './game/stageThemes';
import { getTotalWaves, getWavePlan } from './game/wavePlan';
import {
  BLOCK_MOD_COPY,
  BOSS_COPY,
  CONSUMABLE_COPY,
  RELIC_COPY,
  t,
  UNIT_COPY,
} from './game/i18n';
import {
  BlockColor,
  BlockModId,
  BossState,
  ClearFeedback,
  ConsumableId,
  Coord,
  Direction,
  HandTile,
  Language,
  PersistentStats,
  RelicId,
  RunState,
  ScoreStep,
  ShopCard,
  TurnEndSummary,
  UnitType,
} from './game/types';
import { ActiveAdOverlay, AdManager } from './services/adManager';
import { AudioManager } from './services/audioManager';
import {
  clearRunState,
  loadRunState,
  loadStats,
  saveRunState,
  saveStats,
} from './services/storage';

interface DragSession {
  tile: HandTile;
  isFromHold: boolean;
  startX: number;
  startY: number;
  x: number;
  y: number;
  isTouch: boolean;
  moved: boolean;
}

function useAnimatedNumber(target: number, durationMs = 340): number {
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

  const [savedRunExists, setSavedRunExists] = useState<boolean>(() => loadRunState() !== null);
  const [run, setRun] = useState<RunState>(() => {
    const existing = loadRunState();
    if (existing) return existing;
    return { ...createNewRun(false), phase: 'TITLE' };
  });

  const [stageGoldBonus, setStageGoldBonus] = useState<number>(4);
  const [selectedTileUid, setSelectedTileUid] = useState<string | null>(null);
  const [dragSession, setDragSession] = useState<DragSession | null>(null);
  const [hoverCoord, setHoverCoord] = useState<Coord | null>(null);
  const [holdHovered, setHoldHovered] = useState<boolean>(false);
  const [bombTargeting, setBombTargeting] = useState<boolean>(false);
  const [bombHover, setBombHover] = useState<Coord | null>(null);
  const [swapMode, setSwapMode] = useState<boolean>(false);
  const [swapSource, setSwapSource] = useState<Coord | null>(null);
  const [shakeMode, setShakeMode] = useState<'none' | 'normal' | 'hard'>('none');
  const [pulsedRelics, setPulsedRelics] = useState<Set<RelicId>>(() => new Set());
  const [activeTally, setActiveTally] = useState<{ steps: ScoreStep[]; index: number } | null>(null);
  const [turnBanner, setTurnBanner] = useState<{ text: string; danger: boolean } | null>(null);
  const [inspectedRelic, setInspectedRelic] = useState<RelicId | null>(null);
  const [showUnitGuide, setShowUnitGuide] = useState<boolean>(false);
  const [showRulesModal, setShowRulesModal] = useState<boolean>(false);
  const [adOverlay, setAdOverlay] = useState<ActiveAdOverlay | null>(null);

  const canvasRef = useRef<BattlefieldCanvasHandle | null>(null);
  const holdSlotRef = useRef<HTMLButtonElement | null>(null);
  const stageTransitionTimerRef = useRef<number | null>(null);
  const turnBannerTimerRef = useRef<number | null>(null);
  const tallyTimersRef = useRef<number[]>([]);
  const dragRef = useRef<DragSession | null>(null);
  const runStateRef = useRef(run);
  runStateRef.current = run;

  const lang = stats.language;

  useEffect(() => {
    AdManager.setOverlayListener(setAdOverlay);
    return () => {
      AdManager.setOverlayListener(null);
    };
  }, []);

  useEffect(() => {
    saveRunState(run);
    if (run.phase === 'PLAYING') {
      AdManager.gameplayStart();
    } else {
      AdManager.gameplayStop();
    }
    setSavedRunExists(loadRunState() !== null);

    setStats((prev) => {
      if (run.totalScore > prev.bestScore || run.stage > prev.bestStage) {
        const updated: PersistentStats = {
          ...prev,
          bestScore: Math.max(prev.bestScore, run.totalScore),
          bestStage: Math.max(prev.bestStage, run.stage),
        };
        saveStats(updated);
        return updated;
      }
      return prev;
    });
  }, [run]);

  const clearTallyTimers = useCallback(() => {
    for (const id of tallyTimersRef.current) {
      window.clearTimeout(id);
    }
    tallyTimersRef.current = [];
  }, []);

  useEffect(() => {
    return () => {
      if (stageTransitionTimerRef.current !== null) {
        window.clearTimeout(stageTransitionTimerRef.current);
      }
      if (turnBannerTimerRef.current !== null) {
        window.clearTimeout(turnBannerTimerRef.current);
      }
      clearTallyTimers();
    };
  }, [clearTallyTimers]);

  const triggerShake = useCallback((mode: 'normal' | 'hard') => {
    setShakeMode('none');
    requestAnimationFrame(() => {
      setShakeMode(mode);
      window.setTimeout(() => setShakeMode('none'), mode === 'hard' ? 340 : 240);
    });
  }, []);

  const showTurnCueBanner = useCallback((text: string, danger: boolean) => {
    if (turnBannerTimerRef.current !== null) {
      window.clearTimeout(turnBannerTimerRef.current);
    }
    setTurnBanner({ text, danger });
    turnBannerTimerRef.current = window.setTimeout(() => {
      setTurnBanner(null);
    }, 1450);
  }, []);

  // Once the Rift is broken, every path (deployment, bomb, revive) funnels
  // through this single transition so the next wave starts automatically.
  useEffect(() => {
    if (run.phase !== 'PLAYING') return;
    if (run.wave.phase !== 'WAVE_CLEAR' && run.wave.phase !== 'STAGE_CLEAR') return;
    if (stageTransitionTimerRef.current !== null) {
      window.clearTimeout(stageTransitionTimerRef.current);
    }
    const wasStageClear = run.wave.phase === 'STAGE_CLEAR';
    stageTransitionTimerRef.current = window.setTimeout(() => {
      if (wasStageClear) {
        setRun((latest) => {
          if (latest.phase !== 'PLAYING') return latest;
          const { nextState: shopState, stageGoldBonus: bonus } = transitionToShop(latest, false);
          setStageGoldBonus(bonus);
          AudioManager.playStageClear();
          return shopState;
        });
      } else {
        setRun((latest) => (latest.phase === 'PLAYING' ? advanceWave(latest) : latest));
      }
    }, 900);
    return () => {
      if (stageTransitionTimerRef.current !== null) {
        window.clearTimeout(stageTransitionTimerRef.current);
        stageTransitionTimerRef.current = null;
      }
    };
  }, [run.phase, run.wave.phase, run.wave.index]);

  const playSteppedTally = useCallback(
    (steps: ScoreStep[]) => {
      clearTallyTimers();
      if (steps.length === 0) return;

      const stepGapMs = 165;
      steps.forEach((step, idx) => {
        const timerId = window.setTimeout(() => {
          setActiveTally({ steps, index: idx });
          AudioManager.playRelicStep(idx, Boolean(step.isFinal));
          if (step.relicId) {
            setPulsedRelics(new Set([step.relicId]));
          } else {
            setPulsedRelics(new Set());
          }
          if (step.isFinal) {
            triggerShake('normal');
          }
        }, idx * stepGapMs);
        tallyTimersRef.current.push(timerId);
      });

      const endTimer = window.setTimeout(() => {
        setActiveTally(null);
        setPulsedRelics(new Set());
      }, steps.length * stepGapMs + 640);
      tallyTimersRef.current.push(endTimer);
    },
    [clearTallyTimers, triggerShake]
  );

  const toggleLanguage = () => {
    const nextLang: Language = lang === 'en' ? 'zh' : 'en';
    const nextStats: PersistentStats = { ...stats, language: nextLang };
    setStats(nextStats);
    saveStats(nextStats);
  };

  const toggleMute = () => {
    const nextMuted = !stats.muted;
    AudioManager.setUserMuted(nextMuted);
    const nextStats = { ...stats, muted: nextMuted };
    setStats(nextStats);
    saveStats(nextStats);
  };

  const startFreshRun = useCallback(
    (luckyStart: boolean) => {
      if (stageTransitionTimerRef.current !== null) {
        window.clearTimeout(stageTransitionTimerRef.current);
      }
      clearTallyTimers();
      setActiveTally(null);
      setPulsedRelics(new Set());
      setTurnBanner(null);
      const fresh = createNewRun(luckyStart);
      setRun(fresh);
      setSelectedTileUid(null);
      setDragSession(null);
      setHoverCoord(null);
      setHoldHovered(false);
      setBombTargeting(false);
      setBombHover(null);
      setSwapMode(false);
      setSwapSource(null);
      setInspectedRelic(null);
      // URL cheat (undocumented): jump straight to a stage via ?stage=N
      const stageParam = Number(new URLSearchParams(window.location.search).get('stage'));
      if (Number.isFinite(stageParam) && stageParam >= 1 && stageParam <= 99) {
        for (let s = 1; s < stageParam; s += 1) {
          fresh.stage = s;
          fresh.boss = null;
          Object.assign(fresh, advanceToNextStage(fresh));
        }
      }

      setStats((prev) => {
        const updated = { ...prev, runsPlayed: prev.runsPlayed + 1 };
        saveStats(updated);
        return updated;
      });

      if (luckyStart) {
        AudioManager.playStageClear();
      } else {
        AudioManager.playPickup();
      }
    },
    [clearTallyTimers]
  );

  const handleLuckyStart = () => {
    AdManager.showRewarded('lucky_start', () => {
      startFreshRun(true);
    });
  };

  const handleResumeRun = () => {
    const loaded = loadRunState();
    if (loaded) {
      setRun(loaded);
      AudioManager.playPickup();
    }
  };

  const handleReturnTitle = () => {
    clearTallyTimers();
    setActiveTally(null);
    setTurnBanner(null);
    setBombTargeting(false);
    setSwapMode(false);
    setSwapSource(null);
    setSelectedTileUid(null);
    setDragSession(null);
    setRun((prev) => ({ ...prev, phase: 'TITLE' }));
  };

  const enterShopFromPlay = useCallback(
    (currentState: RunState, earlyCashOut: boolean) => {
      clearTallyTimers();
      setActiveTally(null);
      const { nextState, stageGoldBonus: bonus } = transitionToShop(currentState, earlyCashOut);
      setStageGoldBonus(bonus);
      setSelectedTileUid(null);
      setBombTargeting(false);
      setSwapMode(false);
      setSwapSource(null);
      AudioManager.playStageClear();
      setRun(nextState);
    },
    [clearTallyTimers]
  );

  const triggerTurnEndCue = useCallback(
    (summary: TurnEndSummary | null) => {
      if (!summary) return;
      const garrisonActed = (summary.garrisonKills ?? 0) + (summary.garrisonHits ?? 0) > 0;
      if (
        summary.infectedCoords.length === 0 &&
        summary.blockedCoords.length === 0 &&
        !summary.gravityShifted &&
        !garrisonActed
      ) {
        return;
      }
      window.setTimeout(() => {
        AudioManager.playBossEffect();
        let label: string;
        if ((summary.garrisonKills ?? 0) > 0) {
          label = t(
            lang,
            `Garrison Volley · ${summary.garrisonKills} kill(s) +${summary.garrisonScore} pts`,
            `驻防齐射 · 击杀×${summary.garrisonKills} +${summary.garrisonScore}分`
          );
        } else if (summary.gravityShifted) {
          label = t(
            lang,
            `Gale Shift ↓ · Blight +${summary.infectedCoords.length}`,
            `狂风吹移 ↓ · 腐化蔓延 +${summary.infectedCoords.length}`
          );
        } else if (summary.infectedCoords.length > 0) {
          label = t(
            lang,
            `Blight Spread +${summary.infectedCoords.length}`,
            `腐化蔓延 +${summary.infectedCoords.length}`
          );
        } else if ((summary.garrisonHits ?? 0) > 0) {
          label = t(
            lang,
            `Garrison Volley · ${summary.garrisonHits} hit(s)`,
            `驻防齐射 · 压制×${summary.garrisonHits}`
          );
        } else {
          label = t(lang, 'Shields Held!', '护盾成功阻挡蔓延!');
        }
        showTurnCueBanner(label, summary.infectedCoords.length > 0);
      }, 320);
    },
    [lang, showTurnCueBanner]
  );

  const emitClearFeedbackEffects = useCallback(
    (feedback: ClearFeedback, comboAfter: number) => {
      const hasBlast =
        feedback.unitType === 'blast' ||
        feedback.crossBombCoords.length > 0 ||
        feedback.enchantBombCoords.length > 0 ||
        feedback.fullPurgeTriggered;

      if (feedback.purgedCount > 0) {
        AudioManager.playClear(comboAfter, Math.min(4, feedback.purgedCount));
      } else {
        AudioManager.playHold();
      }
      if (feedback.goldEarned > 0) {
        window.setTimeout(() => AudioManager.playCoin(), 140);
      }
      if (hasBlast) {
        AudioManager.playExplosion();
        triggerShake('hard');
      } else {
        triggerShake('normal');
      }

      playSteppedTally(feedback.scoreSteps);
    },
    [playSteppedTally, triggerShake]
  );

  const handleRotateTile = useCallback((tileUid: string) => {
    setRun((prev) => {
      if (prev.phase !== 'PLAYING') return prev;
      let rotated = false;
      const loadout = prev.loadout.map((item) => {
        if (item.uid === tileUid && item.unitType === 'ram') {
          rotated = true;
          return { ...item, direction: rotateDirection(item.direction) };
        }
        return item;
      });
      if (!rotated) return prev;
      AudioManager.playPickup();
      return { ...prev, loadout };
    });
  }, []);

  const handleRotateTileTo = useCallback((tileUid: string, dir: Direction) => {
    setRun((prev) => {
      if (prev.phase !== 'PLAYING') return prev;
      let changed = false;
      const loadout = prev.loadout.map((item) => {
        if (item.uid === tileUid && item.unitType === 'ram' && item.direction !== dir) {
          changed = true;
          return { ...item, direction: dir };
        }
        return item;
      });
      if (!changed) return prev;
      AudioManager.playPickup();
      return { ...prev, loadout };
    });
  }, []);

  const executePlacement = useCallback(
    (unitType: UnitType, r: number, c: number, dirOverride?: Direction) => {
      const prev = runStateRef.current;
      if (prev.phase !== 'PLAYING' || prev.wave.phase !== 'DEPLOY') return;
      if (!canAffordUnit(prev, unitType)) {
        AudioManager.playInvalid();
        return;
      }
      if (!canDeployOn(prev.board, r, c, prev.core)) {
        AudioManager.playInvalid();
        return;
      }

      const preBoard = cloneBoard(prev.board);
      const template = prev.loadout.find((t) => t.unitType === unitType);
      const direction = dirOverride ?? template?.direction ?? 'up';
      const enchant = template?.enchant;
      const hasWallAnchor = prev.relics.includes('wall_anchor');
      const hasSolarEcho = prev.relics.includes('solar_echo');
      const pulseRange = (prev.unitLevels.pulse || 1) >= 2 ? 2 : 1;

      const flankBeams =
        unitType === 'flank' ? computeFlankBeams(preBoard, r, c, hasWallAnchor) : [];
      const ramStep =
        unitType === 'ram'
          ? computeRamStep(preBoard, r, c, direction, hasSolarEcho)
          : undefined;
      const crushDamage =
        unitType === 'ram'
          ? getUnitStats('ram', prev.unitLevels.ram || 1).crushDmg +
            (enchant === 'prism' ? 1 : 0) +
            (hasSolarEcho ? 1 : 0)
          : undefined;

      const result = deployAndTick(prev, unitType, r, c, direction);
      if (!result) {
        AudioManager.playInvalid();
        return;
      }

      const { nextState, feedback, tick } = result;
      AudioManager.playPlace();
      setRun(nextState);

      const blastCenters: Coord[] = [];
      if (unitType === 'blast') {
        blastCenters.push({ r, c });
      } else if (feedback && feedback.enchantBombCoords.length > 0) {
        blastCenters.push({ r, c });
      }
      if (feedback && feedback.crossBombCoords.length > 0) {
        blastCenters.push({ r: 3, c: 3 });
      }

      const enemyMoves = tick.events
        .filter((e) => e.kind === 'advance' || e.kind === 'spawn')
        .map((e) => e.to);
      const turnEndSummary: TurnEndSummary = {
        infectedCoords: enemyMoves,
        blockedCoords: [],
        gravityShifted: false,
        overloadTriggered: nextState.gameOverReason === 'blight_overload',
        blightCountAfter: countBlightCells(nextState.board),
        coreDamage: tick.coreDamage,
        movedCoords: enemyMoves,
        convertedCoords: tick.events.filter((e) => e.killedUnit).map((e) => e.to),
      };

      canvasRef.current?.playCombatSequence({
        id: nextUid('anim'),
        unitType,
        origin: { r, c },
        direction,
        enchant,
        pulseRange,
        preBoard,
        postBoard: nextState.board,
        flankBeams,
        ramStep,
        crushDamage,
        killCoords: feedback?.purgedCoords ?? [],
        damageCoords: feedback?.damagedCoords ?? [],
        blastCenters,
        turnEndSummary,
        totalPoints: feedback?.totalPoints ?? 10,
        wallCrushCount: feedback?.wallCrushCount ?? 0,
        fullPurgeTriggered: feedback?.fullPurgeTriggered ?? false,
      });

      if (feedback) {
        emitClearFeedbackEffects(feedback, nextState.combo);
      }
      triggerShake(tick.coreDamage > 0 ? 'hard' : 'normal');
      if (tick.surged) {
        showTurnCueBanner(t(lang, 'SURGE! +2 Energy', '涌潮！+2 能量'), true);
      }

      setSelectedTileUid(null);
      setHoverCoord(null);

      if (nextState.phase === 'GAME_OVER') {
        window.setTimeout(() => AudioManager.playGameOver(), 460);
        return;
      }
    },
    [emitClearFeedbackEffects, lang, showTurnCueBanner, triggerShake]
  );

  const isDragActive = dragSession !== null;

  const isPointOverHoldSlot = useCallback((clientX: number, clientY: number) => {
    const el = holdSlotRef.current;
    if (!el) return false;
    const rect = el.getBoundingClientRect();
    return (
      clientX >= rect.left &&
      clientX <= rect.right &&
      clientY >= rect.top &&
      clientY <= rect.bottom
    );
  }, []);

  useEffect(() => {
    if (!isDragActive) return;

    const handleMove = (e: PointerEvent) => {
      const current = dragRef.current;
      if (!current) return;
      const dist = Math.hypot(e.clientX - current.startX, e.clientY - current.startY);
      const moved = current.moved || dist > 6;
      const updated: DragSession = { ...current, x: e.clientX, y: e.clientY, moved };
      dragRef.current = updated;
      setDragSession(updated);
      if (moved) {
        const coord =
          canvasRef.current?.clientToGridCoord(e.clientX, e.clientY, current.isTouch) ?? null;
        setHoverCoord(coord);
      }
    };

    const handleUp = (e: PointerEvent) => {
      const current = dragRef.current;
      dragRef.current = null;
      setDragSession(null);
      setHoverCoord(null);
      if (!current) return;

      if (!current.moved) {
        setSwapMode(false);
        setSwapSource(null);
        if (selectedTileUid === current.tile.uid && current.tile.unitType === 'ram') {
          handleRotateTile(current.tile.uid);
          return;
        }
        setSelectedTileUid((prev) => (prev === current.tile.uid ? null : current.tile.uid));
        return;
      }

      const coord =
        canvasRef.current?.clientToGridCoord(e.clientX, e.clientY, current.isTouch) ?? null;
      if (coord && canDeployOn(runStateRef.current.board, coord.r, coord.c, runStateRef.current.core)) {
        executePlacement(current.tile.unitType, coord.r, coord.c);
      } else {
        AudioManager.playInvalid();
      }
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
    };
  }, [executePlacement, handleRotateTile, isDragActive, selectedTileUid]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (runStateRef.current.phase !== 'PLAYING') return;
      if ((e.key === 'r' || e.key === 'R') && selectedTileUid) {
        handleRotateTile(selectedTileUid);
      } else if (e.key === 's' || e.key === 'S') {
        if (runStateRef.current.swapsRemaining > 0) {
          setBombTargeting(false);
          setSelectedTileUid(null);
          setSwapSource(null);
          setSwapMode((prev) => !prev);
        }
      } else if (e.key === 'Escape') {
        setBombTargeting(false);
        setSwapMode(false);
        setSwapSource(null);
        setSelectedTileUid(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleRotateTile, selectedTileUid]);

  const handleTilePointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    tile: HandTile
  ) => {
    if (run.phase !== 'PLAYING' || run.wave.phase !== 'DEPLOY' || bombTargeting) return;
    if (!canAffordUnit(run, tile.unitType)) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    AudioManager.playPickup();
    const session: DragSession = {
      tile,
      isFromHold: false,
      startX: e.clientX,
      startY: e.clientY,
      x: e.clientX,
      y: e.clientY,
      isTouch: e.pointerType === 'touch',
      moved: false,
    };
    dragRef.current = session;
    setDragSession(session);
  };

  const getSelectedPlayableTile = (): HandTile | null => {
    if (!selectedTileUid) return null;
    return run.loadout.find((p) => p.uid === selectedTileUid) ?? null;
  };

  const handleBoardPointerMove = useCallback(
    (r: number, c: number) => {
      if (bombTargeting) {
        setBombHover({ r, c });
        return;
      }
      if (swapMode) {
        setHoverCoord({ r, c });
        return;
      }
      if (!dragSession && selectedTileUid) {
        setHoverCoord({ r, c });
      }
    },
    [bombTargeting, dragSession, selectedTileUid, swapMode]
  );

  const handleToggleSwapMode = () => {
    if (run.phase !== 'PLAYING' || bombTargeting || run.swapsRemaining <= 0) return;
    AudioManager.playPickup();
    setSelectedTileUid(null);
    setHoverCoord(null);
    setSwapSource(null);
    setSwapMode((prev) => !prev);
  };

  const handleNetworkStrike = (r: number, c: number) => {
    const prev = runStateRef.current;
    if (prev.phase !== 'PLAYING' || prev.wave.phase !== 'DEPLOY') return;
    if (prev.wave.budget.energy < 2) {
      AudioManager.playInvalid();
      return;
    }
    const result = strikeAndTick(prev, r, c);
    if (!result) {
      AudioManager.playInvalid();
      return;
    }

    const { nextState, destroyed, damaged, points, tick } = result;
    AudioManager.playExplosion();
    setRun(nextState);
    const preBoard = cloneBoard(prev.board);
    const enemyMoves = tick.events
      .filter((e) => e.kind === 'advance' || e.kind === 'spawn')
      .map((e) => e.to);
    canvasRef.current?.playCombatSequence({
      id: nextUid('strike'),
      unitType: 'orbital',
      origin: { r, c },
      preBoard,
      postBoard: nextState.board,
      flankBeams: [],
      killCoords: destroyed,
      damageCoords: damaged ? [{ r, c }] : [],
      blastCenters: [{ r, c }],
      turnEndSummary: {
        infectedCoords: enemyMoves,
        blockedCoords: [],
        gravityShifted: false,
        overloadTriggered: nextState.gameOverReason === 'blight_overload',
        blightCountAfter: countBlightCells(nextState.board),
        coreDamage: tick.coreDamage,
        movedCoords: enemyMoves,
        convertedCoords: tick.events.filter((e) => e.killedUnit).map((e) => e.to),
      },
      totalPoints: points,
      wallCrushCount: 0,
      fullPurgeTriggered: destroyed.length > 0,
    });
    triggerShake(tick.coreDamage > 0 ? 'hard' : 'normal');
    if (tick.surged) {
      showTurnCueBanner(t(lang, 'SURGE! +2 Energy', '涌潮！+2 能量'), true);
    }
    setHoverCoord(null);
    if (nextState.phase === 'GAME_OVER') {
      window.setTimeout(() => AudioManager.playGameOver(), 460);
    }
  };

  const handleBoardCellClick = (r: number, c: number) => {
    if (run.phase !== 'PLAYING') return;

    if (bombTargeting) {
      const preBoard = cloneBoard(run.board);
      const res = applySingleBomb(run, r, c);
      AudioManager.playExplosion();
      triggerShake('hard');

      const finalState: RunState = {
        ...res.nextState,
        wave: {
          ...res.nextState.wave,
          intents: computeEnemyIntents(res.nextState, res.nextState.board, res.nextState.core),
        },
      };

      setRun(finalState);
      canvasRef.current?.playCombatSequence({
        id: nextUid('bomb'),
        unitType: 'orbital',
        origin: { r, c },
        preBoard,
        postBoard: finalState.board,
        flankBeams: [],
        killCoords: res.clearedCoords.filter((pt) => preBoard[pt.r][pt.c]?.faction === 'blight'),
        damageCoords: [],
        blastCenters: [{ r, c }],
        turnEndSummary: null,
        totalPoints: res.points,
        wallCrushCount: 0,
        fullPurgeTriggered: false,
      });

      if (res.goldEarned > 0) {
        window.setTimeout(() => AudioManager.playCoin(), 120);
      }

      setBombTargeting(false);
      setBombHover(null);
      return;
    }

    if (swapMode) {
      if (!swapSource) {
        const cell = run.board[r][c];
        if (cell) {
          setSwapSource({ r, c });
          AudioManager.playPickup();
        } else {
          AudioManager.playInvalid();
        }
        return;
      }

      if (swapSource.r === r && swapSource.c === c) {
        setSwapSource(null);
        return;
      }

      // Same-type adjacent units merge into an elite (frees a cell, +1 rank)
      const srcCell = run.board[swapSource.r]?.[swapSource.c];
      const dstCell = run.board[r]?.[c];
      if (
        srcCell?.faction === 'unit' &&
        dstCell?.faction === 'unit' &&
        srcCell.unitType &&
        srcCell.unitType === dstCell.unitType
      ) {
        const mergeRes = applyMergeUnits(run, swapSource, { r, c });
        if (mergeRes) {
          setRun(mergeRes.nextState);
          AudioManager.playHold();
          if (mergeRes.nextState.phase === 'GAME_OVER') {
            window.setTimeout(() => AudioManager.playGameOver(), 260);
          }
        } else {
          AudioManager.playInvalid();
        }
        setSwapSource(null);
        setSwapMode(false);
        setHoverCoord(null);
        return;
      }

      if (canSwapCells(run.board, swapSource, { r, c }, run.core)) {
        const result = applySwapCells(run, swapSource, { r, c });
        if (result) {
          setRun(result.nextState);
          AudioManager.playHold();
          if (result.nextState.phase === 'GAME_OVER') {
            window.setTimeout(() => AudioManager.playGameOver(), 260);
          }
        }
        setSwapSource(null);
        setSwapMode(false);
        setHoverCoord(null);
        return;
      }

      const clicked = run.board[r][c];
      if (clicked) {
        setSwapSource({ r, c });
        AudioManager.playPickup();
      } else {
        AudioManager.playInvalid();
      }
      return;
    }

    // NETWORK STRIKE: clicking corruption fires at it from your grid —
    // a basic network action, no card selection required (2 energy, 2 dmg).
    if (
      run.wave.phase === 'DEPLOY' &&
      !swapMode &&
      !bombTargeting &&
      run.board[r]?.[c]?.faction === 'blight'
    ) {
      handleNetworkStrike(r, c);
      return;
    }

    if (selectedTileUid) {
      const tile = getSelectedPlayableTile();
      if (!tile) return;
      // Empty cells deploy; cells held by your own units are REPLACE deploys.
      if (canDeployOn(run.board, r, c, run.core) && canAffordUnit(run, tile.unitType)) {
        executePlacement(tile.unitType, r, c);
      } else {
        AudioManager.playInvalid();
      }
    }
  };

  const handleUseConsumable = (id: ConsumableId, index: number) => {
    if (run.phase !== 'PLAYING') return;

    if (id === 'single_bomb') {
      setSwapMode(false);
      setSwapSource(null);
      setBombTargeting((prev) => !prev);
      setSelectedTileUid(null);
      AudioManager.playPickup();
      return;
    }

    if (id === 'extra_swap') {
      AudioManager.playPickup();
      setRun((prev) => {
        const nextConsumables = [...prev.consumables];
        nextConsumables.splice(index, 1);
        return {
          ...prev,
          swapsRemaining: prev.swapsRemaining + 2,
          consumables: nextConsumables,
          gameOverReason: null,
        };
      });
      setSelectedTileUid(null);
      setSwapSource(null);
      setSwapMode(true);
      return;
    }

    if (id === 'reroll_hand') {
      AudioManager.playPickup();
      setRun((prev) => {
        const nextConsumables = [...prev.consumables];
        nextConsumables.splice(index, 1);
        return {
          ...prev,
          wave: {
            ...prev.wave,
            budget: {
              ...prev.wave.budget,
              energy: prev.wave.budget.energy + 3,
              maxEnergy: prev.wave.budget.maxEnergy + 3,
            },
          },
          consumables: nextConsumables,
          gameOverReason: null,
        };
      });
      return;
    }

    if (id === 'core_repair') {
      AudioManager.playPickup();
      setRun((prev) => {
        const nextConsumables = [...prev.consumables];
        nextConsumables.splice(index, 1);
        return {
          ...prev,
          core: {
            ...prev.core,
            hp: Math.min(prev.core.maxHp, prev.core.hp + 4),
          },
          consumables: nextConsumables,
          gameOverReason: null,
        };
      });
      return;
    }
  };

  const proceedFromShop = useCallback((updatedRun: RunState) => {
    const completedStage = updatedRun.stage;
    const goNext = () => {
      setRun(advanceToNextStage(updatedRun));
    };

    if (completedStage % 2 === 0) {
      AdManager.showInterstitial(goNext);
    } else {
      goNext();
    }
  }, []);

  const handleShopPickCard = (card: ShopCard) => {
    AudioManager.playCoin();
    const updated = claimShopCard(run, card);
    proceedFromShop(updated);
  };

  const handleShopTakeAllAd = () => {
    AdManager.showRewarded('take_all', () => {
      AudioManager.playStageClear();
      let updated = { ...run, shopTakeAllUsed: true };
      for (const card of run.shopOfferings) {
        updated = claimShopCard(updated, card);
      }
      proceedFromShop(updated);
    });
  };

  const handleShopPaidReroll = () => {
    if (run.shopRerollUsedPaid || run.coins < 3) return;
    AudioManager.playPickup();
    setRun((prev) => {
      const nextCoins = prev.coins - 3;
      const nextState = { ...prev, coins: nextCoins, shopRerollUsedPaid: true };
      return { ...nextState, shopOfferings: generateShopOfferings(nextState) };
    });
  };

  const handleShopAdReroll = () => {
    if (run.shopRerollUsedAd) return;
    AdManager.showRewarded('free_reroll', () => {
      AudioManager.playPickup();
      setRun((prev) => {
        const nextState = { ...prev, shopRerollUsedAd: true };
        return { ...nextState, shopOfferings: generateShopOfferings(nextState) };
      });
    });
  };

  const handleShopSkip = () => {
    proceedFromShop(run);
  };

  const handleReviveAd = () => {
    AdManager.showRewarded('revive_blast', () => {
      const res = applyReviveBlast(run);
      AudioManager.playExplosion();
      triggerShake('hard');
      setRun(res.nextState);
      window.setTimeout(() => {
        canvasRef.current?.burstCells(res.clearedCoords, res.clearedColors as Record<string, BlockColor>, 'bomb');
      }, 60);
    });
  };

  const handleExtraTurnsAd = () => {
    AdManager.showRewarded('extra_turns', () => {
      AudioManager.playStageClear();
      setRun((prev) => ({
        ...prev,
        phase: 'PLAYING',
        wave: {
          ...prev.wave,
          budget: {
            ...prev.wave.budget,
            energy: prev.wave.budget.energy + 4,
            maxEnergy: prev.wave.budget.maxEnergy + 4,
          },
        },
        gameOverReason: null,
      }));
    });
  };

  const handleBackToUseConsumable = () => {
    setRun((prev) => ({
      ...prev,
      phase: 'PLAYING',
      gameOverReason: null,
    }));
  };

  const activeTile: HandTile | null = dragSession
    ? dragSession.tile
    : selectedTileUid
    ? run.loadout.find((p) => p.uid === selectedTileUid) ?? null
    : null;

  const previewEval =
    activeTile && hoverCoord && canPlaceTileAt(run.board, hoverCoord.r, hoverCoord.c, run.core)
      ? evaluatePlacePreview(run, activeTile, hoverCoord.r, hoverCoord.c)
      : null;

  const threatCoords = useMemo(() => {
    const seen = new Set<string>();
    const out: Coord[] = [];
    for (const it of run.wave.intents) {
      const k = `${it.target.r},${it.target.c}`;
      if (!seen.has(k)) {
        seen.add(k);
        out.push(it.target);
      }
    }
    return out;
  }, [run.wave.intents]);

  // NETWORK STRIKE affordance: corruption cells in reach of your grid glow
  // with a cyan crosshair whenever striking is possible (>= 2 energy).
  const strikeCoords = useMemo(() => {
    if (swapMode || bombTargeting || run.phase !== 'PLAYING' || run.wave.phase !== 'DEPLOY') {
      return [];
    }
    if (run.wave.budget.energy < 2) return [];
    const out: Coord[] = [];
    for (let r = 0; r < 7; r += 1) {
      for (let c = 0; c < 7; c += 1) {
        if (canStrikeAt(run.board, r, c, run.core)) out.push({ r, c });
      }
    }
    return out;
  }, [bombTargeting, run.board, run.core, run.phase, run.wave.budget.energy, run.wave.phase, swapMode]);
  const stageTheme = getStageTheme(run.stage);
  const stageAffix = getStageAffix(run.stage);
  const blightCount = countBlightCells(run.board);
  const blightPct = Math.min(100, Math.round((blightCount / BLIGHT_OVERLOAD_LIMIT) * 100));
  const blightDanger = blightCount >= 21;

  const willTriggerRelicSet = new Set<RelicId>(previewEval?.willTriggerRelics ?? []);

  const comboMultBonus = Number((run.combo * 0.5).toFixed(2));
  const arcMultBonus = Number(run.stageArcMult.toFixed(2));
  const currentMultiplier = Number((1 + comboMultBonus + arcMultBonus).toFixed(2));
  const riftInfo = getRiftInfo(run.board);
  const riftProgress = riftInfo
    ? 1 - riftInfo.hp / Math.max(1, riftInfo.maxHp)
    : 1;
  const wavePct = Math.min(
    100,
    Math.round(
      ((run.wave.index - 1 + riftProgress) / Math.max(1, run.wave.total)) * 100
    )
  );
  const canCashOutEarly = false;
  const activeModsList = (Object.entries(run.blockMods) as [BlockModId, number][]).filter(
    ([, count]) => count > 0
  );
  const displayStageScore = useAnimatedNumber(run.stageScore);
  const displayTotalScore = useAnimatedNumber(run.totalScore);
  const pulseRange = (run.unitLevels.pulse || 1) >= 2 ? 2 : 1;

  const renderRelicDynamicMeta = (relicId: RelicId) => {
    if (relicId === 'combo_shield') {
      return (
        <span className="ml-2 font-mono-num font-bold text-emerald-400">
          {run.comboShieldUsedThisStage
            ? t(lang, 'Used', '本波已触发')
            : t(lang, 'Ready', '就绪')}
        </span>
      );
    }
    if (relicId === 'cross_bomb') {
      return (
        <span className="ml-2 font-mono-num font-bold text-rose-400">
          {run.purgeCounter % 3}/3
        </span>
      );
    }
    if (relicId === 'cobalt_prism' && arcMultBonus > 0) {
      return (
        <span className="ml-2 font-mono-num font-bold text-sky-400">
          +{arcMultBonus}×
        </span>
      );
    }
    if (relicId === 'last_stand') {
      return (
        <span
          className={`ml-2 font-mono-num font-bold ${
            blightCount >= 18 ? 'text-rose-400' : 'text-slate-400'
          }`}
        >
          {blightCount}/18
        </span>
      );
    }
    if (relicId === 'blight_samples') {
      return (
        <span className="ml-2 font-mono-num font-bold text-emerald-400">
          {run.purgeCounter % 10}/10
        </span>
      );
    }
    if (relicId === 'siege_drills' && run.crushesThisRun > 0) {
      return (
        <span className="ml-2 font-mono-num font-bold text-amber-400">
          +{run.crushesThisRun * 8}
        </span>
      );
    }
    return null;
  };

  const renderBossIcon = (boss: BossState) => {
    if (boss.id === 'blight_matriarch') {
      return <Biohazard className="w-3.5 h-3.5 text-fuchsia-400 shrink-0" />;
    }
    if (boss.id === 'thorn_carapace') {
      return <Shield className="w-3.5 h-3.5 text-purple-400 shrink-0" />;
    }
    if (boss.id === 'shield_breaker') {
      return <ShieldAlert className="w-3.5 h-3.5 text-rose-400 shrink-0" />;
    }
    return <ArrowDownToLine className="w-3.5 h-3.5 text-amber-400 shrink-0" />;
  };

  const renderBossBanner = (boss: BossState, compactMode: boolean) => {
    const copy = BOSS_COPY[boss.id];
    return (
      <div
        className={`rounded-xl border border-purple-700/70 bg-gradient-to-r from-[#241033] via-[#1B0F29] to-[#241033] text-purple-100 ${
          compactMode ? 'px-2.5 py-1.5 flex items-center justify-between gap-2' : 'p-3 flex flex-col gap-1'
        }`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          {renderBossIcon(boss)}
          <span className="text-[11px] sm:text-xs font-bold text-amber-300 truncate">
            {t(lang, `BOSS · ${copy.nameEn}`, `首领 · ${copy.nameZh}`)}
          </span>
        </div>

        <p
          className={`text-[10px] sm:text-[11px] text-purple-200/85 leading-snug ${
            compactMode ? 'truncate text-right' : ''
          }`}
        >
          {t(lang, copy.descEn, copy.descZh)}
        </p>
      </div>
    );
  };

  if (run.phase === 'TITLE') {
    return (
      <>
        <TitleScreen
          stats={stats}
          hasSavedRun={savedRunExists}
          language={lang}
          onToggleLanguage={toggleLanguage}
          onContinueRun={handleResumeRun}
          onStartNormal={() => startFreshRun(false)}
          onLuckyStart={handleLuckyStart}
        />
        {adOverlay && <AdSimulationModal overlay={adOverlay} language={lang} />}
      </>
    );
  }

  return (
    <div className="h-dvh overflow-y-auto overflow-x-hidden bg-arena-stage text-slate-100 flex flex-col">
      {/* Compact Tactical Command Top Bar */}
      <header className="border-b border-slate-800 bg-[#0E131D]/90 backdrop-blur-md px-3 sm:px-6 py-2 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="font-display text-base sm:text-lg font-extrabold tracking-tight text-white whitespace-nowrap shrink-0">
            Block Rogue
          </span>
          <span className="hidden sm:inline text-xs font-mono-num text-slate-400">
            {run.boss
              ? t(lang, `Wave ${run.stage} · BOSS`, `第 ${run.stage} 波 · 首领`)
              : t(lang, `Wave ${run.stage}`, `第 ${run.stage} 波`)}
          </span>
        </div>

        <div className="hidden md:flex items-center gap-3 text-xs text-slate-300 font-mono-num whitespace-nowrap">
          <span>
            {t(lang, 'Total', '总分')}{' '}
            <strong className="text-white">{displayTotalScore.toLocaleString()}</strong>
          </span>
          <span aria-hidden="true" className="text-slate-700">·</span>
          <span className="text-amber-300 font-semibold">
            {t(lang, 'Best', '最高')} {Math.max(stats.bestScore, run.totalScore).toLocaleString()}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowUnitGuide(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-slate-800/90 border border-slate-700 text-emerald-300 hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>{t(lang, 'Units', '兵种')}</span>
          </button>
          <button
            type="button"
            onClick={toggleLanguage}
            className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-slate-800/90 border border-slate-700 text-slate-200 hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {lang === 'en' ? '中文' : 'EN'}
          </button>
          <button
            type="button"
            onClick={toggleMute}
            aria-label={t(lang, 'Toggle Sound', '开关音效')}
            className="p-2 rounded-lg bg-slate-800/90 border border-slate-700 text-slate-200 hover:bg-slate-700 transition-colors cursor-pointer"
          >
            {stats.muted ? (
              <VolumeX className="w-4 h-4 text-slate-500" />
            ) : (
              <Volume2 className="w-4 h-4 text-sky-400" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setShowRulesModal(true)}
            aria-label={t(lang, 'Rules', '规则说明')}
            className="p-2 rounded-lg bg-slate-800/90 border border-slate-700 text-amber-300 hover:bg-slate-700 transition-colors cursor-pointer"
          >
            <HelpCircle className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleReturnTitle}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-slate-800/90 border border-slate-700 text-slate-200 hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Home className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{t(lang, 'Menu', '主菜单')}</span>
          </button>
        </div>
      </header>

      {/* Main Arena */}
      <main className="flex-1 w-full max-w-[1040px] mx-auto px-2 sm:px-5 py-2 sm:py-3.5 flex flex-col lg:grid lg:grid-cols-[332px_1fr] lg:items-start gap-2 lg:gap-7">
        {/* Mobile Portrait Compact Top Warfront Strip (< lg) */}
        <section className="lg:hidden w-[min(94vw,448px)] min-w-[272px] mx-auto flex flex-col gap-1.5">
          <div className="bg-[#121824]/95 border border-slate-700/90 rounded-xl px-3 py-2 shadow-lg">
            {/* Row 1: Wave + Turns + Score + Blight + Mult + Gold */}
            <div className="flex items-center justify-between gap-2 text-xs font-mono-num">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-600 text-slate-200 font-bold text-[11px] shrink-0">
                  {t(lang, `W${run.stage}`, `W${run.stage}`)}
                </span>
                <span
                  title={
                    stageAffix
                      ? `${stageAffix.descEn} — ${stageTheme.descEn}`
                      : stageTheme.descEn
                  }
                  className={`px-1.5 py-0.5 rounded font-bold text-[10px] border shrink-0 max-w-[128px] truncate ${
                    stageAffix
                      ? 'bg-fuchsia-950/90 border-fuchsia-500/70 text-fuchsia-200'
                      : 'bg-slate-800/80 border-slate-700 text-slate-300'
                  }`}
                >
                  {stageAffix
                    ? t(lang, stageAffix.nameEn, stageAffix.nameZh)
                    : t(lang, stageTheme.nameEn, stageTheme.nameZh)}
                </span>
                <span
                  className={`px-1.5 py-0.5 rounded font-extrabold text-[11px] border shrink-0 ${
                    run.wave.phase === 'DEPLOY'
                      ? 'bg-sky-950/90 border-sky-500/70 text-sky-200'
                      : 'bg-amber-950/90 border-amber-500/70 text-amber-200'
                  }`}
                >
                  {t(lang, 'Matriarch Siege', '母体围剿')}
                </span>
                {riftInfo && (
                  <span
                    title={t(lang, 'Blight Matriarch HP — kill it to clear the stage', '腐化母体生命 — 击败母体即通关')}
                    className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded font-extrabold text-[11px] border shrink-0 ${
                      riftInfo.hp <= Math.ceil(riftInfo.maxHp / 2)
                        ? 'bg-rose-950/90 border-rose-400 text-rose-200 animate-pulse'
                        : 'bg-fuchsia-950/90 border-fuchsia-500/70 text-fuchsia-200'
                    }`}
                  >
                    <Gem className="w-3 h-3" />
                    {t(lang, 'Mother', '母体')} {riftInfo.hp}/{riftInfo.maxHp}
                  </span>
                )}
                <span
                  title={t(lang, 'Core Beacon HP', '核心信标生命值')}
                  className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded font-extrabold text-[11px] border shrink-0 ${
                    run.core.hp <= 3
                      ? 'bg-rose-950/90 border-rose-500 text-rose-200 animate-pulse'
                      : 'bg-emerald-950/90 border-emerald-500/70 text-emerald-200'
                  }`}
                >
                  <Shield className="w-3 h-3" />
                  {run.core.hp}
                </span>
                <div className="flex items-baseline gap-1 min-w-0">
                  <span className="text-sm font-extrabold text-cyan-300 truncate">
                    {run.wave.budget.energy}
                  </span>
                  <span className="text-[10px] text-slate-400 shrink-0">
                    /{run.wave.budget.maxEnergy}⚡
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <span
                  key={currentMultiplier}
                  className="animate-mult-pop inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/70 text-amber-300 font-bold text-[11px]"
                >
                  <Flame className="w-3 h-3" />
                  ×{currentMultiplier}
                </span>
                <span className="inline-flex items-center gap-1 text-amber-300 font-bold text-xs">
                  <Coins className="w-3.5 h-3.5 text-amber-400" />
                  {run.coins}
                </span>
              </div>
            </div>

            {/* Dual Compact Meters: Target Progress & Blight Overload */}
            <div className="grid grid-cols-[1.35fr_1fr] gap-2.5 mt-2 items-center">
              {/* Stage Theme / Affix identity line */}
              <div className="col-span-2 flex items-center gap-1.5 min-w-0">
                <MapPin className="w-3 h-3 text-cyan-400 shrink-0" />
                <span className="text-[10px] font-bold text-cyan-200 shrink-0">
                  {t(lang, stageTheme.nameEn, stageTheme.nameZh)}
                </span>
                {stageAffix && (
                  <span
                    title={
                      lang === 'en' ? stageAffix.descEn : stageAffix.descZh
                    }
                    className="px-1 py-px rounded bg-fuchsia-500/15 border border-fuchsia-400/60 text-fuchsia-200 text-[9px] font-bold truncate"
                  >
                    {t(lang, stageAffix.nameEn, stageAffix.nameZh)}
                  </span>
                )}
                <span className="text-[9px] text-slate-500 truncate hidden sm:inline">
                  {t(lang, stageTheme.descEn, stageTheme.descZh)}
                </span>
              </div>
              {/* Wave Progress Bar */}
              <div className="relative h-2 rounded bg-slate-900 border border-slate-700">
                <div className="h-full w-full rounded overflow-hidden">
                  <div
                    className="h-full transition-all duration-300 bg-cyan-400"
                    style={{ width: `${wavePct}%` }}
                  />
                </div>
                {[34, 67, 98].map((pos, i) => {
                  const lit = wavePct >= (i === 2 ? 100 : pos);
                  return (
                    <Star
                      key={pos}
                      className={`pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3 h-3 ${
                        lit ? 'text-amber-300 fill-amber-400' : 'text-slate-600 fill-slate-800'
                      }`}
                      style={{ left: `${pos}%` }}
                    />
                  );
                })}
              </div>

              {/* Blight Threat Bar 0/30 */}
              <div className="flex items-center gap-1.5 font-mono-num">
                <Biohazard
                  className={`w-3.5 h-3.5 shrink-0 ${
                    blightDanger ? 'text-rose-400' : 'text-purple-400'
                  }`}
                />
                <div className="flex-1 h-2 rounded bg-slate-900 border border-purple-900/70 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      blightDanger ? 'bg-rose-500' : 'bg-purple-500'
                    }`}
                    style={{ width: `${blightPct}%` }}
                  />
                </div>
                <span
                  className={`text-[10px] font-bold shrink-0 ${
                    blightDanger ? 'text-rose-300' : 'text-purple-200'
                  }`}
                >
                  {blightCount}/{BLIGHT_OVERLOAD_LIMIT}
                </span>
              </div>
            </div>

            {/* Compact Relic + Consumable Strip */}
            <div className="relative mt-2 pt-1.5 border-t border-slate-800 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                {Array.from({ length: MAX_RELICS }).map((_, idx) => {
                  const relicId = run.relics[idx];
                  if (!relicId) {
                    return (
                      <div
                        key={idx}
                        aria-label={t(lang, 'Empty relic slot', '空遗物槽')}
                        className="w-6 h-6 rounded bg-slate-900/70 border border-dashed border-slate-700 flex items-center justify-center"
                      >
                        <span aria-hidden="true" className="w-1 h-1 rotate-45 bg-slate-700" />
                      </div>
                    );
                  }
                  const isPulsing = pulsedRelics.has(relicId);
                  const isWillTrigger = willTriggerRelicSet.has(relicId);
                  const isSelected = inspectedRelic === relicId;
                  return (
                    <button
                      key={relicId}
                      type="button"
                      onClick={() =>
                        setInspectedRelic((prev) => (prev === relicId ? null : relicId))
                      }
                      className={`w-6 h-6 rounded border flex items-center justify-center transition-all cursor-pointer ${
                        isPulsing
                          ? 'animate-relic-pulse border-amber-400 bg-amber-950/80'
                          : isWillTrigger
                          ? 'border-sky-400 bg-sky-950/70'
                          : isSelected
                          ? 'border-slate-300 bg-slate-800'
                          : 'border-slate-700 bg-slate-800/80 hover:border-slate-500'
                      }`}
                    >
                      <ItemIcon id={relicId} className="w-3.5 h-3.5" />
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1 flex-1 justify-end min-w-0">
                {Array.from({ length: MAX_CONSUMABLES }).map((_, idx) => {
                  const itemId = run.consumables[idx];
                  if (!itemId) {
                    return (
                      <div
                        key={idx}
                        className="h-6 flex-1 max-w-[78px] rounded bg-slate-900/60 border border-dashed border-slate-800 flex items-center justify-center"
                      >
                        <CircleDashed className="w-3 h-3 text-slate-600" />
                      </div>
                    );
                  }
                  const copy = CONSUMABLE_COPY[itemId];
                  const isAiming = itemId === 'single_bomb' && bombTargeting;
                  return (
                    <button
                      key={`${itemId}_${idx}`}
                      type="button"
                      onClick={() => handleUseConsumable(itemId, idx)}
                      className={`h-6 flex-1 max-w-[92px] px-1.5 rounded border flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                        isAiming
                          ? 'border-rose-400 bg-rose-600 text-white'
                          : 'border-slate-600 bg-slate-800 text-slate-100 hover:bg-slate-700'
                      }`}
                    >
                      <ItemIcon id={itemId} className="w-3 h-3 shrink-0" />
                      <span className="text-[10px] font-bold truncate">
                        {isAiming ? t(lang, 'Cancel', '取消') : t(lang, copy.nameEn, copy.nameZh)}
                      </span>
                    </button>
                  );
                })}
              </div>

              {inspectedRelic && (
                <div className="absolute left-0 right-0 top-full mt-1.5 z-40 p-2.5 rounded-xl bg-slate-900 border border-slate-600 shadow-2xl flex items-start justify-between gap-2 text-xs">
                  <div>
                    <div className="font-bold text-white">
                      {t(lang, RELIC_COPY[inspectedRelic].nameEn, RELIC_COPY[inspectedRelic].nameZh)}
                      {renderRelicDynamicMeta(inspectedRelic)}
                    </div>
                    <p className="text-slate-300 mt-0.5 leading-snug">
                      {t(lang, RELIC_COPY[inspectedRelic].descEn, RELIC_COPY[inspectedRelic].descZh)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setInspectedRelic(null)}
                    className="text-slate-400 hover:text-white p-0.5 shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>

          {run.boss && renderBossBanner(run.boss, true)}

          {bombTargeting && (
            <div className="text-[11px] font-bold text-rose-200 bg-rose-950/90 border border-rose-500/70 px-3 py-1 rounded-lg text-center">
              {t(lang, 'Tap any cell on the 7×7 board to blast 3×3.', '点击棋盘任意格子轰炸 3×3 区域。')}
            </div>
          )}

        </section>

        {/* Unified Left Command Console (Desktop lg+) */}
        <section className="hidden lg:block w-full">
          <div className="bg-[#121824] border border-slate-700/90 rounded-2xl divide-y divide-slate-800 shadow-2xl">
            <div className="p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-slate-400">
                    {t(
                      lang,
                      `Stage ${run.stage} · Wave ${run.wave.index}/${run.wave.total}`,
                      `第 ${run.stage} 关 · 第 ${run.wave.index}/${run.wave.total} 波`
                    )}
                  </div>
                  <div className="font-mono-num text-2xl font-extrabold text-cyan-300 mt-0.5 tracking-tight">
                    {run.wave.budget.energy}
                    <span className="text-sm font-semibold text-slate-400 ml-1.5">
                      / {run.wave.budget.maxEnergy} ⚡
                    </span>
                  </div>
                </div>

                <div
                  className={`px-2.5 py-1 rounded-lg border font-mono-num text-center ${
                    run.wave.phase === 'DEPLOY'
                      ? 'bg-sky-950/90 border-sky-500/70 text-sky-200'
                      : 'bg-amber-950/90 border-amber-500/70 text-amber-200'
                  }`}
                >
                  <div className="text-[10px] uppercase tracking-wider text-slate-300">
                    {run.wave.phase === 'DEPLOY'
                      ? t(lang, 'Deploy', '布防')
                      : t(lang, 'Settling', '结算')}
                  </div>
                  <div className="text-base font-extrabold leading-tight">
                    {run.wave.index}
                    <span className="text-xs opacity-75">/{run.wave.total}</span>
                  </div>
                </div>
              </div>

              {/* Wave Progress Track */}
              <div className="relative mt-3 mb-2 h-2.5 w-full rounded bg-slate-900 border border-slate-700">
                <div className="h-full w-full rounded overflow-hidden">
                  <div
                    className="relative h-full transition-all duration-300 overflow-hidden bg-cyan-400"
                    style={{ width: `${wavePct}%` }}
                  >
                    {wavePct >= 100 && (
                      <div className="animate-bar-shimmer absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/50 to-transparent" />
                    )}
                  </div>
                </div>
                {[34, 67, 98].map((pos, i) => {
                  const lit = wavePct >= (i === 2 ? 100 : pos);
                  return (
                    <Star
                      key={pos}
                      className={`pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-4 h-4 ${
                        lit ? 'text-amber-300 fill-amber-400' : 'text-slate-600 fill-slate-800'
                      }`}
                      style={{ left: `${pos}%` }}
                    />
                  );
                })}
              </div>

              {/* Blight Threat Meter */}
              <div
                className={`mt-3 p-2.5 rounded-xl border ${
                  blightDanger
                    ? 'bg-rose-950/60 border-rose-500/70'
                    : 'bg-[#1B122A] border-purple-700/60'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-mono-num">
                  <span className="inline-flex items-center gap-1.5 font-bold text-purple-200">
                    <Biohazard className="w-3.5 h-3.5 text-rose-400" />
                    {t(lang, 'Blight Threat', '腐化警戒线')}
                  </span>
                  <span className={`font-bold ${blightDanger ? 'text-rose-300' : 'text-white'}`}>
                    {blightCount} / {BLIGHT_OVERLOAD_LIMIT}{' '}
                    {blightDanger ? t(lang, 'CRITICAL', '濒危') : ''}
                  </span>
                </div>
                <div className="mt-1.5 h-2 w-full rounded bg-slate-950 border border-purple-900/60 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      blightDanger ? 'bg-rose-500' : 'bg-purple-500'
                    }`}
                    style={{ width: `${blightPct}%` }}
                  />
                </div>
              </div>

              {/* Core Beacon Defense */}
              <div
                className={`mt-2 p-2.5 rounded-xl border ${
                  run.core.hp <= 3
                    ? 'bg-rose-950/60 border-rose-500/70'
                    : 'bg-[#0C1E26] border-cyan-700/60'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-mono-num">
                  <span className="inline-flex items-center gap-1.5 font-bold text-cyan-200">
                    <Shield className="w-3.5 h-3.5 text-cyan-300" />
                    {t(lang, 'Core Beacon', '核心信标')}
                  </span>
                  <span
                    className={`font-bold ${run.core.hp <= 3 ? 'text-rose-300' : 'text-white'}`}
                  >
                    {run.core.hp} / {run.core.maxHp}
                  </span>
                </div>
                <div className="mt-1.5 h-2 w-full rounded bg-slate-950 border border-cyan-900/60 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      run.core.hp <= 3 ? 'bg-rose-500' : 'bg-cyan-400'
                    }`}
                    style={{
                      width: `${Math.round((run.core.hp / Math.max(1, run.core.maxHp)) * 100)}%`,
                    }}
                  />
                </div>
              </div>

              {/* Multiplier & Coins */}
              <div className="mt-3 flex items-center justify-between gap-2 font-mono-num">
                <div
                  key={currentMultiplier}
                  className="animate-mult-pop inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-400/60 text-amber-300"
                >
                  <Flame className="w-4 h-4" />
                  <span className="text-base font-extrabold">×{currentMultiplier}</span>
                  <span className="text-[11px] font-semibold text-amber-200/80">
                    {t(lang, `Combo ${run.combo}`, `${run.combo} 连杀`)}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {run.relics.includes('last_stand') && blightCount >= 18 && (
                    <span className="text-rose-400 text-xs font-extrabold">×3</span>
                  )}
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-amber-300 font-bold text-sm">
                    <Coins className="w-4 h-4 text-amber-400" />
                    {run.coins}
                  </span>
                </div>
              </div>

              {/* Live Forecast */}
              <div className="mt-2.5 px-2.5 py-1.5 rounded-lg bg-slate-900/80 border border-slate-800 flex items-center justify-between gap-2 text-xs font-mono-num">
                <span className="text-slate-400 truncate">
                  {t(lang, 'Base', '基础')} 1.0
                  {comboMultBonus > 0 ? ` +${comboMultBonus}` : ''}
                  {arcMultBonus > 0 ? ` +${arcMultBonus}` : ''}
                </span>
                {previewEval && (previewEval.killCoords.length > 0 || previewEval.damageCoords.length > 0) ? (
                  <span className="text-emerald-400 font-bold shrink-0">
                    {previewEval.killCoords.length > 0
                      ? t(lang, `Purge ${previewEval.killCoords.length}`, `净化 ${previewEval.killCoords.length}`)
                      : t(lang, `Hit ${previewEval.damageCoords.length}`, `破甲 ${previewEval.damageCoords.length}`)}{' '}
                    · +{previewEval.estimatedPoints.toLocaleString()}
                  </span>
                ) : swapMode ? (
                  <span className="text-sky-400 font-bold shrink-0">
                    {swapSource
                      ? t(lang, 'Click neighbor', '点击相邻格换位')
                      : t(lang, 'Pick any tile', '点选任意方块')}
                  </span>
                ) : (
                  <span className="text-slate-400 shrink-0">
                    {t(lang, 'Purge Blight!', '清除暗紫腐化')}
                  </span>
                )}
              </div>

              {run.boss && <div className="mt-2.5">{renderBossBanner(run.boss, false)}</div>}
            </div>

            {/* Passive Relics */}
            <div className="p-4">
              <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
                <span className="font-bold text-slate-200">{t(lang, 'Passive Relics', '被动遗物')}</span>
                <span className="font-mono-num">
                  {run.relics.length}/{MAX_RELICS}
                </span>
              </div>

              <div className="grid grid-cols-5 gap-1.5">
                {Array.from({ length: MAX_RELICS }).map((_, idx) => {
                  const relicId = run.relics[idx];
                  if (!relicId) {
                    return (
                      <div
                        key={idx}
                        aria-label={t(lang, 'Empty relic slot', '空遗物槽')}
                        className="h-11 rounded-lg bg-slate-900/70 border border-dashed border-slate-700 flex items-center justify-center"
                      >
                        <span aria-hidden="true" className="w-2 h-2 rotate-45 bg-slate-700" />
                      </div>
                    );
                  }

                  const isPulsing = pulsedRelics.has(relicId);
                  const isWillTrigger = willTriggerRelicSet.has(relicId);
                  const isSelected = inspectedRelic === relicId;
                  const copy = RELIC_COPY[relicId];

                  const tooltipAlign =
                    idx <= 1
                      ? 'left-0'
                      : idx >= 3
                      ? 'right-0'
                      : 'left-1/2 -translate-x-1/2';

                  return (
                    <div
                      key={relicId}
                      className="relative"
                      onMouseEnter={() => setInspectedRelic(relicId)}
                      onMouseLeave={() =>
                        setInspectedRelic((prev) => (prev === relicId ? null : prev))
                      }
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setInspectedRelic((prev) => (prev === relicId ? null : relicId))
                        }
                        aria-label={t(lang, copy.nameEn, copy.nameZh)}
                        className={`w-full h-11 rounded-lg border flex flex-col items-center justify-center transition-all cursor-pointer ${
                          isPulsing
                            ? 'animate-relic-pulse border-amber-400 bg-amber-950/70'
                            : isWillTrigger
                            ? 'border-sky-400 bg-sky-950/70'
                            : isSelected
                            ? 'border-slate-300 bg-slate-800'
                            : 'border-slate-700 bg-slate-800/80 hover:border-slate-500'
                        }`}
                      >
                        <ItemIcon id={relicId} className="w-5 h-5" />
                      </button>

                      {isSelected && (
                        <div
                          className={`absolute ${tooltipAlign} top-full mt-2 z-40 w-56 p-2.5 rounded-xl bg-slate-900 border border-slate-600 shadow-2xl pointer-events-none text-xs`}
                        >
                          <div className="font-bold text-white flex items-center justify-between gap-2">
                            <span>{t(lang, copy.nameEn, copy.nameZh)}</span>
                            {renderRelicDynamicMeta(relicId)}
                          </div>
                          <p className="text-slate-300 mt-1 leading-snug">
                            {t(lang, copy.descEn, copy.descZh)}
                          </p>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Consumables */}
            <div className="p-4">
              <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
                <span className="font-bold text-slate-200">{t(lang, 'Consumables', '战术道具')}</span>
                <span className="font-mono-num">
                  {run.consumables.length}/{MAX_CONSUMABLES}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {Array.from({ length: MAX_CONSUMABLES }).map((_, idx) => {
                  const itemId = run.consumables[idx];
                  if (!itemId) {
                    return (
                      <div
                        key={idx}
                        className="h-11 rounded-lg bg-slate-900/70 border border-dashed border-slate-700 flex items-center justify-center"
                      >
                        <CircleDashed className="w-3.5 h-3.5 text-slate-600" />
                      </div>
                    );
                  }

                  const copy = CONSUMABLE_COPY[itemId];
                  const isAiming = itemId === 'single_bomb' && bombTargeting;

                  return (
                    <button
                      key={`${itemId}_${idx}`}
                      type="button"
                      onClick={() => handleUseConsumable(itemId, idx)}
                      title={t(lang, copy.descEn, copy.descZh)}
                      className={`h-11 px-2.5 rounded-lg border flex items-center gap-2 text-left transition-colors cursor-pointer ${
                        isAiming
                          ? 'border-rose-400 bg-rose-600 text-white'
                          : 'border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-slate-100'
                      }`}
                    >
                      <ItemIcon id={itemId} className="w-4 h-4 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate">
                          {isAiming
                            ? t(lang, 'Cancel Aim', '取消瞄准')
                            : t(lang, copy.nameEn, copy.nameZh)}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {bombTargeting && (
                <p className="mt-2 text-xs font-bold text-rose-400">
                  {t(
                    lang,
                    'Click any cell on the 7×7 board to blast a 3×3 area.',
                    '点击棋盘任意格子轰炸 3×3 区域。'
                  )}
                </p>
              )}
            </div>

            {/* Unit Levels & Mods */}
            <div className="px-4 py-3 text-xs">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-slate-400 font-bold">
                  {t(lang, 'Unit Levels', '兵种等级')}
                </span>
                <button
                  type="button"
                  onClick={() => setShowUnitGuide(true)}
                  className="text-[11px] font-bold text-emerald-400 hover:underline cursor-pointer"
                >
                  {t(lang, 'View Intel', '兵种图鉴')}
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5 font-mono-num text-[11px]">
                {ALL_UNIT_TYPES.map((uid) => {
                  const lv = run.unitLevels[uid] || 1;
                  return (
                    <div
                      key={uid}
                      className={`px-2 py-1 rounded bg-slate-900 border flex items-center justify-between gap-1 ${
                        lv > 1
                          ? 'border-emerald-500/60 text-emerald-300 font-bold'
                          : 'border-slate-800 text-slate-300'
                      }`}
                    >
                      <span className="truncate text-[10px]">
                        {t(lang, UNIT_COPY[uid].shortEn, UNIT_COPY[uid].nameZh)}
                      </span>
                      <span className="shrink-0">Lv.{lv}</span>
                    </div>
                  );
                })}
              </div>

              {activeModsList.length > 0 && (
                <div className="mt-2.5 pt-2 border-t border-slate-800 flex flex-wrap gap-x-3 gap-y-1 text-slate-300">
                  {activeModsList.map(([modId, stacks]) => (
                    <span key={modId} className="font-mono-num text-[11px]">
                      {t(lang, BLOCK_MOD_COPY[modId].nameEn, BLOCK_MOD_COPY[modId].nameZh)} ×{stacks}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Center/Right Column: Canvas 2D Battlefield + Assist Bar + Hand Dock */}
        <section className="relative flex flex-col items-center gap-2 w-full">
          {/* Stepped Relic & Combat Resolution Tally Strip */}
          {activeTally &&
            activeTally.steps[activeTally.index] &&
            (() => {
              const step = activeTally.steps[activeTally.index];
              return (
                <div className="pointer-events-none absolute -top-2 z-40 flex items-center gap-2 px-3 py-1 rounded-lg bg-slate-900/95 border border-slate-600 shadow-xl animate-cell-pop">
                  {step.relicId && <ItemIcon id={step.relicId} className="w-4 h-4 shrink-0" />}
                  {step.unitType && <ItemIcon id={step.unitType} className="w-4 h-4 shrink-0" />}
                  <span className="text-xs font-bold text-slate-100 whitespace-nowrap">
                    {t(lang, step.labelEn, step.labelZh)}
                  </span>
                  <span
                    className="font-mono-num text-xs font-extrabold whitespace-nowrap"
                    style={{ color: step.accentColor }}
                  >
                    {step.valueText}
                  </span>
                  <span aria-hidden="true" className="text-slate-600 text-xs">|</span>
                  <span className="font-mono-num text-xs font-bold text-slate-300 whitespace-nowrap">
                    {step.isFinal
                      ? step.valueText
                      : `${step.runningBase} × ${step.runningMult}`}
                  </span>
                </div>
              );
            })()}

          {turnBanner && !activeTally && (
            <div
              className={`pointer-events-none absolute top-2 z-40 px-3 py-1 rounded-lg border text-xs font-bold shadow-lg animate-cell-pop ${
                turnBanner.danger
                  ? 'bg-purple-950/95 border-purple-400 text-purple-100'
                  : 'bg-sky-950/95 border-sky-400 text-sky-100'
              }`}
            >
              {turnBanner.text}
            </div>
          )}

          {/* 7x7 Canvas 2D Tactical Battlefield */}
          <div
            className={
              shakeMode === 'hard'
                ? 'animate-board-shake-hard'
                : shakeMode === 'normal'
                ? 'animate-board-shake'
                : ''
            }
          >
            <BattlefieldCanvas
              ref={canvasRef}
              board={run.board}
              terrain={run.terrain}
              core={run.core}
              hoverCoord={hoverCoord}
              activeTile={activeTile}
              previewEval={previewEval}
              threatCoords={threatCoords}
              strikeCoords={strikeCoords}
              bombTargeting={bombTargeting}
              bombHover={bombHover}
              swapMode={swapMode}
              swapSource={swapSource}
              hasWallAnchor={run.relics.includes('wall_anchor')}
              hasSolarEcho={run.relics.includes('solar_echo')}
              hasCrossBomb={run.relics.includes('cross_bomb')}
              purgeCounter={run.purgeCounter}
              pulseRange={pulseRange}
              blightDanger={blightDanger}
              isDraggingTile={Boolean(dragSession?.moved)}
              language={lang}
              onCellClick={handleBoardCellClick}
              onPlaceWithDirection={(uid, r, c, dir) => {
                const tpl = run.loadout.find((p) => p.uid === uid);
                if (tpl) executePlacement(tpl.unitType, r, c, dir);
              }}
              onRotateTileTo={handleRotateTileTo}
              onBoardPointerMove={handleBoardPointerMove}
              onBoardPointerLeave={() => {
                setBombHover(null);
                if (!dragSession) setHoverCoord(null);
              }}
            />
          </div>

          <HandTray
            hand={run.loadout}
            energy={run.wave.budget.energy}
            maxEnergy={run.wave.budget.maxEnergy}
            phase={run.wave.phase}
            board={run.board}
            core={run.core}
            draggingUid={dragSession?.moved ? dragSession.tile.uid : null}
            selectedUid={selectedTileUid}
            bombTargeting={bombTargeting}
            swapsRemaining={run.swapsRemaining}
            swapMode={swapMode}
            swapHasSource={Boolean(swapSource)}
            language={lang}
            riftHp={riftInfo?.hp ?? null}
            riftMaxHp={riftInfo?.maxHp ?? 4}
            surgeCount={run.wave.surgeCount}
            onTilePointerDown={handleTilePointerDown}
            onRotateTile={handleRotateTile}
            onToggleSwapMode={handleToggleSwapMode}
          />

          <div className="hidden sm:inline-block text-xs text-slate-400 text-center">
            {t(
              lang,
              'Tap corruption to STRIKE it from your grid (2⚡, needs an adjacent unit/Core) · select a card to deploy on empty cells or REPLACE your own units · units generate energy every 2 ticks · kill the Matriarch to win · S Swap · tap same-type units to Merge.',
              '直接点击腐化格＝网络打击（2⚡，需与己方单位或核心相邻）· 选卡后点空格部署、点自己的单位＝替换部署 · 每个驻场单位每 2 回合产 1 能量 · 击杀母体通关 · S 换位 · 点击相邻同型单位合成精锐。'
            )}
          </div>
        </section>
      </main>

      {/* Floating Single-Unit Drag Preview Layer */}
      {dragSession && dragSession.moved && (
        <div
          className="fixed z-50 pointer-events-none"
          style={{
            left: dragSession.x,
            top: dragSession.y - (dragSession.isTouch ? 48 : 0),
            transform: 'translate(-50%, -50%)',
          }}
        >
          <UnitSilhouetteSvg
            unitType={dragSession.tile.unitType}
            direction={dragSession.tile.direction}
            enchant={dragSession.tile.enchant}
            className="w-12 h-12 drop-shadow-[0_10px_18px_rgba(0,0,0,0.65)]"
          />
        </div>
      )}

      {showUnitGuide && (
        <UnitGuideModal
          unitLevels={run.unitLevels}
          language={lang}
          onClose={() => setShowUnitGuide(false)}
        />
      )}

      {run.phase === 'SHOP' && (
        <ShopModal
          run={run}
          stageGoldBonus={stageGoldBonus}
          language={lang}
          onPickCard={handleShopPickCard}
          onTakeAllAd={handleShopTakeAllAd}
          onPaidReroll={handleShopPaidReroll}
          onAdReroll={handleShopAdReroll}
          onSkipShop={handleShopSkip}
        />
      )}

      {run.phase === 'GAME_OVER' && (
        <GameOverModal
          run={run}
          bestScore={stats.bestScore}
          language={lang}
          onReviveAd={handleReviveAd}
          onExtraTurnsAd={handleExtraTurnsAd}
          onBackToUseConsumable={handleBackToUseConsumable}
          onRestart={() => {
            clearRunState();
            startFreshRun(false);
          }}
        />
      )}

      {showRulesModal && (
        <div className="fixed inset-0 z-40 bg-slate-950/75 backdrop-blur-sm overflow-y-auto">
          <div className="min-h-full flex items-center justify-center p-3 sm:p-4">
            <div className="w-full max-w-md bg-[#121824] border border-slate-700 rounded-2xl p-5 sm:p-6 shadow-2xl my-auto text-slate-100">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-display text-xl font-extrabold text-white">
                  {t(lang, 'Territory Siege Rules', '领地攻防·规则说明')}
                </h2>
                <button
                  type="button"
                  onClick={() => setShowRulesModal(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ul className="space-y-2.5 text-sm text-slate-300 leading-relaxed">
                <li>
                  {t(
                    lang,
                    '1. Hold the Line: Survive all 3 waves of the stage. Enemy intentions appear on the board before combat — block, purge or kill them, because every point of Core damage is PERMANENT for the whole run! Blight reaching 30/49 cells also ends the run.',
                    '1. 守住防线：撑过本关全部 3 波！交战前敌人意图会在棋盘预告（红点），必须提前封堵/净化/击杀；核心每掉 1 点血都永久累积到整局，归零即败！腐化占满 30 格同样崩盘。'
                  )}
                </li>
                <li>
                  {t(
                    lang,
                    '2. Frontline Shields: Flank Sentinels, Pulse Towers & Ram Titans stay on the board with 2 Shield HP—blocking Blight expansion when placed on choke points!',
                    '2. 驻场盾牌阻挡：哨兵、脉冲塔与推土机落地后拥有 2 点护盾，放在蔓延路径上可直接顶住腐化扩张，同时充当夹击锚点！'
                  )}
                </li>
                <li>
                  {t(
                    lang,
                    '3. 4 Tactical Roles: Flank pincers lines across 8 rays; Pulse fires a + Cross; Ram shoves & crushes Blight into walls (tap ↻, press R, or swipe board to rotate); Blast detonates 3×3.',
                    '3. 四大战术兵种：夹击哨兵（八向夹击成串敌人）、脉冲塔（十字打击）、重锤推土机（撞墙2点碾压，可点旋转/R键/滑动调向）、炼金爆破弹（3×3轰炸）。'
                  )}
                </li>
                <li>
                  {t(
                    lang,
                    '4. Tactical Swap: 1 free Swap per wave lets you exchange ANY two adjacent tiles (friendly or Blight!) to set up devastating Pincers or Wall Crushes.',
                    '4. 战术换位：每波免费 1 次「换位」，可交换任意两个相邻格（友军或腐化都能换！），轻松摆出完美夹击与撞墙线。'
                  )}
                </li>
                <li>
                  {t(
                    lang,
                    '5. Boss Waves: Every 3rd wave features a Blight Boss (Blight Matriarch, Thorn Swarm, Plague Gale, Acid Fog) with +6g Bounty!',
                    '5. 首领波次：每第 3 波触发首领机制（腐化女皇/荆棘甲壳群/瘟疫狂风/蚀盾酸雾），击败额外奖励 +6 金币！'
                  )}
                </li>
              </ul>
              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowRulesModal(false);
                    clearRunState();
                    startFreshRun(false);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold bg-slate-800 border border-slate-600 text-slate-200 hover:bg-slate-700 cursor-pointer"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>{t(lang, 'Restart Siege', '重新开始')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowRulesModal(false)}
                  className="px-4 py-2 rounded-lg text-xs font-bold bg-sky-500 text-slate-950 hover:bg-sky-400 cursor-pointer"
                >
                  {t(lang, 'Got It', '知道了')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {adOverlay && <AdSimulationModal overlay={adOverlay} language={lang} />}
    </div>
  );
}
