import { isHan } from './idiom-generator.ts'
import { clearReward, hintCost } from './sudoku.ts'
import type { Puzzle } from './idiom-generator.ts'
import type { Progress } from './sudoku.ts'

export type IdiomGame = {
	stage: number
	puzzle: Puzzle
	placed: (number | null)[]
	hinted: number[]
	hintsUsed: number
	selected: number
	status: 'playing' | 'cleared'
}

export type IdiomAction = { type: 'select'; cell: number } | { type: 'place'; tile: number } |
	{ type: 'clear' } | { type: 'hint'; cost: number }

export function newIdiom(stage: number, puzzle: Puzzle): IdiomGame {
	return {
		stage, puzzle, placed: puzzle.cells.map(() => null), hinted: [], hintsUsed: 0,
		selected: puzzle.cells.findIndex(cell => !cell.fixed), status: 'playing'
	}
}

export function valueAt(game: IdiomGame, index: number) {
	const cell = game.puzzle.cells[index]
	if (!cell) return ''
	const tile = game.placed[index]
	return cell.fixed ? cell.answer : tile === null ? '' : game.puzzle.tiles[tile]
}

export function wrongAt(game: IdiomGame, index: number) {
	const value = valueAt(game, index)
	return !!value && value !== game.puzzle.cells[index].answer
}

export function canEdit(game: IdiomGame, index: number) {
	return game.status === 'playing' && !!game.puzzle.cells[index] &&
		!game.puzzle.cells[index].fixed && !game.hinted.includes(index)
}

const solved = (game: IdiomGame) => game.puzzle.cells.every((cell, i) => valueAt(game, i) === cell.answer)

export function hintTarget(game: IdiomGame) {
	const unfinished = (i: number) => canEdit(game, i) && valueAt(game, i) !== game.puzzle.cells[i].answer
	return unfinished(game.selected) ? game.selected : game.puzzle.cells.findIndex((_, i) => unfinished(i))
}

function nextBlank(game: IdiomGame, target: number) {
	const { cells, cols, words } = game.puzzle
	const position = (i: number) => cells[i].row * cols + cells[i].col
	const blanks = cells.map((_, i) => i)
		.filter(i => game.placed[i] === null && canEdit(game, i))
		.sort((a, b) => position(a) - position(b))
	const current = new Set(words.filter(word => word.cells.includes(target)).flatMap(word => word.cells))
	const inCurrent = blanks.filter(i => current.has(i))
	if (inCurrent.length) return inCurrent.find(i => position(i) > position(target)) ?? inCurrent[0]

	const related = new Set(words.filter(word => word.cells.some(i => current.has(i))).flatMap(word => word.cells))
	return blanks.find(i => related.has(i)) ?? blanks[0] ?? target
}

export function playIdiom(game: IdiomGame, action: IdiomAction, points: number) {
	if (game.status !== 'playing') return null
	const next: IdiomGame = { ...game, placed: [...game.placed] }
	if (action.type === 'select') {
		if (!game.puzzle.cells[action.cell] || game.selected === action.cell) return null
		next.selected = action.cell
	} else if (action.type === 'hint') {
		const target = hintTarget(game)
		const cost = hintCost(game.hintsUsed)
		if (target < 0 || points < cost || cost !== action.cost) return null
		const answer = game.puzzle.cells[target].answer
		const tiles = game.puzzle.tiles
		let found = tiles.findIndex((char, tile) => char === answer && !game.placed.includes(tile))
		if (found < 0) {
			const donor = game.placed.findIndex((tile, cell) =>
				tile !== null && tiles[tile] === answer && wrongAt(game, cell))
			if (donor < 0) return null
			found = game.placed[donor]!
			next.placed[donor] = null
		}
		next.placed[target] = found
		next.hinted = [...game.hinted, target]
		next.hintsUsed++
		next.selected = nextBlank(next, target)
		points -= cost
	} else {
		const target = game.selected
		if (!canEdit(game, target)) return null
		if (action.type === 'clear') {
			if (game.placed[target] === null) return null
			next.placed[target] = null
		} else {
			if (!game.puzzle.tiles[action.tile] || game.placed.includes(action.tile)) return null
			next.placed[target] = action.tile
			if (!wrongAt(next, target)) next.selected = nextBlank(next, target)
		}
	}
	if (solved(next)) {
		next.status = 'cleared'
		points += clearReward
	}
	return { game: next, points }
}

const record = (value: unknown): value is Record<string, unknown> =>
	!!value && typeof value === 'object' && !Array.isArray(value)
const integer = (value: unknown, min: number, max: number): value is number =>
	typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max

export function isPuzzle(puzzle: unknown): puzzle is Puzzle {
	if (!record(puzzle)) return false
	const { version, rows, cols, cells, words, tiles } = puzzle
	if (version !== 1 && version !== 2) return false
	const modern = version === 2
	if (!integer(rows, 4, modern ? 12 : 9) || !integer(cols, 4, modern ? 12 : 9) ||
		!Array.isArray(cells) || cells.length < 4 || cells.length > (modern ? 48 : 32) ||
		!Array.isArray(words) || words.length < 4 || words.length > (modern ? 12 : 8) ||
		!Array.isArray(tiles) || !tiles.length || tiles.length > (modern ? 36 : 22) || !tiles.every(isHan)) return false

	const positions = new Set<number>()
	const blanks: string[] = []
	for (const cell of cells) {
		if (!record(cell) || !integer(cell.row, 0, rows - 1) || !integer(cell.col, 0, cols - 1) ||
			!isHan(cell.answer) || typeof cell.fixed !== 'boolean') return false
		const position = cell.row * cols + cell.col
		if (positions.has(position)) return false
		positions.add(position)
		if (!cell.fixed) blanks.push(cell.answer)
	}
	if ([...tiles].sort().join('') !== blanks.sort().join('')) return false
	const seenWords = new Set<string>()
	const covered = new Set<number>()
	for (const word of words) {
		if (!record(word) || typeof word.word !== 'string' || seenWords.has(word.word) ||
			typeof word.definition !== 'string' || !word.definition.trim() ||
			(modern && [word.pinyin, word.derivation, word.example].some(field => typeof field !== 'string')) ||
			!Array.isArray(word.cells) || word.cells.length !== 4 || !word.cells.every(i => integer(i, 0, cells.length - 1)) ||
			word.cells.map(i => cells[i].answer).join('') !== word.word ||
			word.cells.every(i => cells[i].fixed) || word.cells.every(i => !cells[i].fixed)) return false
		const [first, second] = word.cells.map(i => cells[i])
		const horizontal = first.row === second.row
		if (!word.cells.every((id, i) => cells[id].row === first.row + (horizontal ? 0 : i) &&
			cells[id].col === first.col + (horizontal ? i : 0))) return false
		seenWords.add(word.word)
		for (const id of word.cells) covered.add(id)
	}
	return covered.size === cells.length
}

export function readIdiom(value: unknown): IdiomGame | null {
	if (!record(value)) return null
	const { stage, puzzle, placed, hinted, hintsUsed, selected, status } = value
	if (!integer(stage, 1, Number.MAX_SAFE_INTEGER) || !isPuzzle(puzzle) ||
		!Array.isArray(placed) || placed.length !== puzzle.cells.length ||
		!Array.isArray(hinted) || !integer(hintsUsed, 0, puzzle.tiles.length) || hintsUsed !== hinted.length ||
		!integer(selected, 0, puzzle.cells.length - 1) || (status !== 'playing' && status !== 'cleared')) return null

	const used = new Set<number>()
	for (const [i, tile] of placed.entries()) {
		if (tile === null) continue
		if (!integer(tile, 0, puzzle.tiles.length - 1) || puzzle.cells[i].fixed || used.has(tile)) return null
		used.add(tile)
	}
	const game: IdiomGame = { stage, puzzle, placed, hinted, hintsUsed, selected, status }
	if (new Set(hinted).size !== hinted.length || !hinted.every(i =>
		integer(i, 0, puzzle.cells.length - 1) && !puzzle.cells[i].fixed && placed[i] !== null && !wrongAt(game, i))) return null
	return solved(game) === (status === 'cleared') ? game : null
}

export function savedIdiom(snapshot: unknown) {
	const raw = record(snapshot) ? snapshot.idiom : undefined
	const game = readIdiom(raw)
	return { raw, game, damaged: raw !== undefined && !game }
}

export function sharedSnapshot(progress: Progress, raw: unknown) {
	return JSON.parse(JSON.stringify(raw === undefined ? progress : { ...progress, idiom: raw }))
}

export function writeIdiomSnapshot(
	progress: Progress, game: IdiomGame, points: number, write: (snapshot: ReturnType<typeof sharedSnapshot>) => void
) {
	if (!readIdiom(game) || !Number.isSafeInteger(points)) return false
	try {
		write(sharedSnapshot({ ...progress, points }, game))
		return true
	} catch {
		return false
	}
}
