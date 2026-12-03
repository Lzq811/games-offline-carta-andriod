export type Entry = { word: string; definition: string; derivation?: string; example?: string; pinyin?: string }
export type Cell = { row: number; col: number; answer: string; fixed: boolean }
export type Word = Entry & { cells: number[] }
export type Puzzle = { version: number; rows: number; cols: number; cells: Cell[]; words: Word[]; tiles: string[] }
export type WordIndex = Record<string, number[][]>
export type Bank = { version: number; index: WordIndex; fallback: Puzzle[] }

export const generatorVersion = 1
export const isHan = (value: unknown): value is string => typeof value === 'string' && /^[\u3400-\u9fff]$/.test(value)
export const wordCount = (stage: number) => Math.min(8, 4 + Math.floor((stage - 1) / 8))
export const blankRate = (stage: number) => Math.min(70, 44 + stage) / 100

export function createIndex(entries: Entry[]): WordIndex {
	const index: WordIndex = {}
	for (const [id, entry] of entries.entries()) {
		for (let pos = 0; pos < 4; pos++) (index[entry.word[pos]] ??= []).push([id, pos])
	}
	return index
}

function randomFor(stage: number, salt: number) {
	let state = generatorVersion ^ salt
	for (const digit of String(stage)) state = Math.imul(state ^ digit.charCodeAt(0), 16777619)
	return (size: number) => {
		state = (state + 0x6d2b79f5) | 0
		let value = Math.imul(state ^ (state >>> 15), state | 1)
		value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
		return ((value ^ (value >>> 14)) >>> 0) % size
	}
}

type Random = ReturnType<typeof randomFor>
function shuffled<T>(items: T[], random: Random) {
	const result = [...items]
	for (let i = result.length - 1; i > 0; i--) {
		const j = random(i + 1)
		;[result[i], result[j]] = [result[j], result[i]]
	}
	return result
}

type Placement = { id: number; start: number; step: number }
type Square = { char: string; directions: number }
const stride = 25
const positions = ({ start, step }: Placement) => [start, start + step, start + 2 * step, start + 3 * step]

function candidates<T>(list: T[], random: Random, limit: number) {
	const swaps = new Map<number, number>()
	const result: T[] = []
	for (let i = 0; i < Math.min(limit, list.length); i++) {
		const j = i + random(list.length - i)
		result.push(list[swaps.get(j) ?? j])
		swaps.set(j, swaps.get(i) ?? i)
	}
	return result
}

function buildLayout(entries: Entry[], index: WordIndex, count: number, random: Random, span: number): Puzzle | null {
	const grid = new Map<number, Square>()
	const words: Placement[] = []
	const used = new Set<number>()
	let top = 12
	let bottom = 12
	let left = 12
	let right = 12

	function place(candidate: Placement) {
		const { id, start, step } = candidate
		const other = step === 1 ? stride : 1
		const mask = step === 1 ? 1 : 2
		const chars = entries[id].word
		const slots = positions(candidate)
		const end = slots[3]
		if (start < 0 || end >= stride * stride ||
			(step === 1 && Math.floor(start / stride) !== Math.floor(end / stride))) return false
		const nextTop = Math.min(top, Math.floor(start / stride))
		const nextBottom = Math.max(bottom, Math.floor(end / stride))
		const nextLeft = Math.min(left, start % stride)
		const nextRight = Math.max(right, end % stride)
		if (nextBottom - nextTop >= span || nextRight - nextLeft >= span ||
			grid.has(start - step) || grid.has(end + step)) return false
		for (const [i, slot] of slots.entries()) {
			const existing = grid.get(slot)
			if (existing ? existing.char !== chars[i] || (existing.directions & mask) :
				grid.has(slot - other) || grid.has(slot + other)) return false
		}
		for (const [i, slot] of slots.entries()) {
			grid.set(slot, { char: chars[i], directions: (grid.get(slot)?.directions ?? 0) | mask })
		}
		top = nextTop
		bottom = nextBottom
		left = nextLeft
		right = nextRight
		words.push(candidate)
		used.add(id)
		return true
	}

	place({ id: random(entries.length), start: stride * 12 + 12, step: random(2) ? 1 : stride })
	while (words.length < count) {
		const open = shuffled([...grid.entries()].filter(([, square]) => square.directions !== 3), random)
		let placed = false
		for (const [slot, square] of open) {
			const step = square.directions === 1 ? stride : 1
			const matches = span === 9 ? shuffled(index[square.char], random).slice(0, 48) :
				candidates(index[square.char], random, 48)
			for (const [id, offset] of matches) {
				if (!used.has(id) && place({ id, start: slot - offset * step, step })) {
					placed = true
					break
				}
			}
			if (placed) break
		}
		if (!placed) return null
	}
	const keys = [...grid.keys()].sort((a, b) => a - b)
	const cells = keys.map(key => ({
		row: Math.floor(key / stride) - top, col: key % stride - left, answer: grid.get(key)!.char, fixed: true
	}))
	const published = words.map(word => ({
		...entries[word.id], cells: positions(word).map(key => keys.indexOf(key))
	})).sort((a, b) => a.cells[0] - b.cells[0] || a.cells[1] - b.cells[1])
	return { version: generatorVersion, rows: bottom - top + 1, cols: right - left + 1, cells, words: published, tiles: [] }
}

const tally = (chars: string[]) => {
	const counts = new Map<string, number>()
	for (const char of chars) counts.set(char, (counts.get(char) ?? 0) + 1)
	return counts
}

// A distinct spelling for any slot is a different solution, not a permutation of identical tiles.
export function countSolutions(puzzle: Puzzle, entries: Entry[], index: WordIndex, budget = 4000): number | null {
	const chars = puzzle.cells.map(cell => cell.fixed ? cell.answer : '')
	const available = tally(puzzle.tiles)
	const domains = puzzle.words.map(word => {
		const anchors = word.cells.flatMap((cell, pos) => chars[cell] ? [{ char: chars[cell], pos }] : [])
		if (!anchors.length) return []
		const first = anchors[0]
		return (index[first.char] ?? []).filter(([, pos]) => pos === first.pos)
			.map(([id]) => entries[id].word)
			.filter(text => anchors.every(anchor => text[anchor.pos] === anchor.char))
			.filter(text => [...tally(word.cells.flatMap((cell, pos) => chars[cell] ? [] : [text[pos]]))]
				.every(([char, count]) => (available.get(char) ?? 0) >= count))
	})
	const used = new Set<string>()
	let found = 0
	function search(open: number[]) {
		if (--budget < 0 || found >= 2) return
		if (!open.length) {
			found++
			return
		}
		let slot = open[0]
		let best: string[] | undefined
		for (const i of open) {
			const matching = domains[i].filter(text => !used.has(text) &&
				puzzle.words[i].cells.every((cell, pos) => !chars[cell] || chars[cell] === text[pos]))
			if (!matching.length) return
			if (!best || matching.length < best.length) {
				slot = i
				best = matching
			}
		}
		const fresh = puzzle.words[slot].cells.flatMap((cell, pos) => chars[cell] ? [] : [{ cell, pos }])
		for (const text of best ?? []) {
			const cost = tally(fresh.map(({ pos }) => text[pos]))
			if ([...cost].some(([char, count]) => (available.get(char) ?? 0) < count)) continue
			for (const [char, count] of cost) available.set(char, available.get(char)! - count)
			for (const { cell, pos } of fresh) chars[cell] = text[pos]
			used.add(text)
			search(open.filter(i => i !== slot))
			used.delete(text)
			for (const { cell } of fresh) chars[cell] = ''
			for (const [char, count] of cost) available.set(char, available.get(char)! + count)
			if (found >= 2 || budget < 0) break
		}
	}
	search(puzzle.words.map((_, i) => i))
	return budget < 0 ? null : found
}

export function tryPuzzle(stage: number, entries: Entry[], index: WordIndex, salt = 0,
	spec?: { count: number }): Puzzle | null {
	const random = randomFor(stage, salt)
	for (let attempt = 0; attempt < 10; attempt++) {
		const puzzle = buildLayout(entries, index, spec?.count ?? wordCount(stage), random, spec ? 12 : 9)
		if (!puzzle) continue
		const minimum = Math.round(puzzle.cells.length * blankRate(stage))
		const rate = spec && stage >= 33 ? 0.7 + 0.2 * Math.min(1, (stage - 33) / 400) : blankRate(stage)
		const target = Math.min(spec ? 36 : 22, Math.round(puzzle.cells.length * rate))
		const remaining = puzzle.cells.map((_, i) => i)
		const memberships = puzzle.cells.map((_, i) => puzzle.words.filter(word => word.cells.includes(i)))
		for (const cell of shuffled(remaining, random)) {
			if (puzzle.tiles.length === target) break
			if (memberships[cell].some(word => word.cells.filter(i => puzzle.cells[i].fixed).length === 1)) continue
			puzzle.cells[cell].fixed = false
			puzzle.tiles.push(puzzle.cells[cell].answer)
		}
		if (puzzle.tiles.length < Math.min(minimum, target) ||
			puzzle.words.some(word => word.cells.every(i => puzzle.cells[i].fixed))) continue
		if (countSolutions(puzzle, entries, index) !== 1) continue
		puzzle.tiles = shuffled(puzzle.tiles, random)
		return puzzle
	}
	return null
}

export function generatePuzzle(stage: number, entries: Entry[], bank: Bank) {
	if (bank.version !== generatorVersion || !Number.isSafeInteger(stage) || stage < 1) throw new Error('Invalid puzzle bank or stage')
	const fresh = tryPuzzle(stage, entries, bank.index)
	if (fresh) return { puzzle: fresh, fallback: false }
	const candidates = bank.fallback.filter(puzzle => puzzle.words.length === wordCount(stage))
	const gap = (puzzle: Puzzle) => Math.abs(puzzle.tiles.length - Math.round(puzzle.cells.length * blankRate(stage)))
	const closest = Math.min(...candidates.map(gap))
	const pool = candidates.filter(puzzle => gap(puzzle) === closest)
	if (!pool.length) throw new Error('No fallback puzzle')
	const random = randomFor(stage, 1)
	const puzzle = pool[random(pool.length)]
	return { puzzle: { ...puzzle, tiles: shuffled(puzzle.tiles, random) }, fallback: true }
}
