import easy from '../data/puzzles/easy.json'
import medium from '../data/puzzles/medium.json'
import hard from '../data/puzzles/hard.json'
import { buildBeginnerBank } from './sudoku'
import type { Level, Puzzle } from './sudoku'

const beginner = buildBeginnerBank(easy)
export const banks: Record<Level, Puzzle[]> = { beginner, easy, medium, hard }
const byId = new Map(Object.values(banks).flat().map(puzzle => [puzzle.id, puzzle]))
export const findPuzzle = (id: string) => byId.get(id)
