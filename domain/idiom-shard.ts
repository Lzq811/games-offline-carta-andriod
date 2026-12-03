import { isPuzzle } from './idiom.ts'
import { idiomBankVersion, idiomShardSize, idiomStageCount } from './idiom-levels.ts'
import type { IdiomLevel } from './idiom-levels.ts'
import type { Cell, Puzzle, Word } from './idiom-generator.ts'

export function shardFirst(stage: number) {
	if (!Number.isInteger(stage) || stage < 1 || stage > idiomStageCount) throw new Error('Invalid stage')
	return stage - ((stage - 1) % idiomShardSize)
}

export function decodeIdiomPuzzle(raw: unknown, level: IdiomLevel, stage: number): Puzzle {
	if (!raw || typeof raw !== 'object') throw new Error('Invalid shard')
	const first = shardFirst(stage)
	const { version, level: actual, first: start, puzzles, words } = raw as Record<string, unknown>
	if (version !== idiomBankVersion || actual !== level || start !== first ||
		!Array.isArray(puzzles) || puzzles.length !== idiomShardSize || !Array.isArray(words)) {
		throw new Error('Invalid shard header')
	}
	const packed = puzzles[stage - first]
	if (!Array.isArray(packed)) throw new Error('Invalid stage data')
	const [rows, cols, positions, slots, tiles] = packed
	if (!Number.isInteger(rows) || !Number.isInteger(cols) || rows < 4 || cols < 4 || rows > 12 || cols > 12 ||
		!Array.isArray(positions) || !Array.isArray(slots) || typeof tiles !== 'string') {
		throw new Error('Invalid stage data')
	}
	const cells: Cell[] = positions.map(position => {
		if (!Number.isInteger(position) || position < 0 || position >= rows * cols * 2) throw new Error('Invalid cell')
		const offset = Math.floor(position / 2)
		return { row: Math.floor(offset / cols), col: offset % cols, fixed: position % 2 === 1, answer: '' }
	})
	const decoded: Word[] = slots.map(slot => {
		if (!Array.isArray(slot) || slot.length !== 5 || !Number.isInteger(slot[0])) throw new Error('Invalid word slot')
		const [id, ...indices] = slot
		const entry = words[id]
		if (!Array.isArray(entry) || entry.length !== 5 || !entry.every(value => typeof value === 'string') ||
			entry[0].length !== 4) throw new Error('Invalid word entry')
		const [word, definition, pinyin, derivation, example] = entry
		for (const [i, index] of indices.entries()) {
			const cell = Number.isInteger(index) ? cells[index] : undefined
			if (!cell || (cell.answer && cell.answer !== word[i])) throw new Error('Invalid crossing')
			cell.answer = word[i]
		}
		return { word, definition, pinyin, derivation, example, cells: indices }
	})
	const puzzle: Puzzle = { version: 2, rows, cols, cells, words: decoded, tiles: [...tiles] }
	const count = decoded.length
	if (!isPuzzle(puzzle) || (stage < 33 ? count !== 4 + Math.floor((stage - 1) / 8) : count < 8 || count > 12)) {
		throw new Error(`Invalid puzzle: ${level} stage ${stage}`)
	}
	return puzzle
}
