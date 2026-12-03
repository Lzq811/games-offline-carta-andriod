export const levels = ['beginner', 'easy', 'medium', 'hard'] as const
export type Level = typeof levels[number]
export type Puzzle = { id: string; givens: string; solution: string }
export type Move = { index: number; value: number }
export type Game = { id: string; values: number[]; undo: Move[]; elapsedMs: number; mistakes: number; hintsUsed: number }
export type Progress = { version: 4; active: Game | null; completed: Record<Level, string[]>; points: number }

export const labels: Record<Level, string> = { beginner: '入门级', easy: '初级', medium: '中级', hard: '高级' }
export const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9]
export const initialPoints = 200
export const clearReward = 5
export const mistakeCost = 1
export const maxMistakes = 3
const cells = Array.from({ length: 81 }, (_, i) => i)
export const row = (i: number) => Math.floor(i / 9)
export const col = (i: number) => i % 9
export const box = (i: number) => Math.floor(i / 27) * 3 + Math.floor(col(i) / 3)
export const related = (a: number, b: number) => row(a) === row(b) || col(a) === col(b) || box(a) === box(b)

export function buildBeginnerBank(easy: Puzzle[]): Puzzle[] {
	return easy.map(({ id, givens, solution }, index) => {
		const clues = [...givens]
		let holes = clues.filter(digit => digit === '0').length
		// Walk all cells in a fixed order without concentrating the added clues at the top.
		for (let step = 0; step < cells.length && holes > 26; step++) {
			const i = (index + step * 37) % cells.length
			if (clues[i] !== '0') continue
			clues[i] = solution[i]
			holes--
		}
		return { id: id.replace(/^easy-/, 'beginner-'), givens: clues.join(''), solution }
	})
}

export function newGame(puzzle: Puzzle): Game {
	return { id: puzzle.id, values: [...puzzle.givens].map(Number), undo: [], elapsedMs: 0, mistakes: 0, hintsUsed: 0 }
}

export function newProgress(): Progress {
	return { version: 4, active: null, completed: { beginner: [], easy: [], medium: [], hard: [] }, points: initialPoints }
}

export function unlockRequirement(level: Level, completed: Progress['completed']) {
	const previous = levels[levels.indexOf(level) - 1]
	if (!previous) return null
	const remaining = 20 - completed[previous].length
	return remaining > 0 ? { previous, remaining } : null
}

export function nextPuzzle(bank: Puzzle[], completed: string[], previous?: string) {
	return bank.find(puzzle => !completed.includes(puzzle.id)) ??
		bank[(bank.findIndex(puzzle => puzzle.id === previous) + 1) % bank.length]
}

export function complete(progress: Progress, level: Level, id: string) {
	const game = progress.active
	if (game?.id === id && needsReplay(game)) return null
	if (!progress.completed[level].includes(id)) progress.completed[level].push(id)
	if (!game || game.id !== id) return null
	const deducted = game.mistakes * mistakeCost
	const earned = clearReward - deducted
	progress.points += earned
	progress.active = null
	return { deducted, earned }
}

export function edit(game: Game, puzzle: Puzzle, index: number, digit: number) {
	if (!Number.isInteger(index) || index < 0 || index >= 81 || puzzle.givens[index] !== '0' ||
		!Number.isInteger(digit) || digit < 0 || digit > 9) return false
	const value = game.values[index]
	if (digit === value) return false
	game.undo.push({ index, value })
	if (game.undo.length > 50) game.undo.shift()
	game.values[index] = digit
	if (digit && digit !== Number(puzzle.solution[index])) game.mistakes++
	return true
}

export const needsReplay = (game: Game) => game.mistakes > maxMistakes
export const hintCost = (hintsUsed: number) => hintsUsed === 0 ? 5 : hintsUsed === 1 ? 10 : 20

export function playDigit(progress: Progress, puzzle: Puzzle, index: number, digit: number) {
	const game = progress.active
	if (!game || game.id !== puzzle.id || needsReplay(game)) return false
	return edit(game, puzzle, index, digit)
}

export function hintTarget(game: Game, puzzle: Puzzle, selected: number) {
	const canFill = (i: number) => puzzle.givens[i] === '0' && game.values[i] !== Number(puzzle.solution[i])
	return canFill(selected) ? selected : cells.findIndex(canFill)
}

export function applyHint(progress: Progress, puzzle: Puzzle, selected: number) {
	const game = progress.active
	if (!game || game.id !== puzzle.id || needsReplay(game)) return null
	const cost = hintCost(game.hintsUsed)
	if (progress.points < cost) return null
	const index = hintTarget(game, puzzle, selected)
	if (index < 0 || !edit(game, puzzle, index, Number(puzzle.solution[index]))) return null
	progress.points -= cost
	game.hintsUsed++
	return index
}

export function undo(game: Game) {
	const move = game.undo.pop()
	if (!move) return null
	game.values[move.index] = move.value
	return move.index
}

export function wrongCells(values: number[], puzzle: Puzzle) {
	return new Set(cells.filter(i => values[i] && values[i] !== Number(puzzle.solution[i])))
}

export function remainingDigits(values: number[], puzzle: Puzzle) {
	const remaining = digits.map(() => 9)
	for (const i of cells) {
		const digit = values[i]
		if (digit && digit === Number(puzzle.solution[i])) remaining[digit - 1]--
	}
	return remaining
}

export const isSolved = (game: Game, puzzle: Puzzle) => game.values.join('') === puzzle.solution

export function formatTime(ms: number, exact = false) {
	const seconds = Math.floor(ms / 1000)
	const minutes = Math.floor(seconds / 60)
	return exact ? `${minutes} 分 ${seconds % 60} 秒` : `${minutes} 分钟`
}

export function readProgress(value: unknown, hasPuzzle: (id: string) => Puzzle | undefined): Progress | null {
	const int = (n: unknown, max: number) => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 && n <= max
	const record = (item: unknown): item is Record<string, unknown> => !!item && typeof item === 'object' && !Array.isArray(item)
	if (!record(value) || (value.version !== 1 && value.version !== 2 && value.version !== 3 && value.version !== 4) ||
		!record(value.completed)) return null
	const progress = newProgress()
	const hasPoints = value.version >= 3
	if (hasPoints) {
		if (typeof value.points !== 'number' || !Number.isSafeInteger(value.points)) return null
		progress.points = value.points + (value.version === 3 ? initialPoints : 0)
		if (!Number.isSafeInteger(progress.points)) return null
	}
	for (const level of levels) {
		const ids = value.completed[level]
		if (level === 'beginner' && ids === undefined) continue
		if (!Array.isArray(ids) || ids.length > 500 || new Set(ids).size !== ids.length ||
			ids.some(id => typeof id !== 'string' || !id.startsWith(`${level}-`) || !hasPuzzle(id))) return null
		progress.completed[level] = [...ids]
	}
	const active = value.active
	if (active === null) return progress
	if (!record(active) || typeof active.id !== 'string') return null
	const puzzle = hasPuzzle(active.id)
	const { values, undo: moves, elapsedMs, mistakes, hintsUsed } = active
	if (!puzzle || !Array.isArray(values) || values.length !== 81 ||
		!Array.isArray(moves) || moves.length > 50 || !int(elapsedMs, Number.MAX_SAFE_INTEGER) ||
		(value.version !== 1 && !int(mistakes, Number.MAX_SAFE_INTEGER)) ||
		(hasPoints && !int(hintsUsed, Number.MAX_SAFE_INTEGER))) return null
	if (!cells.every(i => int(values[i], 9) &&
		(puzzle.givens[i] === '0' || values[i] === Number(puzzle.givens[i])))) return null
	const replay = [...values]
	const undo: Move[] = []
	// Walk backwards to remove legacy note-only moves without dropping number edits.
	for (let i = moves.length - 1; i >= 0; i--) {
		const move = moves[i]
		if (!record(move) || !int(move.index, 80) || !int(move.value, 9)) return null
		const index = Number(move.index)
		const digit = Number(move.value)
		if (puzzle.givens[index] !== '0') return null
		if (replay[index] !== digit) undo.push({ index, value: digit })
		replay[index] = digit
	}
	progress.active = {
		id: active.id, values: [...values], undo: undo.reverse(), elapsedMs: Number(elapsedMs),
		mistakes: value.version === 1 ? wrongCells(values, puzzle).size : Number(mistakes),
		hintsUsed: hasPoints ? Number(hintsUsed) : 0
	}
	return progress
}
