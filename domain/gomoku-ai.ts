import { at, boardSize, coordinates, directions, gomokuMoveLimit, opposite } from './gomoku.ts'
import type { Cell, GomokuGame, GomokuLevel, Stone } from './gomoku.ts'

type Options = { random?: () => number; cancelled?: () => boolean }
type Candidate = { index: number; score: number; takes: boolean; blocks: boolean }
const winValue = 10_000_000
const pause = () => new Promise<void>(resolve => setTimeout(resolve, 0))

function candidateCells(board: readonly Cell[]) {
	const nearby = new Set<number>()
	let occupied = false
	for (let i = 0; i < board.length; i++) {
		if (!board[i]) continue
		occupied = true
		const [row, column] = coordinates(i)
		for (let dr = -2; dr <= 2; dr++) {
			for (let dc = -2; dc <= 2; dc++) {
				const index = at(row + dr, column + dc)
				if (index >= 0 && board[index] === 0) nearby.add(index)
			}
		}
	}
	const middle = Math.floor(boardSize / 2)
	return occupied ? nearby : new Set([at(middle, middle)])
}

function shape(board: readonly Cell[], index: number, stone: Stone, advanced: boolean) {
	const [row, column] = coordinates(index)
	let score = 0
	let threats = 0
	for (const [dr, dc] of directions) {
		const cell = (step: number) => board[at(row + step * dr, column + step * dc)]
		let first = -1
		let last = 1
		while (cell(first) === stone) first--
		while (cell(last) === stone) last++
		const length = last - first - 1
		if (length >= 5) return winValue
		const open = Number(cell(first) === 0) + Number(cell(last) === 0)
		score += open * length ** 3
		if (!advanced) continue

		// Count distinct gaps that would complete a five through this intersection.
		let gaps = 0
		for (let start = -4; start <= 0; start++) {
			let gap = -1
			let count = 0
			for (let offset = start; offset < start + 5; offset++) {
				const value = offset === 0 ? stone : cell(offset)
				if (value === stone) count++
				else if (value === 0) gap = offset + 4
			}
			if (count === 4 && gap >= 0) gaps |= 1 << gap
		}
		if (gaps) {
			score += (gaps & (gaps - 1)) ? 4_000 : 850
			threats++
		} else if (length === 3 && open === 2 && (cell(first - 1) === 0 || cell(last + 1) === 0)) {
			score += 230
			threats++
		}
	}
	return score + Math.max(0, threats - 1) * 1_100
}

export async function chooseGomokuMove(
	game: GomokuGame, level: GomokuLevel, { random = Math.random, cancelled = () => false }: Options = {}
): Promise<number | null> {
	const remainingMoves = gomokuMoveLimit - game.moves
	if (cancelled() || game.result || remainingMoves <= 0 || game.mode !== 'solo' || game.turn !== 2) return null
	const board = game.board.slice()
	const advanced = level === 'medium' || level === 'hard'
	const hard = level === 'hard'
	const deadline = Date.now() + (hard ? 250 : 120)
	const nodeLimit = hard ? 4_000 : 800
	let nodes = 0
	let work = 0
	let sliceStart = Date.now()

	function yieldIfNeeded() {
		if (++work < 64 && Date.now() - sliceStart < 8) return
		return pause().then(() => { work = 0; sliceStart = Date.now() })
	}

	async function rank(stone: Stone, root = false) {
		const ranked: Candidate[] = []
		for (const index of candidateCells(board)) {
			const pending = yieldIfNeeded()
			if (pending) await pending
			if (cancelled() || (!root && Date.now() >= deadline)) return null
			const attack = shape(board, index, stone, advanced)
			const defense = shape(board, index, opposite(stone), advanced)
			const [row, column] = coordinates(index)
			const center = 14 - Math.abs(row - 7) - Math.abs(column - 7)
			const score = attack + defense * (hard ? 0.9 : 0.7) + center
			ranked.push({ index, score, takes: attack === winValue, blocks: defense === winValue })
		}
		ranked.sort((a, b) => b.score - a.score || a.index - b.index)
		return ranked
	}

	const root = await rank(2, true)
	if (!root?.length || cancelled()) return null
	const immediate = root.find(move => move.takes)
	if (immediate) return immediate.index
	if (level === 'beginner') {
		// Discount a winning threat so the entry level does not always defend it.
		const top = root.map(move => ({
			...move, score: move.blocks ? move.score - winValue * 0.7 + 60 : move.score
		})).sort((a, b) => b.score - a.score || a.index - b.index).slice(0, 5)
		return top[Math.floor(random() * top.length)]?.index ?? top[0].index
	}

	function shortlist(ranked: Candidate[], width: number) {
		const wins = ranked.filter(move => move.takes)
		if (wins.length) return wins
		const blocks = ranked.filter(move => move.blocks)
		return blocks.length ? blocks : ranked.slice(0, width)
	}

	const candidates = shortlist(root, hard ? 10 : 8)
	let best = candidates[0].index
	if (!advanced || candidates.length === 1) return best

	async function search(
		stone: Stone, depth: number, remaining: number, balance: number, alpha: number, beta: number
	): Promise<number | null> {
		const pending = yieldIfNeeded()
		if (pending) await pending
		if (cancelled() || ++nodes > nodeLimit || Date.now() >= deadline) return null
		if (remaining === 0) return 0
		if (depth === 0) return balance
		const ranked = await rank(stone)
		if (!ranked) return null
		if (!ranked.length) return 0
		if (ranked.some(move => move.takes)) return stone === 2 ? winValue + depth : -winValue - depth

		const maximizing = stone === 2
		let value = maximizing ? -Infinity : Infinity
		for (const move of shortlist(ranked, hard ? 6 : 5)) {
			board[move.index] = stone
			const next = await search(
				opposite(stone), depth - 1, remaining - 1, balance + (maximizing ? move.score : -move.score), alpha, beta
			)
			board[move.index] = 0
			if (next === null) return null
			if (maximizing) {
				value = Math.max(value, next)
				alpha = Math.max(alpha, value)
			} else {
				value = Math.min(value, next)
				beta = Math.min(beta, value)
			}
			if (alpha >= beta) break
		}
		return value
	}

	for (let depth = 2; depth <= Math.min(remainingMoves, hard ? 4 : 2); depth++) {
		let score = -Infinity
		let pick = best
		const ordered = candidates.slice().sort((a, b) => Number(b.index === best) - Number(a.index === best))
		for (const move of ordered) {
			board[move.index] = 2
			const value = await search(1, depth - 1, remainingMoves - 1, move.score, score, Infinity)
			board[move.index] = 0
			if (value === null) return cancelled() ? null : best
			if (value > score) {
				score = value
				pick = move.index
			}
		}
		best = pick
	}
	return cancelled() ? null : best
}
