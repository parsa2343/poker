export type Transfer = { from: string; to: string; amount: number };
export type PlayerInput = { name: string; buyIn: number; final: number };

export type SaveGamePayload = {
  date: string; // YYYY-MM-DD
  players: PlayerInput[];
  settlements: Transfer[];
};