// Murdoku Game Types
// Phase 4: 6 Atomic Clue Patterns + Killer in same zone as victim

export interface Suspect {
  id: string;
  name: string;
  portrait: string;
  clue: string; // Atomic clue text following one of the 6 patterns
  clueType: AtomicCluePattern; // Which of the 6 patterns this clue uses
}

export interface Victim {
  id: string;
  name: string;
  portrait: string;
  clue: string; // Victim's clue
  clueType: AtomicCluePattern;
}

export interface RoomInfo {
  label: string;
  color: string;
  floorType: string; // garden, kitchen, bedroom, office, wood, bathroom, library, cellar, chapel, etc.
  cells: [number, number][]; // All cells belonging to this room
}

export interface PuzzleDefinition {
  id: string;
  name: string;
  difficulty: 'easy' | 'medium' | 'hard' | 'expert' | 'master';
  theme: string;
  gridSize: number;
  suspects: Suspect[];
  victim: Victim;
  roomMap: string[][]; // gridSize x gridSize, letters for rooms
  rooms: Record<string, RoomInfo>;
  furniture: Record<string, string>; // "r-c" -> furniture SVG name
  solution: Record<string, [number, number]>; // suspectId -> [row, col]
  victimSolution: [number, number]; // Where victim goes in solution
  killerId: string; // The suspect who is in the SAME ZONE as the victim (not necessarily adjacent)
}

export interface CellState {
  occupant: string | null; // suspectId or victimId
  xMark: boolean;
  autoXSource: string | null; // which suspect/victim caused the auto-X
  notes: Set<string>; // initials of suspects
  isFurniture: boolean;
  furnitureOccupiable: boolean;
  roomLetter: string;
}

/**
 * The 6 Atomic Clue Patterns (INQUEBRANTABLES):
 *
 * 1. COORDINATE  — Subject + state verb + in the Nth column/row
 *    "Marta: Ella estaba en la 2ª columna."
 *
 * 2. RELATIVE_VECTOR — Subject A + verb + one row/column + cardinal direction + of Subject B
 *    "Alfredo: Él estaba una fila al norte de Iván."
 *
 * 3. ENVIRONMENTAL — Subject + verb + next to/in + article + map object
 *    "Noelia: Ella estaba al lado de un árbol."
 *
 * 4. NEGATION — Subject + was not + in/next to/state
 *    "Jaime: Él no estaba en el agua."
 *
 * 5. ACCOMPANIMENT — Subject + was alone | alone with + Subject B | with a visitor
 *    "Hernán: Él estaba solo." / "Karina: Ella estaba sola con Marta."
 *
 * 6. POSTURE — Subject + was seated/standing + on a + furniture
 *    "Gerardo: Él estaba sentado en una silla."
 *
 * Rule: Each clue can have MAXIMUM 2 variables from this list.
 * Rule: The killer is in the SAME ZONE as the victim (not necessarily adjacent).
 */
export type AtomicCluePattern =
  | 'coordinate'        // Patrón 1: Geometric/Matrix Coordinates
  | 'relative_vector'   // Patrón 2: Relative Vector (Orientation)
  | 'environmental'     // Patrón 3: Environmental Element (Props)
  | 'negation'          // Patrón 4: Negation Restriction
  | 'accompaniment'     // Patrón 5: Accompaniment/Solitude
  | 'posture'           // Patrón 6: Action/Posture
  | 'victim_remaining'; // Special: victim clue (last remaining position)

// Legacy compatibility - kept for parsing if needed
export type ClueType =
  | AtomicCluePattern
  | 'beside_object'
  | 'beside_person'
  | 'cardinal_west_of'
  | 'cardinal_east_of'
  | 'cardinal_north_of'
  | 'cardinal_south_of'
  | 'alone_in_zone'
  | 'alone_with_person'
  | 'in_zone'
  | 'in_column'
  | 'in_row'
  | 'not_in_zone'
  | 'beside_object_or_object';

export interface ParsedClue {
  type: ClueType;
  params: Record<string, string>;
  raw: string;
}

/** Puzzle config for the 23 predefined puzzles */
export interface PuzzleConfig {
  gridSize: number;
  difficulty: PuzzleDefinition['difficulty'];
  name: string;
  puzzleIndex: number; // Seed variation within same grid size
}
