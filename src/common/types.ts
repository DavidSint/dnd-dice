export interface Roll {
  id: string;
  value: number;
  d: number;
}
export interface SavedRoll {
  id: string;
  name: string;
  mod: number;
  dice: number[];
}
export interface PlannedDie {
  d: number;
  count: number;
}
export interface ReceivedRoll {
  game: string;
  name: string;
  roll: Roll[];
  mod: number;
  total: number;
}
