'use client';

import React, { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import { PuzzleDefinition } from '@/lib/murdoku/types';
import { generatePuzzle, getFloorClass, getWalls, OCCUPIABLE_FURNITURE, DECORATIVE_FURNITURE, PUZZLE_CONFIGS } from '@/lib/murdoku/puzzles';
import { MultiplayerProvider, useMultiplayer } from '@/lib/multiplayer/MultiplayerContext';
import MultiplayerLobby from '@/components/MultiplayerLobby';
import ConnectedPlayers from '@/components/ConnectedPlayers';

const ASSETS = '/assets/';

// === CONSTANTS ===
const CELL_SIZE = 50;
const GRID_PADDING = 1;
const HOLD_THRESHOLD = 150;
const HOLD_COMPLETE = 600;
const WALL_THICKNESS = 4;  // Thicker black walls between rooms
const GRIDLINE_THICKNESS = 1.5;  // Thin black grid lines for cells
const NOTE_BOX_SIZE = 16;
const NOTE_FONT_SIZE = 13;
const BIG_LETTER_FONT = 32;
const X_SIZE_RATIO = 0.7;

// Z-index layers
const Z = {
  CELL_BASE: 0,
  CARPET: 1,
  FURNITURE: 2,
  WALLS: 4,
  OBJECT: 6,
  NOTE: 7,
  BIG_LETTER: 8,
  HOVER: 10,
  HOLD_RING: 50,
};

// Character colors - warm editorial palette (matching book)
const CHAR_COLORS = [
  '#C62828', '#2E7D32', '#1565C0', '#E65100', '#6A1B9A', '#00838F',
  '#AD1457', '#283593', '#558B2F', '#BF360C', '#4527A0', '#00695C',
  '#D84315', '#1B5E20', '#0D47A1', '#FF6F00',
];

// ===== CLEAN WHITE THEME PALETTE =====
const LIGHT = {
  bg: '#FFFFFF',
  surface: '#FFFFFF',
  surfaceLight: '#F8F8F8',
  surfaceHover: '#F0F0F0',
  border: '#D0D0D0',
  borderDark: '#FFFFFF',
  text: '#1A1614',
  textMuted: '#7A7068',
  accent: '#D2232A',
  accentDim: '#A01820',
  success: '#4CAF50',
  danger: '#D2232A',
  warning: '#E5A956',
  victim: '#1A1614',
};

interface BoardCell {
  occupant: string | null;
  xMark: boolean;
  autoXSource: string | null;
  notes: string[];
  autoXDistance: number;
}

interface HistoryState {
  board: (BoardCell | null)[][];
  placed: Record<string, { r: number; c: number }>;
}

export default function MurdokuGame() {
  return (
    <MultiplayerProvider>
      <MurdokuGameInner />
    </MultiplayerProvider>
  );
}

function MurdokuGameInner() {
  const multiplayer = useMultiplayer();
  const [screen, setScreen] = useState<'levels' | 'game'>('levels');
  const [currentPuzzle, setCurrentPuzzle] = useState<PuzzleDefinition | null>(null);
  const [currentPuzzleIndex, setCurrentPuzzleIndex] = useState(-1);
  const [currentPuzzleSize, setCurrentPuzzleSize] = useState(6);
  const [isMultiplayer, setIsMultiplayer] = useState(false);
  const [showMultiplayerLobby, setShowMultiplayerLobby] = useState(false);

  const [board, setBoard] = useState<BoardCell[][]>([]);
  const [placed, setPlaced] = useState<Record<string, { r: number; c: number }>>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeTool, setActiveTool] = useState<'suspect' | 'x' | 'eraser'>('suspect');
  const [history, setHistory] = useState<HistoryState[]>([]);
  const [gameOver, setGameOver] = useState(false);
  const [clueStruck, setClueStruck] = useState<Record<string, boolean>>({});
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [showHelp, setShowHelp] = useState(false);
  const [showClues, setShowClues] = useState(false);
  const [showWin, setShowWin] = useState(false);
  const [showError, setShowError] = useState(false);
  const [errorTitle, setErrorTitle] = useState('');
  const [errorBody, setErrorBody] = useState('');
  const [killerName, setKillerName] = useState('');
  const [winTime, setWinTime] = useState('');
  const [typewriterText, setTypewriterText] = useState('');
  const [confettiPieces, setConfettiPieces] = useState<Array<{id: number; left: string; color: string; delay: number; duration: number}>>([]);

  const [holdCell, setHoldCell] = useState<number | null>(null);
  const [holdProgress, setHoldProgress] = useState(0);
  const [holdVisible, setHoldVisible] = useState(false);
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdFrameRef = useRef<number>(0);
  const holdStartRef = useRef(0);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const gridOuterRef = useRef<HTMLDivElement>(null);
  const wallCanvasRef = useRef<HTMLCanvasElement>(null);

  const [completedPuzzles, setCompletedPuzzles] = useState<Set<string>>(() => {
    try {
      const saved = localStorage.getItem('murdoku_completed_v3');
      if (saved) return new Set(JSON.parse(saved));
    } catch {}
    return new Set();
  });

  const puzzleList = useMemo(() => {
    const diffLabels: Record<string, { label: string; color: string }> = {
      easy: { label: 'Facil', color: LIGHT.success },
      medium: { label: 'Medio', color: LIGHT.warning },
      hard: { label: 'Dificil', color: '#E65100' },
      expert: { label: 'Experto', color: LIGHT.accent },
      master: { label: 'Maestro', color: '#6A1B9A' },
    };
    const sceneSvgs = [
      'storefront.svg', 'garden.svg', 'scene_library.svg', 'scene_studio.svg', 'storefront.svg',
      'mansion.svg', 'mansion.svg', 'scene_library.svg', 'scene_library.svg', 'scene_rooftop.svg',
      'scene_bunker.svg', 'scene_garden_night.svg', 'scene_chapel.svg', 'scene_office_dark.svg', 'scene_warehouse.svg',
      'scene_attic_mystery.svg', 'scene_cellar.svg', 'scene_garage.svg',
      'arsenal.svg', 'acuario.svg', 'scene_pool.svg', 'scene_library.svg', 'reptilario.svg',
    ];
    return PUZZLE_CONFIGS.map((cfg, i) => {
      const d = diffLabels[cfg.difficulty] || diffLabels.easy;
      return {
        puzzleNumber: i,
        size: cfg.gridSize,
        name: cfg.name,
        difficulty: d.label,
        diffColor: d.color,
        suspectCount: cfg.gridSize - 1,
        puzzleId: `puzzle_${cfg.gridSize}_${cfg.puzzleIndex}`,
        sceneSvg: sceneSvgs[i] || 'storefront.svg',
      };
    });
  }, []);

  const startTimer = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    setElapsedSeconds(0);
    timerRef.current = setInterval(() => setElapsedSeconds(s => s + 1), 1000);
  }, []);

  const stopTimer = useCallback(() => {
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
  }, []);

  const createEmptyBoard = useCallback((n: number): BoardCell[][] => {
    return Array.from({ length: n }, () =>
      Array.from({ length: n }, () => ({
        occupant: null,
        xMark: false,
        autoXSource: null,
        notes: [],
        autoXDistance: 0,
      }))
    );
  }, []);

  const getCharColor = useCallback((id: string): string => {
    if (!currentPuzzle) return '#7A7068';
    if (id === 'victim') return LIGHT.victim;
    const idx = currentPuzzle.suspects.findIndex(s => s.id === id);
    return CHAR_COLORS[idx % CHAR_COLORS.length];
  }, [currentPuzzle]);

  const getCharName = useCallback((id: string): string => {
    if (!currentPuzzle) return '';
    if (id === 'victim') return currentPuzzle.victim.name;
    const s = currentPuzzle.suspects.find(s => s.id === id);
    return s ? s.name : '';
  }, [currentPuzzle]);

  const getCharSymbol = useCallback((id: string): string => {
    if (id === 'victim') return 'V';
    const name = getCharName(id);
    return name.charAt(0).toUpperCase();
  }, [getCharName]);

  const getCharPortrait = useCallback((id: string): string => {
    if (!currentPuzzle) return '';
    if (id === 'victim') return currentPuzzle.victim.portrait;
    const s = currentPuzzle.suspects.find(s => s.id === id);
    return s ? s.portrait : '';
  }, [currentPuzzle]);

  // Puzzle state persistence
  const saveState = useCallback(() => {
    if (!currentPuzzle) return;
    try {
      const state = JSON.stringify({ board, placed, clueStruck, elapsedSeconds });
      localStorage.setItem('murdoku_state_' + currentPuzzle.id, state);
    } catch {}
  }, [currentPuzzle, board, placed, clueStruck, elapsedSeconds]);

  // Save state on every board/placed/clue change
  useEffect(() => {
    if (screen === 'game' && currentPuzzle && !gameOver) {
      saveState();
    }
  }, [screen, currentPuzzle, board, placed, clueStruck, gameOver, saveState]);

  const clearSavedState = useCallback((puzzleId: string) => {
    try { localStorage.removeItem('murdoku_state_' + puzzleId); } catch {}
  }, []);

  const startPuzzle = useCallback((puzzleNumber: number) => {
    const puzzle = generatePuzzle(puzzleNumber);
    const cfg = PUZZLE_CONFIGS[puzzleNumber];
    setCurrentPuzzle(puzzle);
    setCurrentPuzzleIndex(puzzleNumber);
    setCurrentPuzzleSize(cfg.gridSize);

    // Check for saved state
    let restored = false;
    try {
      const saved = localStorage.getItem('murdoku_state_' + puzzle.id);
      if (saved) {
        const state = JSON.parse(saved);
        if (state.board && state.placed) {
          setBoard(state.board);
          setPlaced(state.placed);
          setClueStruck(state.clueStruck || {});
          setElapsedSeconds(state.elapsedSeconds || 0);
          restored = true;
        }
      }
    } catch {}

    if (!restored) {
      setBoard(createEmptyBoard(puzzle.gridSize));
      setPlaced({});
      setClueStruck({});
    }

    setSelectedId(null);
    setActiveTool('suspect');
    setHistory([]);
    setGameOver(false);
    setScreen('game');
    startTimer();
  }, [createEmptyBoard, startTimer]);

  // Draw walls on canvas - re-reads actual grid size for proper scaling
  const drawWalls = useCallback(() => {
    if (!currentPuzzle || !wallCanvasRef.current) return;
    const n = currentPuzzle.gridSize;
    const walls = getWalls(n, currentPuzzle.roomMap);
    const canvas = wallCanvasRef.current;

    // Read actual rendered grid dimensions — canvas is inside the grid div
    const gridDiv = canvas.parentElement as HTMLElement | null;
    const actualW = gridDiv ? gridDiv.clientWidth : n * CELL_SIZE;
    const actualH = gridDiv ? gridDiv.clientHeight : n * CELL_SIZE;
    const cs = actualW / n; // actual cell size after auto-scaling

    const dpr = 2;
    canvas.width = actualW * dpr;
    canvas.height = actualH * dpr;
    canvas.style.width = `${actualW}px`;
    canvas.style.height = `${actualH}px`;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.scale(dpr, dpr);

    // Scale wall thickness proportionally - THICK BLACK WALLS between rooms
    const wt = Math.max(4, Math.round(WALL_THICKNESS * cs / CELL_SIZE));
    const gt = Math.max(1, Math.round(GRIDLINE_THICKNESS * cs / CELL_SIZE));

    // Thin BLACK gridlines for each cell (cuadraditos negros)
    ctx.fillStyle = '#000000';
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const x = c * cs;
        const y = r * cs;
        ctx.fillRect(x, y, cs, gt);
        ctx.fillRect(x, y, gt, cs);
        ctx.fillRect(x, y + cs - gt, cs, gt);
        ctx.fillRect(x + cs - gt, y, gt, cs);
      }
    }

    // THICK BLACK WALLS between rooms - prominent dividers
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const x = c * cs;
        const y = r * cs;
        if (walls[`${r}-${c}-t`]) ctx.fillRect(x, y, cs, wt);
        if (walls[`${r}-${c}-l`]) ctx.fillRect(x, y, wt, cs);
        if (walls[`${r}-${c}-b`]) ctx.fillRect(x, y + cs - wt, cs, wt);
        if (walls[`${r}-${c}-r`]) ctx.fillRect(x + cs - wt, y, wt, cs);
        if (walls[`${r}-${c}-r`] && walls[`${r}-${c}-b`]) ctx.fillRect(x + cs - wt, y + cs - wt, wt, wt);
        if (walls[`${r}-${c}-l`] && walls[`${r}-${c}-b`]) ctx.fillRect(x, y + cs - wt, wt, wt);
        if (walls[`${r}-${c}-r`] && walls[`${r}-${c}-t`]) ctx.fillRect(x + cs - wt, y, wt, wt);
        if (walls[`${r}-${c}-l`] && walls[`${r}-${c}-t`]) ctx.fillRect(x, y, wt, wt);
      }
    }
  }, [currentPuzzle]);

  useEffect(() => {
    if (screen === 'game' && currentPuzzle) {
      drawWalls();
    }
  }, [screen, currentPuzzle, drawWalls]);

  // Auto-scale grid to fill right panel — resize cells and scale internal elements
  useEffect(() => {
    if (screen !== 'game' || !currentPuzzle) return;
    const n = currentPuzzle.gridSize;
    const scale = () => {
      if (!gridOuterRef.current) return;
      const parent = gridOuterRef.current.parentElement;
      if (!parent) return;
      const aw = parent.clientWidth - 2;
      const ah = parent.clientHeight - 2;
      const cs = Math.floor(Math.min(aw / n, ah / n));
      const gridPx = cs * n + GRID_PADDING * 2;
      gridOuterRef.current.style.width = `${gridPx}px`;
      gridOuterRef.current.style.height = `${gridPx}px`;

      // Update grid cells size and position to match new cell size
      const gridDiv = gridOuterRef.current.querySelector('.murdoku-grid') as HTMLElement | null;
      if (gridDiv) {
        gridDiv.style.width = `${cs * n}px`;
        gridDiv.style.height = `${cs * n}px`;
        const scaleFactor = cs / CELL_SIZE;
        gridDiv.style.setProperty('--cell-scale', `${scaleFactor}`);
        const cells = gridDiv.querySelectorAll('.murdoku-cell');
        cells.forEach((el, i) => {
          const htmlEl = el as HTMLElement;
          const r = Math.floor(i / n);
          const c = i % n;
          htmlEl.style.left = `${c * cs - 0.25}px`;
          htmlEl.style.top = `${r * cs - 0.25}px`;
          htmlEl.style.width = `${cs + 0.5}px`;
          htmlEl.style.height = `${cs + 0.5}px`;
        });
        // Update room label positions using cx/cy in CELL_SIZE units, scaled to actual cs
        const labels = gridDiv.querySelectorAll('.room-label-pos');
        labels.forEach((el) => {
          const htmlEl = el as HTMLElement;
          const lcx = parseFloat(htmlEl.dataset.cx || '0');
          const lcy = parseFloat(htmlEl.dataset.cy || '0');
          // Scale from CELL_SIZE to actual cs
          htmlEl.style.left = `${lcx * (cs / CELL_SIZE)}px`;
          htmlEl.style.top = `${lcy * (cs / CELL_SIZE)}px`;
        });
      }

      // Redraw walls with new scale
      requestAnimationFrame(() => drawWalls());
    };
    scale();
    window.addEventListener('resize', scale);
    const t = setTimeout(scale, 100);
    return () => { window.removeEventListener('resize', scale); clearTimeout(t); };
  }, [screen, currentPuzzle, drawWalls]);

  const canPlace = useCallback((id: string, r: number, c: number, brd: BoardCell[][]): boolean => {
    if (!currentPuzzle) return false;
    const n = currentPuzzle.gridSize;
    const cell = brd[r]?.[c];
    if (!cell) return false;
    if (cell.occupant) return false;
    if (cell.xMark) return false;
    const fi = currentPuzzle.furniture[`${r}-${c}`];
    if (fi && !OCCUPIABLE_FURNITURE.has(fi) && !DECORATIVE_FURNITURE.has(fi)) return false;
    for (let i = 0; i < n; i++) {
      if (brd[r][i]?.occupant && brd[r][i]?.occupant !== id) return false;
      if (brd[i][c]?.occupant && brd[i][c]?.occupant !== id) return false;
    }
    return true;
  }, [currentPuzzle]);

  const canAddX = useCallback((r: number, c: number): boolean => {
    if (!currentPuzzle) return false;
    const fi = currentPuzzle.furniture[`${r}-${c}`];
    if (fi && !OCCUPIABLE_FURNITURE.has(fi) && !DECORATIVE_FURNITURE.has(fi)) return false;
    return true;
  }, [currentPuzzle]);

  const pushHistory = useCallback((brd: BoardCell[][], pl: Record<string, { r: number; c: number }>) => {
    const boardCopy = brd.map(row => row.map(cell => ({ ...cell, notes: [...cell.notes] })));
    const placedCopy = JSON.parse(JSON.stringify(pl));
    setHistory(h => {
      const newH = [...h, { board: boardCopy, placed: placedCopy }];
      if (newH.length > 50) newH.shift();
      return newH;
    });
  }, []);

  const placeCharacter = useCallback((id: string, r: number, c: number) => {
    if (!currentPuzzle) return;
    const n = currentPuzzle.gridSize;
    setBoard(prev => {
      const newBoard = prev.map(row => row.map(cell => ({ ...cell, notes: [...cell.notes] })));
      newBoard[r][c] = { ...newBoard[r][c], occupant: id, notes: [], xMark: false, autoXSource: null };
      return newBoard;
    });
    setPlaced(prev => ({ ...prev, [id]: { r, c } }));

    for (let dist = 1; dist < n; dist++) {
      const targets: [number, number][] = [];
      if (c - dist >= 0) targets.push([r, c - dist]);
      if (c + dist < n) targets.push([r, c + dist]);
      if (r - dist >= 0) targets.push([r - dist, c]);
      if (r + dist < n) targets.push([r + dist, c]);

      const delay = 150 + (dist - 1) * 80;
      for (const [tr, tc] of targets) {
        setTimeout(() => {
          setBoard(prev => {
            const newBoard = prev.map(row => row.map(cell => ({ ...cell, notes: [...cell.notes] })));
            const cell = newBoard[tr][tc];
            if (cell.occupant === null && !cell.xMark && canAddX(tr, tc)) {
              cell.xMark = true;
              cell.autoXSource = id;
              cell.autoXDistance = dist;
              cell.notes = [];
            }
            return newBoard;
          });
        }, delay);
      }
    }
  }, [currentPuzzle, canAddX]);

  const removeCharacter = useCallback((id: string) => {
    if (!currentPuzzle) return;
    setBoard(prev => {
      const newBoard = prev.map(row => row.map(cell => ({ ...cell, notes: [...cell.notes] })));
      for (let r = 0; r < newBoard.length; r++) {
        for (let c = 0; c < newBoard[r].length; c++) {
          if (newBoard[r][c].occupant === id) {
            newBoard[r][c].occupant = null;
          }
          if (newBoard[r][c].autoXSource === id) {
            newBoard[r][c].xMark = false;
            newBoard[r][c].autoXSource = null;
            newBoard[r][c].autoXDistance = 0;
          }
        }
      }
      return newBoard;
    });
    setPlaced(prev => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }, [currentPuzzle]);

  const toggleNote = useCallback((r: number, c: number, suspectId: string) => {
    setBoard(prev => {
      const newBoard = prev.map(row => row.map(cell => ({ ...cell, notes: [...cell.notes] })));
      const cell = newBoard[r][c];
      if (cell.occupant !== null || cell.xMark) return prev;
      const idx = cell.notes.indexOf(suspectId);
      if (idx >= 0) cell.notes.splice(idx, 1);
      else cell.notes.push(suspectId);
      return newBoard;
    });
  }, []);

  const clearHold = useCallback(() => {
    if (holdTimerRef.current) { clearTimeout(holdTimerRef.current); holdTimerRef.current = null; }
    if (holdFrameRef.current) { cancelAnimationFrame(holdFrameRef.current); holdFrameRef.current = 0; }
    setHoldCell(null);
    setHoldProgress(0);
    setHoldVisible(false);
  }, []);

  const startHold = useCallback((cellIndex: number, onComplete: () => void) => {
    clearHold();
    setHoldCell(cellIndex);
    holdStartRef.current = performance.now();

    const animate = () => {
      const elapsed = performance.now() - holdStartRef.current;
      const isVisible = elapsed >= HOLD_THRESHOLD;
      setHoldVisible(isVisible);
      const range = HOLD_COMPLETE - HOLD_THRESHOLD;
      const progress = Math.min(Math.max(0, (elapsed - HOLD_THRESHOLD) / range), 1);
      setHoldProgress(progress);
      if (elapsed < HOLD_COMPLETE) {
        holdFrameRef.current = requestAnimationFrame(animate);
      }
    };
    holdFrameRef.current = requestAnimationFrame(animate);
    holdTimerRef.current = setTimeout(() => {
      onComplete();
      clearHold();
    }, HOLD_COMPLETE);
  }, [clearHold]);

  const handlePointerDown = useCallback((r: number, c: number, e: React.PointerEvent) => {
    if (!currentPuzzle || gameOver) return;
    e.preventDefault();

    const cellIndex = r * currentPuzzle.gridSize + c;
    const cell = board[r]?.[c];
    if (!cell) return;

    if (e.button === 2) {
      if (cell.occupant) {
        pushHistory(board, placed);
        removeCharacter(cell.occupant);
      } else if (canAddX(r, c)) {
        pushHistory(board, placed);
        setBoard(prev => {
          const newBoard = prev.map(row => row.map(c => ({ ...c, notes: [...c.notes] })));
          const c2 = newBoard[r][c];
          c2.xMark = !c2.xMark;
          if (!c2.xMark) { c2.autoXSource = null; c2.autoXDistance = 0; }
          return newBoard;
        });
      }
      return;
    }

    if (e.button !== 0) return;

    if (activeTool === 'x') {
      if (cell.occupant) return;
      if (!canAddX(r, c)) return;
      pushHistory(board, placed);
      setBoard(prev => {
        const newBoard = prev.map(row => row.map(c => ({ ...c, notes: [...c.notes] })));
        const c2 = newBoard[r][c];
        c2.xMark = !c2.xMark;
        if (!c2.xMark) { c2.autoXSource = null; c2.autoXDistance = 0; }
        return newBoard;
      });
      return;
    }

    if (activeTool === 'eraser') {
      if (cell.occupant) {
        pushHistory(board, placed);
        removeCharacter(cell.occupant);
      } else if (cell.xMark) {
        pushHistory(board, placed);
        setBoard(prev => {
          const newBoard = prev.map(row => row.map(c => ({ ...c, notes: [...c.notes] })));
          const c2 = newBoard[r][c];
          c2.xMark = false; c2.autoXSource = null; c2.autoXDistance = 0;
          return newBoard;
        });
      } else if (cell.notes.length > 0) {
        pushHistory(board, placed);
        setBoard(prev => {
          const newBoard = prev.map(row => row.map(c => ({ ...c, notes: [...c.notes] })));
          newBoard[r][c].notes = [];
          return newBoard;
        });
      }
      return;
    }

    // SUSPECT mode
    if (cell.occupant) {
      const id = cell.occupant;
      pushHistory(board, placed);
      removeCharacter(id);
      setSelectedId(id);
      return;
    }

    if (!selectedId) return;

    if (!canPlace(selectedId, r, c, board)) {
      if (!cell.xMark && canAddX(r, c)) {
        toggleNote(r, c, selectedId);
      }
      return;
    }

    toggleNote(r, c, selectedId);

    const capturedSelectedId = selectedId;
    startHold(cellIndex, () => {
      pushHistory(board, placed);
      setBoard(prev => {
        const newBoard = prev.map(row => row.map(c => ({ ...c, notes: [...c.notes] })));
        const noteIdx = newBoard[r][c].notes.indexOf(capturedSelectedId);
        if (noteIdx >= 0) newBoard[r][c].notes.splice(noteIdx, 1);
        return newBoard;
      });
      placeCharacter(capturedSelectedId, r, c);
      setSelectedId(null);
    });
  }, [currentPuzzle, gameOver, board, placed, selectedId, activeTool, canPlace, canAddX, pushHistory, removeCharacter, toggleNote, placeCharacter, startHold]);

  const handlePointerUp = useCallback(() => { clearHold(); }, [clearHold]);
  const handlePointerLeave = useCallback(() => { clearHold(); }, [clearHold]);

  const undo = useCallback(() => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    setBoard(prev.board as BoardCell[][]);
    setPlaced(prev.placed);
    setSelectedId(null);
    setHistory(h => h.slice(0, -1));
  }, [history]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) {
        e.preventDefault();
        if (history.length > 0 && !gameOver) undo();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [history, gameOver, undo]);

  const wipeAll = useCallback(() => {
    if (!currentPuzzle) return;
    pushHistory(board, placed);
    setBoard(createEmptyBoard(currentPuzzle.gridSize));
    setPlaced({});
    setSelectedId(null);
  }, [currentPuzzle, board, placed, createEmptyBoard, pushHistory]);

  const submitAnswer = useCallback(() => {
    if (!currentPuzzle || gameOver) return;
    const n = currentPuzzle.gridSize;
    const totalPlaced = Object.keys(placed).length;

    if (totalPlaced < n) {
      setErrorTitle('Faltan personajes');
      setErrorBody(`Debes colocar a los ${n - 1} sospechosos y a la victima en el mapa antes de enviar tu respuesta.`);
      setShowError(true);
      return;
    }

    let ok = true;
    const wrongList: string[] = [];
    for (const [id, pos] of Object.entries(currentPuzzle.solution)) {
      const p = placed[id];
      if (!p || p.r !== pos[0] || p.c !== pos[1]) {
        ok = false;
        const s = currentPuzzle.suspects.find(x => x.id === id);
        wrongList.push(s ? s.name : id);
      }
    }
    const vp = placed['victim'];
    if (!vp || vp.r !== currentPuzzle.victimSolution[0] || vp.c !== currentPuzzle.victimSolution[1]) {
      ok = false;
      wrongList.push(currentPuzzle.victim.name);
    }

    if (!ok) {
      setErrorTitle('Algo no esta bien...');
      setErrorBody(`Los siguientes personajes no estan en la posicion correcta: ${wrongList.join(', ')}`);
      setShowError(true);
      return;
    }

    setGameOver(true);
    stopTimer();
    clearSavedState(currentPuzzle.id);
    setCompletedPuzzles(prev => {
      const next = new Set(prev);
      next.add(currentPuzzle.id);
      try { localStorage.setItem('murdoku_completed_v3', JSON.stringify([...next])); } catch {}
      return next;
    });
    const killer = currentPuzzle.suspects.find(s => s.id === currentPuzzle.killerId);
    setKillerName(killer ? killer.name : 'Desconocido');
    const m = Math.floor(elapsedSeconds / 60).toString().padStart(2, '0');
    const s = (elapsedSeconds % 60).toString().padStart(2, '0');
    setWinTime(`${m}:${s}`);

    // Trigger confetti
    const colors = ['#D2232A', '#4CAF50', '#E5A956', '#1565C0', '#6A1B9A', '#E65100', '#00838F', '#AD1457'];
    const pieces = Array.from({ length: 40 }, (_, i) => ({
      id: i,
      left: `${Math.random() * 100}%`,
      color: colors[i % colors.length],
      delay: Math.random() * 1.5,
      duration: 2 + Math.random() * 2,
    }));
    setConfettiPieces(pieces);

    // Typewriter effect
    setTypewriterText('');
    const fullText = 'Caso Resuelto';
    fullText.split('').forEach((ch, i) => {
      setTimeout(() => setTypewriterText(prev => prev + ch), 400 + i * 100);
    });

    setTimeout(() => setShowWin(true), 500);
  }, [currentPuzzle, gameOver, placed, elapsedSeconds, stopTimer]);

  const placedCount = Object.keys(placed).length;
  const totalToPlace = currentPuzzle ? currentPuzzle.gridSize : 0;
  const timerDisplay = `${Math.floor(elapsedSeconds / 60).toString().padStart(2, '0')}:${(elapsedSeconds % 60).toString().padStart(2, '0')}`;

  // ==================== LEVEL SELECT (LIGHT THEME) ====================
  if (screen === 'levels') {
    return (
      <div className="min-h-screen flex flex-col items-center p-4 md:p-6 overflow-y-auto"
        style={{ background: `linear-gradient(180deg, #FFFFFF 0%, #F5F5F5 100%)`, fontFamily: '"Inter", sans-serif' }}
      >
        {/* Editorial title - matching book style */}
        <div className="text-center mb-8 mt-4">
          <h1 className="poster-title text-5xl md:text-7xl font-black tracking-wider"
            style={{ color: LIGHT.text }}>
            MURDOKU
          </h1>
          <p className="text-sm mt-2" style={{ color: LIGHT.textMuted, fontFamily: '"Lora", serif', fontStyle: 'italic' }}>
            23 acertijos de lógica y asesinatos
          </p>
          <div className="w-48 h-0.5 mx-auto mt-3" style={{ background: `linear-gradient(90deg, transparent, ${LIGHT.accent}, transparent)` }} />
          <p className="text-xs mt-3" style={{ color: LIGHT.textMuted }}>
            Selecciona un caso para resolver
          </p>
          <p className="text-xs mt-1" style={{ color: LIGHT.textMuted, fontWeight: 600 }}>
            {completedPuzzles.size}/23 resueltos
          </p>
        </div>

        {/* Multiplayer Section */}
        <div className="w-full max-w-md mb-6">
          <button
            onClick={() => setShowMultiplayerLobby(!showMultiplayerLobby)}
            className="w-full p-3 rounded-xl font-bold transition-all flex items-center justify-center gap-2"
            style={{ 
              background: showMultiplayerLobby ? '#F5EFE6' : 'linear-gradient(145deg, #F5EFE6 0%, #E8DFD1 100%)', 
              border: `2px solid ${showMultiplayerLobby ? LIGHT.accent : '#D4C8B8'}`,
              color: LIGHT.accent
            }}
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
            </svg>
            Modo Cooperativo
          </button>
          
          {showMultiplayerLobby && (
            <div className="mt-3">
              <MultiplayerLobby 
                onStartGame={(puzzleIndex, isMP, roomCode) => {
                  setIsMultiplayer(isMP);
                  startPuzzle(puzzleIndex);
                }}
                puzzleList={puzzleList}
              />
            </div>
          )}
        </div>

        {/* Case Files - Each case is a file/envelope */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 w-full max-w-6xl">
          {puzzleList.map((p, i) => {
            const isCompleted = completedPuzzles.has(p.puzzleId);
            
            return (
              <div
                key={i}
                onClick={() => {
                  setIsMultiplayer(false);
                  startPuzzle(p.puzzleNumber);
                }}
                className="case-file relative cursor-pointer group"
              >
                {/* File/Envelope container */}
                <div 
                  className="relative overflow-hidden transition-all duration-200"
                  style={{
                    background: isCompleted
                      ? 'linear-gradient(145deg, #E8F5E9 0%, #C8E6C9 100%)'
                      : 'linear-gradient(145deg, #F5EFE6 0%, #E8DFD1 100%)',
                    borderRadius: 8,
                    boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
                    border: isCompleted 
                      ? `2px solid ${LIGHT.success}`
                      : '2px solid #D4C8B8',
                  }}
                >
                  {/* Completed checkmark */}
                  {isCompleted && (
                    <div 
                      className="absolute top-2 right-2 z-10 w-6 h-6 rounded-full flex items-center justify-center shadow-md"
                      style={{ background: LIGHT.success }}
                    >
                      <svg viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3" className="w-3 h-3">
                        <path d="M5 13l4 4L19 7" />
                      </svg>
                    </div>
                  )}

                  {/* Scene preview area (top flap of envelope) */}
                  <div 
                    className="relative overflow-hidden flex items-center justify-center"
                    style={{ 
                      height: 50, 
                      background: `${p.diffColor}15`,
                      borderBottom: '1px solid rgba(0,0,0,0.08)',
                    }}
                  >
                    {/* Difficulty badge */}
                    <span 
                      className="px-3 py-1 rounded text-[10px] font-bold uppercase tracking-wider"
                      style={{ 
                        background: `${p.diffColor}25`, 
                        color: p.diffColor,
                        border: `1px solid ${p.diffColor}30`,
                      }}
                    >
                      {p.difficulty}
                    </span>
                  </div>

                  {/* File content area */}
                  <div className="p-4">
                    {/* Case number */}
                    <div 
                      className="text-[11px] font-semibold uppercase tracking-widest mb-1"
                      style={{ color: p.diffColor, fontFamily: '"Oswald", sans-serif' }}
                    >
                      Caso {i + 1}
                    </div>
                    
                    {/* Case name */}
                    <div 
                      className="text-lg font-bold mb-2"
                      style={{ color: LIGHT.text, fontFamily: '"Lora", serif' }}
                    >
                      {p.name}
                    </div>
                    
                    {/* Grid size info */}
                    <div 
                      className="text-xs"
                      style={{ color: LIGHT.textMuted }}
                    >
                      Tablero {p.size}×{p.size} · {p.suspectCount} sospechosos
                    </div>

                    {/* "Click to reveal" prompt */}
                    {!isCompleted && (
                      <div 
                        className="mt-3 text-[10px] font-medium uppercase tracking-wide flex items-center gap-1"
                        style={{ color: LIGHT.textMuted }}
                      >
                        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                        </svg>
                        Clic para abrir
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // ==================== GAME SCREEN (LIGHT THEME - 35/65 LAYOUT) ====================
  if (!currentPuzzle) return null;
  const n = currentPuzzle.gridSize;
  const walls = getWalls(n, currentPuzzle.roomMap);

  // Room labels: compute center of each room zone in grid-pixel coordinates
  const roomLabelData: { key: string; label: string; cx: number; cy: number; }[] = [];
  for (const [letter, room] of Object.entries(currentPuzzle.rooms)) {
    if (!room.cells || room.cells.length === 0) continue;
    // Build a set of cells belonging to this room for fast lookup
    const cellSet = new Set(room.cells.map(([r, c]) => `${r}-${c}`));
    // Compute center of mass (average of cell centers) — better than bounding box for L-shapes
    let sumR = 0, sumC = 0;
    for (const [cr, cc] of room.cells) { sumR += cr; sumC += cc; }
    let avgR = sumR / room.cells.length;
    let avgC = sumC / room.cells.length;
    // Find the actual cell closest to center of mass that doesn't have block furniture
    let bestCell: [number, number] | null = null;
    let bestDist = Infinity;
    for (const [cr, cc] of room.cells) {
      const fi = currentPuzzle.furniture[`${cr}-${cc}`];
      const isBlk = fi ? (!OCCUPIABLE_FURNITURE.has(fi) && !DECORATIVE_FURNITURE.has(fi)) : false;
      if (isBlk) continue;
      const dist = Math.abs(cr + 0.5 - avgR) + Math.abs(cc + 0.5 - avgC);
      if (dist < bestDist) { bestDist = dist; bestCell = [cr, cc]; }
    }
    if (!bestCell) {
      // Fallback: use closest cell to center even with furniture
      for (const [cr, cc] of room.cells) {
        const dist = Math.abs(cr + 0.5 - avgR) + Math.abs(cc + 0.5 - avgC);
        if (dist < bestDist) { bestDist = dist; bestCell = [cr, cc]; }
      }
    }
    if (!bestCell) continue;
    // Position at center of the chosen cell
    let cx = (bestCell[1] + 0.5) * CELL_SIZE;
    let cy = (bestCell[0] + 0.5) * CELL_SIZE;
    // Nudge away from room edges: check if this cell is on the border of the room
    // If adjacent cells are NOT in the room, nudge toward the room interior
    const br = bestCell[0], bc = bestCell[1];
    const hasTop = cellSet.has(`${br - 1}-${bc}`);
    const hasBottom = cellSet.has(`${br + 1}-${bc}`);
    const hasLeft = cellSet.has(`${br}-${bc - 1}`);
    const hasRight = cellSet.has(`${br}-${bc + 1}`);
    const nudge = CELL_SIZE * 0.15; // nudge 15% of a cell
    if (!hasTop && hasBottom) cy += nudge;
    if (!hasBottom && hasTop) cy -= nudge;
    if (!hasLeft && hasRight) cx += nudge;
    if (!hasRight && hasLeft) cx -= nudge;
    roomLabelData.push({ key: letter, label: room.label, cx, cy });
  }

  const allCharacters = [...currentPuzzle.suspects, currentPuzzle.victim];

  return (
    <div className="h-screen flex flex-col overflow-hidden select-none"
      style={{ background: LIGHT.bg, fontFamily: '"Inter", sans-serif' }}
    >
      {/* HEADER - Light editorial style */}
      <div className="flex items-center justify-between px-2 md:px-4 py-1.5 md:py-2 shrink-0 z-10"
        style={{ background: LIGHT.surface, borderBottom: `2px solid ${LIGHT.border}`, boxShadow: '0 1px 4px rgba(0,0,0,0.06)' }}>
        <div className="flex items-center gap-2 md:gap-3">
          <div className="poster-title text-lg md:text-2xl font-black tracking-wider"
            style={{ color: LIGHT.text }}>
            MURDOKU
          </div>
          <div className="hidden md:block" style={{ width: 1, height: 20, background: LIGHT.border }} />
          <div className="hidden md:flex items-center gap-1.5 text-sm font-semibold" style={{ color: LIGHT.textMuted, fontFamily: '"Lora", serif' }}>
            {/* Magnifying glass icon */}
            <svg viewBox="0 0 24 24" fill="none" stroke={LIGHT.accent} strokeWidth="2.5" className="w-4 h-4"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/></svg>
            Caso {currentPuzzleIndex + 1}: <span style={{ color: LIGHT.text, fontWeight: 700 }}>{currentPuzzle.name}</span>
          </div>
        </div>
        {/* Timer + ES badge + Multiplayer */}
        <div className="flex items-center gap-1.5 md:gap-2">
          {/* Multiplayer indicator */}
          {isMultiplayer && <ConnectedPlayers />}
          {/* ES flag badge */}
          <span className="hidden sm:relative sm:flex items-center px-2 py-0.5 rounded-sm text-[10px] font-bold overflow-hidden"
            style={{ background: LIGHT.accent, color: '#FFF', letterSpacing: 1, height: 20 }}>
            <span style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 5, background: '#FFC400' }} />
            <span style={{ marginLeft: 6 }}>ES</span>
          </span>
          <div className="font-bold text-sm md:text-base px-2 md:px-3 py-0.5 md:py-1 rounded-lg min-w-[50px] md:min-w-[70px] text-center"
            style={{
              background: LIGHT.surfaceLight,
              border: `1.5px solid ${LIGHT.border}`,
              color: LIGHT.text,
              fontFamily: '"JetBrains Mono", monospace',
              fontSize: 'var(--timer-size, 14px)',
            }}>
            {timerDisplay}
          </div>
        </div>
      </div>

      {/* MAIN LAYOUT - Mobile: Tools TOP | Map CENTER | Characters BOTTOM */}
      {/* Desktop: 3 columns (Characters | Grid | Tools) */}
      <div className="flex-1 overflow-hidden min-h-0 flex flex-col md:flex-row">

        {/* ========== MOBILE: TOOLS AT TOP ========== */}
        <div className="md:hidden shrink-0 p-2 flex items-center justify-between gap-2 overflow-x-auto"
          style={{ background: LIGHT.surface, borderBottom: `2px solid ${LIGHT.border}` }}>

          {/* Tool buttons - Horizontal on mobile */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button onClick={() => setActiveTool('suspect')}
              className={`light-tool-btn ${activeTool === 'suspect' ? 'active' : ''} px-3 py-2 rounded-lg text-xs font-bold cursor-pointer flex items-center gap-1.5`}
              style={{ minWidth: 70 }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="w-4 h-4"><circle cx="12" cy="8" r="4"/><path d="M6 20v-1a6 6 0 0112 0v1"/></svg>
              <span className="hidden sm:inline">Colocar</span>
            </button>

            <button onClick={() => setActiveTool(prev => prev === 'x' ? 'suspect' : 'x')}
              className={`light-tool-btn ${activeTool === 'x' ? 'active' : ''} px-3 py-2 rounded-lg text-xs font-bold cursor-pointer flex items-center gap-1.5`}
              style={{ minWidth: 60 }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" className="w-4 h-4"><path d="M18 6L6 18M6 6l12 12"/></svg>
              <span className="hidden sm:inline">X</span>
            </button>

            <button onClick={() => setActiveTool(prev => prev === 'eraser' ? 'suspect' : 'eraser')}
              className={`light-tool-btn ${activeTool === 'eraser' ? 'active' : ''} px-3 py-2 rounded-lg text-xs font-bold cursor-pointer flex items-center gap-1.5`}
              style={{ minWidth: 60 }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="w-4 h-4"><path d="M20 20H7L3 16l9-9 8 8-4 4"/><path d="M18 13l-1.5-1.5"/></svg>
            </button>

            <button onClick={undo} disabled={history.length === 0}
              className="light-tool-btn px-3 py-2 rounded-lg text-xs font-bold cursor-pointer flex items-center gap-1.5 disabled:opacity-30 disabled:pointer-events-none">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="w-4 h-4"><path d="M3 10h13a4 4 0 010 8H9"/><path d="M7 6L3 10l4 4"/></svg>
            </button>
          </div>

          {/* Progress & Submit - Mobile */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="text-xs font-bold" style={{ color: LIGHT.text }}>{placedCount}/{totalToPlace}</div>
            <button onClick={() => setShowClues(true)}
              className="light-tool-btn px-2 py-2 rounded-lg text-xs font-bold cursor-pointer flex items-center gap-1"
              style={{ background: '#F5EFE6', border: `1px solid ${LIGHT.border}` }}>
              <svg viewBox="0 0 24 24" fill="none" stroke={LIGHT.warning} strokeWidth="2.5" className="w-4 h-4"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>
            </button>
            <button onClick={() => setShowHelp(true)}
              className="light-tool-btn px-2 py-2 rounded-lg text-xs font-bold cursor-pointer">
              ?
            </button>
            <button onClick={() => { stopTimer(); setScreen('levels'); }}
              className="light-tool-btn px-2 py-2 rounded-lg text-xs font-bold cursor-pointer flex items-center gap-1">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="w-4 h-4"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
            </button>
            <button onClick={submitAnswer}
              className="px-3 py-2 rounded-lg text-xs font-bold cursor-pointer"
              style={{ background: LIGHT.accent, color: '#FFF', fontSize: 11 }}>
              Enviar
            </button>
          </div>
        </div>

        {/* ========== LEFT PANEL - Characters (Desktop) ========== */}
        {/* On mobile: Characters are at the BOTTOM */}
        <div className="hidden md:flex w-[32%] min-w-[320px] max-w-[420px] shrink-0 overflow-y-auto p-3 custom-scrollbar flex-col"
          style={{ background: LIGHT.surface, borderRight: `2px solid ${LIGHT.border}` }}>

          <div className="text-[11px] font-semibold uppercase tracking-widest mb-2"
            style={{ color: LIGHT.textMuted, fontFamily: '"Oswald", sans-serif' }}>
            Sospechosos ({allCharacters.length})
          </div>

          {/* 2-column grid of suspects - Desktop */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            {allCharacters.map((char) => {
              const isVictim = char.id === 'victim';
              const isPlaced = !!placed[char.id];
              const isSelected = selectedId === char.id;
              const struck = clueStruck[char.id];
              const color = getCharColor(char.id);

              return (
                <div key={char.id} style={{ position: 'relative', opacity: isPlaced ? 0.5 : 1, pointerEvents: isPlaced || gameOver ? 'none' : 'auto' }}>
                  {/* POLAROID STYLE CARD - BIGGER */}
                  <button
                    className={`mrdHoverGlow ${isPlaced ? 'placed' : ''} ${isSelected ? 'animate-select-pulse' : ''}`}
                    onClick={() => {
                      setSelectedId(prev => prev === char.id ? null : char.id);
                      setActiveTool('suspect');
                    }}
                    style={{
                      width: '100%',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'stretch',
                      padding: '14px 14px 12px 14px',
                      minHeight: 240,
                      border: isSelected ? `3px solid ${color}` : '3px solid #FFFFFF',
                      background: '#FFFFFF',
                      borderRadius: 6,
                      cursor: 'pointer',
                      boxShadow: isSelected ? `0 0 0 3px ${color}40, 0 6px 16px rgba(0,0,0,0.2)` : '0 3px 8px rgba(0,0,0,0.12)',
                      outline: 'none',
                      transition: 'all 0.15s ease',
                      position: 'relative',
                    }}
                  >
                    {/* Portrait area - MUCH BIGGER to see faces clearly */}
                    <div style={{
                      width: '100%',
                      height: 170,
                      background: color,
                      borderRadius: 4,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      overflow: 'hidden',
                      position: 'relative',
                    }}>
                      <img
                        src={`${ASSETS}${char.portrait}`}
                        alt={char.name}
                        style={{
                          width: 180,
                          height: 180,
                          objectFit: 'contain',
                          transform: 'scale(1.5)',
                          filter: 'drop-shadow(0 4px 12px rgba(0,0,0,0.45))',
                        }}
                      />
                      {/* Placed checkmark */}
                      {isPlaced && (
                        <div style={{
                          position: 'absolute',
                          top: 4,
                          right: 4,
                          width: 22,
                          height: 22,
                          borderRadius: '50%',
                          background: LIGHT.success,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}>
                          <svg viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3" style={{width: 12, height: 12}}><path d="M5 13l4 4L19 7" /></svg>
                        </div>
                      )}
                      {/* Selected indicator */}
                      {isSelected && (
                        <div style={{
                          position: 'absolute',
                          top: 4,
                          left: 4,
                          width: 22,
                          height: 22,
                          borderRadius: '50%',
                          background: color,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}>
                          <svg viewBox="0 0 24 24" fill="white" style={{width: 12, height: 12}}><path d="M12 2L15.09 8.26L22 9.27L17 14.14L18.18 21.02L12 17.77L5.82 21.02L7 14.14L2 9.27L8.91 8.26L12 2Z"/></svg>
                        </div>
                      )}
                    </div>
                    {/* Name in script/italic below */}
                    <div style={{
                      textAlign: 'center',
                      marginTop: 8,
                      fontFamily: '"Brush Script MT", "Lora", cursive',
                      fontStyle: 'italic',
                      fontSize: 17,
                      fontWeight: 600,
                      color: LIGHT.text,
                    }}>
                      {char.name}
                    </div>
                    {/* Victim badge */}
                    {isVictim && (
                      <div style={{
                        fontSize: 8,
                        fontWeight: 800,
                        color: LIGHT.victim,
                        textTransform: 'uppercase',
                        letterSpacing: 1,
                        textAlign: 'center',
                        marginTop: 2,
                      }}>Victima</div>
                    )}
                  </button>
                  {/* Clue box - clickable - MÁS GRANDE */}
                  <div
                    onClick={(e) => {
                      e.stopPropagation();
                      setClueStruck(prev => ({ ...prev, [char.id]: !prev[char.id] }));
                    }}
                    style={{
                      marginTop: 8,
                      padding: '10px 12px',
                      border: `2px solid ${struck ? LIGHT.border : `${color}60`}`,
                      borderRadius: 8,
                      background: struck ? LIGHT.surfaceLight : '#FFFCFA',
                      fontSize: 12,
                      fontWeight: 500,
                      lineHeight: 1.5,
                      cursor: 'pointer',
                      color: struck ? LIGHT.textMuted : LIGHT.text,
                      textDecoration: struck ? 'line-through' : 'none',
                      textDecorationColor: struck ? LIGHT.textMuted : undefined,
                      fontFamily: '"Lora", serif',
                      minHeight: 48,
                    }}
                  >
                    {char.clue}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* CENTER PANEL - Grid */}
        <div className="flex-1 flex items-center justify-center p-1 md:p-4 min-w-0"
          style={{ background: '#F5F5F5', overflow: 'clip' }}>
          <div
            ref={gridOuterRef}
            className="relative"
            style={{
              margin: '0px',
              padding: GRID_PADDING,
              background: LIGHT.borderDark,
              boxShadow: `0 4px 16px rgba(0,0,0,0.10)`,
              overflow: 'visible',
            }}
          >
            {/* Grid cells + Wall canvas overlay + Room labels (layered) */}
            <div
              className="murdoku-grid"
              style={{
                position: 'relative',
                width: n * CELL_SIZE,
                height: n * CELL_SIZE,
              }}
            >
              {Array.from({ length: n * n }, (_, idx) => {
                const r = Math.floor(idx / n);
                const c = idx % n;
                const cell = board[r]?.[c];
                const furnitureItem = currentPuzzle.furniture[`${r}-${c}`];
                const isDecorative = false; // Garabatos removed
                const isBlockFurniture = furnitureItem ? (!OCCUPIABLE_FURNITURE.has(furnitureItem) && !isDecorative) : false;
                const roomLetter = currentPuzzle.roomMap[r]?.[c];
                const room = roomLetter ? currentPuzzle.rooms[roomLetter] : null;
                const floorClass = room ? getFloorClass(room.floorType) : '';
                const occupant = cell?.occupant;
                const xMark = cell?.xMark;
                const notes = cell?.notes || [];
                const isHighlighted = !!(selectedId && !occupant && !xMark && canPlace(selectedId, r, c, board));
                const isCurrentHold = holdCell === idx;

                return (
                  <div
                    key={idx}
                    className={`murdoku-cell ${floorClass || 'floor-default'} ${isBlockFurniture ? 'cursor-not-allowed cell-blocked' : 'cursor-pointer'}`}
                    style={{
                      position: 'absolute',
                      left: c * CELL_SIZE - 0.25,
                      top: r * CELL_SIZE - 0.25,
                      width: CELL_SIZE + 0.5,
                      height: CELL_SIZE + 0.5,
                      overflow: 'visible',
                      boxSizing: 'border-box',
                      zIndex: Z.CELL_BASE,
                    }}
                    onPointerDown={(e) => handlePointerDown(r, c, e)}
                    onPointerUp={handlePointerUp}
                    onPointerLeave={handlePointerLeave}
                    onContextMenu={(e) => e.preventDefault()}
                  >
                  {/* Inner scaler — scales all cell content uniformly with --cell-scale */}
                  <div style={{
                    width: CELL_SIZE,
                    height: CELL_SIZE,
                    transform: 'scale(var(--cell-scale, 1))',
                    transformOrigin: 'top left',
                    position: 'relative',
                    overflow: 'visible',
                  }}>
                    {/* Highlight for valid placement */}
                    {isHighlighted && (
                      <div style={{
                        position: 'absolute', inset: 0,
                        background: 'rgba(0,0,0,0.06)',
                        border: '1.5px solid rgba(0,0,0,0.25)',
                        borderRadius: 2,
                        zIndex: Z.HOVER,
                        pointerEvents: 'none',
                      }} />
                    )}

                    {/* Block furniture indicator - subtle corner marks + diagonal lines via CSS */}
                    {isBlockFurniture && (
                      <div className="cell-blocked-overlay" style={{
                        position: 'absolute', inset: 0,
                        pointerEvents: 'none',
                        zIndex: Z.CARPET,
                      }} />
                    )}

                    {/* Furniture icon - ALL FULLY OPAQUE */}
                    {furnitureItem && !isDecorative && (
                      <div style={{
                        position: 'absolute',
                        left: isBlockFurniture ? -0.5 : -3,
                        top: isBlockFurniture ? -0.5 : -3,
                        width: isBlockFurniture ? CELL_SIZE + 1 : CELL_SIZE + 6,
                        height: isBlockFurniture ? CELL_SIZE + 1 : CELL_SIZE + 6,
                        pointerEvents: 'none',
                        zIndex: Z.FURNITURE,
                        opacity: 1,
                        filter: 'none',
                      }}>
                        <img src={`${ASSETS}${furnitureItem}`} alt="" style={{
                          width: '100%',
                          height: '100%',
                          objectFit: 'contain',
                          opacity: 1,
                          display: 'block',
                          transform: 'scale(1.8)',
                        }} />
                      </div>
                    )}

                    {/* X mark */}
                    {xMark && (
                      <div className="animate-x-wave"
                        style={{
                          position: 'absolute',
                          inset: 0,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          zIndex: Z.OBJECT,
                          pointerEvents: 'none',
                        }}>
                        <svg viewBox="0 0 24 24" fill="none" stroke="#1A1614" strokeWidth="3" strokeLinecap="round"
                          style={{ width: CELL_SIZE * X_SIZE_RATIO, height: CELL_SIZE * X_SIZE_RATIO, opacity: 0.65 }}>
                          <path d="M18 6L6 18M6 6l12 12" />
                        </svg>
                      </div>
                    )}

                    {/* Notes */}
                    {!occupant && !xMark && notes.length > 0 && (
                      <div style={{
                        position: 'absolute',
                        inset: 0,
                        display: 'grid',
                        gridTemplateColumns: 'repeat(3, 1fr)',
                        gridTemplateRows: 'repeat(3, 1fr)',
                        zIndex: Z.NOTE,
                        pointerEvents: 'none',
                      }}>
                        {Array.from({ length: 9 }, (_, ni) => {
                          const noteId = notes[ni];
                          if (!noteId) return <div key={ni} />;
                          const noteColor = getCharColor(noteId);
                          return (
                            <div key={ni} className="grid-note-letter" style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontSize: NOTE_FONT_SIZE,
                              fontWeight: 700,
                              color: noteColor,
                              fontFamily: '"Bebas Neue", sans-serif',
                            }}>
                              {getCharSymbol(noteId)}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Occupant - PORTRAIT with colored border - BIGGER */}
                    {occupant && (
                      <div className="animate-portrait-slide"
                        style={{
                          position: 'absolute',
                          inset: -2,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          zIndex: Z.BIG_LETTER,
                          pointerEvents: 'none',
                        }}>
                        <div style={{
                          width: CELL_SIZE * 0.95,
                          height: CELL_SIZE * 0.95,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          overflow: 'hidden',
                        }}>
                          <img 
                            src={`${ASSETS}${getCharPortrait(occupant)}`}
                            alt={getCharName(occupant)}
                            style={{
                              width: '140%',
                              height: '140%',
                              objectFit: 'contain',
                              transform: 'scale(1.3)',
                            }}
                          />
                        </div>
                      </div>
                    )}

                    {/* Hold progress ring */}
                    {isCurrentHold && holdVisible && (
                      <svg style={{
                        position: 'absolute',
                        inset: 0,
                        width: '100%',
                        height: '100%',
                        zIndex: Z.HOLD_RING,
                        pointerEvents: 'none',
                      }}>
                        <circle
                          cx={CELL_SIZE / 2}
                          cy={CELL_SIZE / 2}
                          r={CELL_SIZE / 2 - 4}
                          fill="none"
                          stroke="#1A1614"
                          strokeWidth="3"
                          strokeDasharray={`${Math.PI * (CELL_SIZE - 8)}`}
                          strokeDashoffset={Math.PI * (CELL_SIZE - 8) * (1 - holdProgress)}
                          strokeLinecap="round"
                          style={{ transform: 'rotate(-90deg)', transformOrigin: 'center' }}
                        />
                      </svg>
                    )}
                  </div>{/* end inner scaler */}

                  </div>
                );
              })}

              {/* Wall canvas overlay — ABOVE cells (zIndex 4), BELOW labels (zIndex 12) */}
              <canvas
                ref={wallCanvasRef}
                style={{
                  position: 'absolute',
                  left: 0,
                  top: 0,
                  width: n * CELL_SIZE,
                  height: n * CELL_SIZE,
                  pointerEvents: 'none',
                  zIndex: Z.WALLS,
                }}
              />

              {/* Room labels overlay — WHITE PILL with BLACK BORDER, UPPERCASE BOLD */}
              {roomLabelData.map(({ key, label, cx, cy }) => {
                const baseFontSize = 9;
                const fontSize = label.length > 6 ? Math.max(6, baseFontSize * 6 / label.length) : baseFontSize;
                return (
                  <div
                    key={`label-${key}`}
                    className="room-label-pos grid-note-letter"
                    data-cx={cx}
                    data-cy={cy}
                    style={{
                      position: 'absolute',
                      left: cx,
                      top: cy,
                      transform: 'translate(-50%, -50%)',
                      zIndex: Z.HOVER + 2,
                      pointerEvents: 'none',
                    }}
                  >
                    <div style={{
                      background: '#FFFFFF',
                      border: '2px solid #000000',
                      borderRadius: 999,  // Pill shape
                      padding: '3px 10px',
                      fontSize,
                      fontWeight: 900,
                      color: '#000000',
                      fontFamily: '"Inter", "Oswald", sans-serif',
                      textTransform: 'uppercase',
                      letterSpacing: 1,
                      whiteSpace: 'nowrap',
                      lineHeight: 1.2,
                      boxShadow: '0 2px 6px rgba(0,0,0,0.2)',
                    }}>
                      {label}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* RIGHT PANEL - Tools (Desktop only) */}
        <div className="hidden md:flex w-[18%] min-w-[160px] max-w-[220px] shrink-0 overflow-y-auto p-4 flex-col gap-3 custom-scrollbar"
          style={{ background: LIGHT.surface, borderLeft: `2px solid ${LIGHT.border}` }}>

          <div className="text-[10px] font-semibold uppercase tracking-widest mb-1"
            style={{ color: LIGHT.textMuted, fontFamily: '"Oswald", sans-serif' }}>
            Herramientas
          </div>

          {/* Tool buttons */}
          <div className="flex flex-col gap-2">
            <button onClick={() => setActiveTool('suspect')}
              className={`light-tool-btn ${activeTool === 'suspect' ? 'active' : ''} w-full px-3 py-2.5 rounded-lg text-xs font-bold cursor-pointer flex items-center justify-center gap-2`}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="w-4 h-4"><circle cx="12" cy="8" r="4"/><path d="M6 20v-1a6 6 0 0112 0v1"/></svg>
              Colocar
            </button>

            <button onClick={() => setActiveTool(prev => prev === 'x' ? 'suspect' : 'x')}
              className={`light-tool-btn ${activeTool === 'x' ? 'active' : ''} w-full px-3 py-2.5 rounded-lg text-xs font-bold cursor-pointer flex items-center justify-center gap-2`}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" className="w-4 h-4"><path d="M18 6L6 18M6 6l12 12"/></svg>
              Marcar X
            </button>

            <button onClick={() => setActiveTool(prev => prev === 'eraser' ? 'suspect' : 'eraser')}
              className={`light-tool-btn ${activeTool === 'eraser' ? 'active' : ''} w-full px-3 py-2.5 rounded-lg text-xs font-bold cursor-pointer flex items-center justify-center gap-2`}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="w-4 h-4"><path d="M20 20H7L3 16l9-9 8 8-4 4"/><path d="M18 13l-1.5-1.5"/></svg>
              Borrar
            </button>

            <button onClick={undo} disabled={history.length === 0}
              className="light-tool-btn w-full px-3 py-2.5 rounded-lg text-xs font-bold cursor-pointer flex items-center justify-center gap-2 disabled:opacity-30 disabled:pointer-events-none">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="w-4 h-4"><path d="M3 10h13a4 4 0 010 8H9"/><path d="M7 6L3 10l4 4"/></svg>
              Deshacer
            </button>
          </div>

          {/* Divider */}
          <div style={{ height: 1, background: LIGHT.border, margin: '8px 0' }} />

          {/* Action buttons */}
          <button onClick={wipeAll}
            className="light-tool-btn w-full px-3 py-2 rounded-lg text-xs font-bold cursor-pointer"
            style={{ color: LIGHT.danger, borderColor: `${LIGHT.danger}40` }}>
            Borrar TODO
          </button>

          {/* Progress */}
          <div style={{ marginTop: 8 }}>
            <div className="text-[10px] font-semibold" style={{ color: LIGHT.textMuted }}>Progreso</div>
            <div className="text-sm font-bold" style={{ color: LIGHT.text }}>{placedCount}/{totalToPlace}</div>
            <div className="w-full h-2.5 rounded-full mt-2 overflow-hidden" style={{ background: LIGHT.surfaceLight, border: `1px solid ${LIGHT.border}` }}>
              <div className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${totalToPlace ? Math.round(placedCount / totalToPlace * 100) : 0}%`,
                  background: placedCount === totalToPlace
                    ? `linear-gradient(90deg, ${LIGHT.success}, #66BB6A)`
                    : `linear-gradient(90deg, #333, #555)`,
                }} />
            </div>
          </div>

          {/* Submit button */}
          <button onClick={submitAnswer}
            className="w-full px-4 py-3 rounded-lg text-sm font-bold cursor-pointer transition-all mt-auto"
            style={{ 
              background: LIGHT.accent, 
              color: '#FFF', 
              border: `2px solid ${LIGHT.accent}`, 
              boxShadow: `0 4px 12px rgba(210,35,42,0.3)`,
              fontSize: 14,
            }}>
            Enviar Respuesta
          </button>

          {/* Help & Back */}
          <div className="flex gap-2">
            <button onClick={() => setShowHelp(true)}
              className="light-tool-btn flex-1 px-2 py-2 rounded-lg text-[10px] font-bold cursor-pointer">
              Ayuda
            </button>
            <button onClick={() => { stopTimer(); setScreen('levels'); }}
              className="light-tool-btn flex-1 px-2 py-2 rounded-lg text-[10px] font-bold cursor-pointer">
              Volver
            </button>
          </div>
        </div>

        {/* ========== MOBILE: CHARACTERS AT BOTTOM ========== */}
        {/* Horizontal scrollable carousel for mobile */}
        <div className="md:hidden shrink-0 overflow-x-auto overflow-y-hidden p-2 flex gap-2"
          style={{ background: LIGHT.surface, borderTop: `2px solid ${LIGHT.border}`, maxHeight: 140 }}>
          {allCharacters.map((char) => {
            const isVictim = char.id === 'victim';
            const isPlaced = !!placed[char.id];
            const isSelected = selectedId === char.id;
            const color = getCharColor(char.id);

            return (
              <div key={char.id} style={{ position: 'relative', opacity: isPlaced ? 0.4 : 1, pointerEvents: isPlaced || gameOver ? 'none' : 'auto' }}>
                {/* Compact character card for mobile */}
                <button
                  className={`mrdHoverGlow ${isPlaced ? 'placed' : ''} ${isSelected ? 'animate-select-pulse' : ''}`}
                  onClick={() => {
                    setSelectedId(prev => prev === char.id ? null : char.id);
                    setActiveTool('suspect');
                  }}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    padding: '8px',
                    width: 85,
                    minWidth: 85,
                    border: isSelected ? `2px solid ${color}` : '2px solid #FFFFFF',
                    background: '#FFFFFF',
                    borderRadius: 8,
                    cursor: 'pointer',
                    boxShadow: isSelected ? `0 0 0 2px ${color}40, 0 4px 12px rgba(0,0,0,0.15)` : '0 2px 6px rgba(0,0,0,0.1)',
                    outline: 'none',
                    transition: 'all 0.15s ease',
                    position: 'relative',
                  }}
                >
                  {/* Portrait */}
                  <div style={{
                    width: 60,
                    height: 60,
                    background: color,
                    borderRadius: 6,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    overflow: 'hidden',
                    position: 'relative',
                  }}>
                    <img
                      src={`${ASSETS}${char.portrait}`}
                      alt={char.name}
                      style={{
                        width: 70,
                        height: 70,
                        objectFit: 'contain',
                        transform: 'scale(1.3)',
                        filter: 'drop-shadow(0 2px 6px rgba(0,0,0,0.3))',
                      }}
                    />
                    {/* Placed checkmark */}
                    {isPlaced && (
                      <div style={{
                        position: 'absolute',
                        top: 2,
                        right: 2,
                        width: 16,
                        height: 16,
                        borderRadius: '50%',
                        background: LIGHT.success,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}>
                        <svg viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3" style={{width: 10, height: 10}}><path d="M5 13l4 4L19 7" /></svg>
                      </div>
                    )}
                    {/* Selected star */}
                    {isSelected && (
                      <div style={{
                        position: 'absolute',
                        top: 2,
                        left: 2,
                        width: 16,
                        height: 16,
                        borderRadius: '50%',
                        background: color,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}>
                        <svg viewBox="0 0 24 24" fill="white" style={{width: 8, height: 8}}><path d="M12 2L15.09 8.26L22 9.27L17 14.14L18.18 21.02L12 17.77L5.82 21.02L7 14.14L2 9.27L8.91 8.26L12 2Z"/></svg>
                      </div>
                    )}
                  </div>
                  {/* Name */}
                  <div style={{
                    textAlign: 'center',
                    marginTop: 4,
                    fontSize: 10,
                    fontWeight: 600,
                    color: LIGHT.text,
                    maxWidth: 75,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}>
                    {char.name}
                  </div>
                  {/* Victim badge */}
                  {isVictim && (
                    <div style={{
                      fontSize: 7,
                      fontWeight: 700,
                      color: LIGHT.victim,
                      textTransform: 'uppercase',
                      letterSpacing: 0.5,
                    }}>Victima</div>
                  )}
                </button>
              </div>
            );
          })}
          {/* Extra padding at the end */}
          <div style={{ minWidth: 16 }} />
        </div>
      </div>

      {/* ==================== MODALS ==================== */}

      {/* Help Modal */}
      {showHelp && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 animate-modal-overlay" style={{ background: 'rgba(0,0,0,0.4)', backdropFilter: 'blur(4px)', WebkitBackdropFilter: 'blur(4px)' }} onClick={() => setShowHelp(false)}>
          <div className="animate-modal-content rounded-xl p-6 max-w-md w-full shadow-2xl" style={{ background: LIGHT.surface, border: `2px solid ${LIGHT.border}` }} onClick={e => e.stopPropagation()}>
            <h2 className="text-xl font-bold mb-3" style={{ color: LIGHT.text, fontFamily: '"Oswald", sans-serif' }}>Como Jugar</h2>
            <div className="space-y-2 text-sm" style={{ color: LIGHT.text, fontFamily: '"Lora", serif', lineHeight: 1.7 }}>
              <p><strong style={{ color: LIGHT.accent }}>Objetivo:</strong> El asesino estaba solo con la victima (en la misma zona). Usa las pistas para descubrir quien estaba donde.</p>
              <p><strong style={{ color: LIGHT.accent }}>Clic corto:</strong> Coloca una nota (letra inicial)</p>
              <p><strong style={{ color: LIGHT.accent }}>Clic largo:</strong> Coloca personaje definitivamente</p>
              <p><strong style={{ color: LIGHT.accent }}>Clic derecho:</strong> Marca X (eliminacion)</p>
              <p><strong style={{ color: LIGHT.accent }}>Regla:</strong> Un personaje por fila y por columna</p>
              <p><strong style={{ color: LIGHT.accent }}>Auto-X:</strong> Al colocar un personaje, se marcan X automaticamente</p>
              <p><strong style={{ color: LIGHT.accent }}>Ctrl+Z:</strong> Deshacer</p>
            </div>
            <button onClick={() => setShowHelp(false)}
              className="mt-4 px-4 py-2 rounded-lg text-sm font-bold cursor-pointer"
              style={{ background: LIGHT.accent, color: '#FFF' }}>
              Entendido
            </button>
          </div>
        </div>
      )}

      {/* Clues Modal - Mobile friendly */}
      {showClues && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 animate-modal-overlay" style={{ background: 'rgba(0,0,0,0.4)', backdropFilter: 'blur(4px)', WebkitBackdropFilter: 'blur(4px)' }} onClick={() => setShowClues(false)}>
          <div className="animate-modal-content rounded-xl p-4 max-w-md w-full max-h-[80vh] overflow-y-auto shadow-2xl" style={{ background: LIGHT.surface, border: `2px solid ${LIGHT.border}` }} onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold" style={{ color: LIGHT.text, fontFamily: '"Oswald", sans-serif' }}>Pistas</h2>
              <button onClick={() => setShowClues(false)} className="p-1 rounded hover:bg-gray-100">
                <svg viewBox="0 0 24 24" fill="none" stroke={LIGHT.textMuted} strokeWidth="2" className="w-5 h-5"><path d="M6 18L18 6M6 6l12 12"/></svg>
              </button>
            </div>
            <div className="space-y-3">
              {allCharacters.map((char) => {
                const struck = clueStruck[char.id];
                const color = getCharColor(char.id);
                const isVictim = char.id === 'victim';
                return (
                  <div key={char.id}
                    onClick={() => setClueStruck(prev => ({ ...prev, [char.id]: !prev[char.id] }))}
                    style={{
                      padding: '12px',
                      border: `2px solid ${struck ? LIGHT.border : `${color}60`}`,
                      borderRadius: 8,
                      background: struck ? LIGHT.surfaceLight : '#FFFCFA',
                      cursor: 'pointer',
                    }}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <div style={{
                        width: 24, height: 24, borderRadius: '50%', background: color,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontSize: 12, fontWeight: 'bold', color: '#FFF'
                      }}>
                        {char.name.charAt(0).toUpperCase()}
                      </div>
                      <span style={{ fontWeight: 600, color: LIGHT.text, textDecoration: struck ? 'line-through' : 'none' }}>
                        {char.name}
                      </span>
                      {isVictim && (
                        <span style={{ fontSize: 10, color: LIGHT.victim, textTransform: 'uppercase', letterSpacing: 0.5 }}>Victima</span>
                      )}
                    </div>
                    <div style={{
                      fontSize: 13,
                      lineHeight: 1.5,
                      color: struck ? LIGHT.textMuted : LIGHT.text,
                      textDecoration: struck ? 'line-through' : 'none',
                      fontFamily: '"Lora", serif',
                    }}>
                      {char.clue}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Win Modal */}
      {showWin && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 animate-modal-overlay" style={{ background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)' }}>
          {/* Confetti */}
          <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none' }}>
            {confettiPieces.map(p => (
              <div
                key={p.id}
                className="confetti-piece"
                style={{
                  left: p.left,
                  top: -10,
                  background: p.color,
                  animationDelay: `${p.delay}s`,
                  animationDuration: `${p.duration}s`,
                }}
              />
            ))}
          </div>

          <div className="animate-modal-content rounded-xl p-6 max-w-sm w-full text-center shadow-2xl relative" style={{ background: LIGHT.surface, border: `2px solid ${LIGHT.accent}` }}>
            {/* Killer initial circle with red glow */}
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 12 }}>
              <div className="animate-killer-glow" style={{
                width: 80, height: 80, borderRadius: '50%',
                border: `3px solid ${LIGHT.accent}`,
                background: `${LIGHT.accent}15`,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                {currentPuzzle && (() => {
                  const killer = currentPuzzle.suspects.find(s => s.id === currentPuzzle.killerId);
                  const killerSym = killer ? killer.name.charAt(0).toUpperCase() : '?';
                  return (
                    <span style={{ fontWeight: 900, color: LIGHT.accent, fontSize: 36, fontFamily: '"Bebas Neue", sans-serif' }}>{killerSym}</span>
                  );
                })()}
              </div>
            </div>

            {/* Typewriter "Caso Resuelto" */}
            <div style={{
              fontFamily: '"Bebas Neue", sans-serif',
              fontSize: 28,
              color: LIGHT.accent,
              letterSpacing: 3,
              minHeight: 34,
            }}>
              {typewriterText}
            </div>

            <div className="text-xs mt-2" style={{ color: LIGHT.textMuted }}>El asesino es</div>
            <div className="text-2xl font-bold mt-1" style={{ color: LIGHT.text, fontFamily: '"Lora", serif' }}>{killerName}</div>

            {/* Case statistics */}
            <div className="flex items-center justify-center gap-4 mt-3" style={{ fontSize: 12, color: LIGHT.textMuted }}>
              <span>Caso {currentPuzzleIndex + 1}</span>
              <span style={{ color: LIGHT.accent }}>•</span>
              <span>{currentPuzzle ? currentPuzzle.difficulty.charAt(0).toUpperCase() + currentPuzzle.difficulty.slice(1) : ''}</span>
              <span style={{ color: LIGHT.accent }}>•</span>
              <span>Tiempo: {winTime}</span>
            </div>

            <div className="flex gap-2 mt-4 justify-center">
              <button onClick={() => { setShowWin(false); setConfettiPieces([]); const nextPuzzle = currentPuzzleIndex + 1; if (nextPuzzle < PUZZLE_CONFIGS.length) startPuzzle(nextPuzzle); else { stopTimer(); setScreen('levels'); } }}
                className="px-4 py-2 rounded-lg text-sm font-bold cursor-pointer"
                style={{ background: LIGHT.accent, color: '#FFF' }}>
                Siguiente Caso
              </button>
              <button onClick={() => { setShowWin(false); setConfettiPieces([]); stopTimer(); setScreen('levels'); }}
                className="light-tool-btn px-4 py-2 rounded-lg text-sm font-bold cursor-pointer">
                Volver
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Error Modal */}
      {showError && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 animate-modal-overlay" style={{ background: 'rgba(0,0,0,0.4)', backdropFilter: 'blur(4px)', WebkitBackdropFilter: 'blur(4px)' }} onClick={() => setShowError(false)}>
          <div className="animate-modal-content rounded-xl p-6 max-w-sm w-full shadow-2xl" style={{ background: LIGHT.surface, border: `2px solid ${LIGHT.danger}` }} onClick={e => e.stopPropagation()}>
            <div className="text-lg font-bold mb-2" style={{ color: LIGHT.danger, fontFamily: '"Oswald", sans-serif' }}>{errorTitle}</div>
            <div className="text-sm" style={{ color: LIGHT.text, fontFamily: '"Lora", serif' }}>{errorBody}</div>
            <button onClick={() => setShowError(false)}
              className="mt-4 px-4 py-2 rounded-lg text-sm font-bold cursor-pointer"
              style={{ background: LIGHT.danger, color: '#FFF' }}>
              Cerrar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function getCaseNameForSize(size: number): string {
  const names: Record<number, string> = {
    6: 'Tu primer caso',
    7: 'Alquiler vacacional',
    8: 'El desayuno ingles',
    9: 'Cuatro ventanas',
    10: 'Noche de poker',
    11: 'El invitado sorpresa',
    12: 'Doble problema',
    13: 'La herencia',
    14: 'El testigo mudo',
    15: 'Cena mortal',
    16: 'El ultimo sospechoso',
  };
  return names[size] || `Caso ${size - 5}`;
}
