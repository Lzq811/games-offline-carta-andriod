import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { blankRate, createIndex, generatePuzzle, generatorVersion, isHan, wordCount } from '../domain/idiom-generator.ts'

const load = file => JSON.parse(readFileSync(new URL(`../data/idiom/${file}.json`, import.meta.url), 'utf8'))
const entries = load('lexicon')
const bank = load('generated')
const definitions = new Map(entries.map(({ word, definition }) => [word, definition]))
assert.ok(entries.length >= 160)
assert.equal(entries.length, definitions.size)
assert.ok(entries.every(entry => [...entry.word].length === 4 && [...entry.word].every(isHan) && entry.definition.trim()))
assert.equal(bank.version, generatorVersion)
assert.deepEqual(bank.index, createIndex(entries))

function verify(puzzle, stage) {
	const { rows, cols, words, cells, tiles } = puzzle
	assert.ok(rows <= 9 && cols <= 9 && rows >= 4 && cols >= 4)
	assert.equal(words.length, wordCount(stage))
	assert.equal(new Set(words.map(word => word.word)).size, words.length)
	const board = new Map(cells.map((cell, i) => [cell.row * cols + cell.col, i]))
	assert.equal(cells.length, board.size)
	assert.ok(cells.every(cell => cell.row >= 0 && cell.row < rows && cell.col >= 0 && cell.col < cols))
	assert.deepEqual([...tiles].sort(), cells.filter(cell => !cell.fixed).map(cell => cell.answer).sort())
	assert.ok(tiles.length > 0 && tiles.length <= 22)

	const runs = []
	for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
		for (const [dy, dx] of [[0, 1], [1, 0]]) {
			if (row >= dy && col >= dx && board.has((row - dy) * cols + col - dx)) continue
			const run = []
			for (let y = row, x = col; y < rows && x < cols; y += dy, x += dx) {
				const id = board.get(y * cols + x)
				if (id === undefined) break
				run.push(id)
			}
			if (run.length > 1) runs.push(run.join(','))
		}
	}
	assert.deepEqual(runs.sort(), words.map(word => word.cells.join(',')).sort())
	assert.equal(new Set(words.flatMap(word => word.cells)).size, cells.length)
	const reached = new Set(words[0].cells)
	for (const _ of words) for (const word of words) {
		if (word.cells.some(id => reached.has(id))) for (const id of word.cells) reached.add(id)
	}
	assert.equal(reached.size, cells.length)
	for (const word of words) {
		assert.equal(word.cells.length, 4)
		assert.equal(word.cells.map(id => cells[id].answer).join(''), word.word)
		assert.equal(word.definition, definitions.get(word.word))
		assert.ok(word.cells.some(id => cells[id].fixed) && word.cells.some(id => !cells[id].fixed))
	}

	// Independently enumerate slot candidates against the available tile multiset.
	const available = [...tiles]
	const values = cells.map(cell => cell.fixed ? cell.answer : null)
	const slots = words.map(word => ({
		ids: word.cells,
		choices: [...definitions.keys()].filter(text =>
			word.cells.every((id, pos) => values[id] ? values[id] === text[pos] : tiles.includes(text[pos])))
	})).sort((a, b) => a.choices.length - b.choices.length)
	const used = new Set()
	let solved = 0
	function solve(i, pool) {
		if (i === slots.length) {
			solved++
			return
		}
		for (const text of slots[i].choices) {
			if (used.has(text) || !slots[i].ids.every((id, pos) => !values[id] || values[id] === text[pos])) continue
			const rest = [...pool]
			const fresh = slots[i].ids.map((id, pos) => [id, text[pos]]).filter(([id]) => !values[id])
			if (!fresh.every(([, char]) => {
				const at = rest.indexOf(char)
				if (at < 0) return false
				rest.splice(at, 1)
				return true
			})) continue
			for (const [id, char] of fresh) values[id] = char
			used.add(text)
			solve(i + 1, rest)
			used.delete(text)
			for (const [id] of fresh) values[id] = null
			if (solved > 1) return
		}
	}
	solve(0, available)
	assert.equal(solved, 1, `Stage ${stage}`)
}

for (let count = 4; count <= 8; count++) {
	const samples = bank.fallback.filter(puzzle => puzzle.words.length === count)
	assert.ok(samples.length >= 4)
	const first = 1 + (count - 4) * 8
	for (const stage of [first, first + 7]) {
		assert.ok(samples.some(puzzle => puzzle.tiles.length === Math.round(puzzle.cells.length * blankRate(stage))))
	}
	for (const puzzle of samples) verify(puzzle, first)
}
const stages = [...Array.from({ length: 80 }, (_, i) => i + 1),
	...Array.from({ length: 919 }, (_, i) => 101 + 104729 * i), Number.MAX_SAFE_INTEGER]
let fresh = 0
for (const stage of stages) {
	const { puzzle, fallback } = generatePuzzle(stage, entries, bank)
	verify(puzzle, stage)
	if (!fallback) {
		fresh++
		assert.equal(puzzle.tiles.length, Math.min(22, Math.round(puzzle.cells.length * blankRate(stage))))
	}
}
assert.ok(fresh >= stages.length * 0.9, `Only ${fresh}/${stages.length} puzzles generated live`)
console.log(`${fresh}/${stages.length} stages generated live; all checked puzzles have a unique solution`)
