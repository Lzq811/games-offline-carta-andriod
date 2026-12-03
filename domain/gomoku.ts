export const boardSize = 15
export const boardCells = boardSize * boardSize
export const stonesPerPlayer = 80
export const gomokuMoveLimit = stonesPerPlayer * 2
export const gomokuWinPoints = 5
export const gomokuLevels = ['beginner', 'easy', 'medium', 'hard'] as const
export type GomokuLevel = typeof gomokuLevels[number]
export const gomokuLabels: Record<GomokuLevel, string> = {
	beginner: '入门级', easy: '初级', medium: '中级', hard: '高级'
}

export type Stone = 1 | 2
export type Cell = 0 | Stone
export type GomokuMode = { mode: 'solo'; level: GomokuLevel } | { mode: 'duo' }
export type GomokuResult = { winner: Stone; line: number[] } | { winner: null }
export type GomokuGame = GomokuMode & {
	board: Cell[]
	turn: Stone
	last: number | null
	moves: number
	result: GomokuResult | null
}

export const directions = [[0, 1], [1, 0], [1, 1], [1, -1]] as const
export const opposite = (stone: Stone): Stone => stone === 1 ? 2 : 1
export const coordinates = (index: number) => [Math.floor(index / boardSize), index % boardSize] as const

export function at(row: number, column: number) {
	return row >= 0 && row < boardSize && column >= 0 && column < boardSize
		? row * boardSize + column : -1
}

export function parseGomokuMode(mode: unknown, level: unknown): GomokuMode | null {
	if (mode === 'duo' && level === undefined) return { mode }
	if (mode === 'solo' && gomokuLevels.some(item => item === level)) {
		return { mode, level: level as GomokuLevel }
	}
	return null
}

export function newGomoku(mode: GomokuMode): GomokuGame {
	return { ...mode, board: Array<Cell>(boardCells).fill(0), turn: 1, last: null, moves: 0, result: null }
}

export function winningLine(board: readonly Cell[], index: number, stone: Stone) {
	const [row, column] = coordinates(index)
	const winning = new Set<number>()
	for (const [dr, dc] of directions) {
		const line = [index]
		for (const sign of [-1, 1]) {
			for (let step = 1; ; step++) {
				const next = at(row + sign * step * dr, column + sign * step * dc)
				if (next < 0 || board[next] !== stone) break
				line.push(next)
			}
		}
		if (line.length >= 5) line.forEach(cell => winning.add(cell))
	}
	return [...winning]
}

export function playGomokuMove(game: GomokuGame, index: number) {
	if (game.result || game.moves >= gomokuMoveLimit ||
		!Number.isInteger(index) || index < 0 || index >= boardCells || game.board[index] !== 0) {
		return null
	}
	const board = game.board.slice()
	const stone = game.turn
	board[index] = stone
	const moves = game.moves + 1
	const line = winningLine(board, index, stone)
	const result: GomokuResult | null = line.length ? { winner: stone, line }
		: moves === gomokuMoveLimit ? { winner: null } : null
	const next: GomokuGame = { ...game, board, turn: opposite(stone), last: index, moves, result }
	return { next, earned: game.mode === 'solo' && result?.winner === 1 ? gomokuWinPoints : 0 }
}
