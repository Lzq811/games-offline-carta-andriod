import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import test from 'node:test'
import { generatePuzzle, wordCount } from '../domain/idiom-generator.ts'
import { hintTarget, newIdiom, playIdiom, readIdiom, valueAt, wrongAt } from '../domain/idiom.ts'
import { applyHint, newGame, newProgress } from '../domain/sudoku.ts'

const load = file => JSON.parse(readFileSync(new URL(`../data/idiom/${file}.json`, import.meta.url), 'utf8'))
const bank = load('generated')
const entries = load('lexicon')
const createGame = (stage = 1) => newIdiom(stage, generatePuzzle(stage, entries, bank).puzzle)
const correctTile = (game, cell) => game.puzzle.tiles.findIndex((char, i) =>
	char === game.puzzle.cells[cell].answer && !game.placed.includes(i))
const place = (game, cell, tile, points = 200) => playIdiom({ ...game, selected: cell }, { type: 'place', tile }, points)
const blanks = game => game.puzzle.cells.flatMap((cell, i) => cell.fixed ? [] : [i])

test('stage progression is deterministic, including large stages and forced fallback', () => {
	assert.deepEqual([1, 8, 9, 17, 25, 33, 10 ** 12].map(wordCount), [4, 4, 5, 6, 7, 8, 8])
	for (const stage of [1, 14, 99, Number.MAX_SAFE_INTEGER]) {
		assert.deepEqual(createGame(stage), createGame(stage))
		assert.equal(createGame(stage).puzzle.words.length, wordCount(stage))
	}
	const emptyIndexBank = { ...bank, index: Object.fromEntries(Object.keys(bank.index).map(key => [key, []])) }
	const fallback = generatePuzzle(100, entries, emptyIndexBank)
	assert.ok(fallback.fallback)
	assert.equal(fallback.puzzle.words.length, 8)
	assert.deepEqual(fallback, generatePuzzle(100, entries, emptyIndexBank))
})

test('wrong input persists without penalty, can be replaced or cleared, and the tile returns', () => {
	const game = createGame()
	const cell = game.selected
	const wrong = game.puzzle.tiles.findIndex(char => char !== game.puzzle.cells[cell].answer)
	const first = place(game, cell, wrong)
	assert.equal(first.points, 200)
	assert.ok(wrongAt(first.game, cell))
	assert.deepEqual(readIdiom(JSON.parse(JSON.stringify(first.game))), first.game)
	assert.equal(first.game.selected, cell)
	const replacement = place(first.game, cell, correctTile(first.game, cell))
	assert.equal(replacement.points, 200)
	assert.ok(!wrongAt(replacement.game, cell) && !replacement.game.placed.includes(wrong))
	assert.notEqual(replacement.game.selected, cell)
	const cleared = playIdiom({ ...replacement.game, selected: cell }, { type: 'clear' }, 200)
	assert.equal(valueAt(cleared.game, cell), '')
	assert.equal(cleared.points, 200)
	const clue = game.puzzle.cells.findIndex(cell => cell.fixed)
	assert.equal(place(game, clue, wrong), null)
})

test('auto-selection prefers the current word, then directly crossing words, then row order', () => {
	function withBlanks(empty) {
		const game = newIdiom(40, bank.fallback.at(-1))
		for (const cell of blanks(game)) {
			if (!empty.includes(cell)) game.placed[cell] = correctTile(game, cell)
		}
		return game
	}

	// Cell 11 belongs to one word; 16 is in that word, 6 in a crossing word, and 3 has no direct link.
	for (const [empty, expected] of [[[3, 6, 11, 16], 16], [[3, 6, 11], 6], [[3, 4, 11], 3]]) {
		const game = withBlanks(empty)
		assert.equal(place(game, 11, correctTile(game, 11)).game.selected, expected)
	}
	const intersection = withBlanks([4, 6, 9])
	assert.equal(place(intersection, 9, correctTile(intersection, 9)).game.selected, 6)

	const hinted = { ...withBlanks([3, 6, 11]), selected: 11 }
	assert.equal(playIdiom(hinted, { type: 'hint', cost: 5 }, 200).game.selected, 6)

	const last = withBlanks([3, 4])
	last.placed[3] = correctTile(last, 4)
	const filled = place(last, 4, correctTile(last, 3)).game
	assert.equal(filled.status, 'playing')
	assert.equal(filled.selected, 4)
})

test('two identical tiles can be used, but the same tile ID cannot fill both', () => {
	const game = Array.from({ length: 80 }, (_, i) => createGame(i + 1)).find(game =>
		new Set(game.puzzle.tiles).size < game.puzzle.tiles.length)
	assert.ok(game)
	const cells = blanks(game)
	const first = cells.find(i => cells.filter(j => game.puzzle.cells[i].answer === game.puzzle.cells[j].answer).length > 1)
	const second = cells.find(i => i !== first && game.puzzle.cells[i].answer === game.puzzle.cells[first].answer)
	const tile = correctTile(game, first)
	const one = place(game, first, tile).game
	assert.equal(place(one, second, tile), null)
	const two = place(one, second, correctTile(one, second)).game
	assert.equal(valueAt(two, first), valueAt(two, second))
	assert.notEqual(two.placed[first], two.placed[second])
})

test('hint can recover a wrong cell’s tile, then locks the target and uses Sudoku pricing', () => {
	const game = createGame()
	const [target, donor] = blanks(game).filter(i => game.puzzle.tiles.indexOf(game.puzzle.cells[i].answer) ===
		game.puzzle.tiles.lastIndexOf(game.puzzle.cells[i].answer))
	const wrong = place(game, donor, correctTile(game, target)).game
	assert.ok(wrongAt(wrong, donor))
	const selected = { ...wrong, selected: target }
	const hint = { type: 'hint', cost: 5 }
	assert.equal(playIdiom(selected, hint, 4), null)
	const fixed = playIdiom(selected, hint, 200)
	assert.equal(fixed.points, 195)
	assert.equal(valueAt(fixed.game, donor), '')
	assert.equal(valueAt(fixed.game, target), game.puzzle.cells[target].answer)
	assert.equal(playIdiom(fixed.game, { type: 'clear' }, 195), null)
	assert.equal(playIdiom(fixed.game, hint, 195), null)
	assert.equal(playIdiom(fixed.game, { type: 'hint', cost: 10 }, 195).points, 185)
})

test('solving with a final hint settles charge and reward once', () => {
	let game = createGame()
	for (const cell of blanks(game).slice(0, -1)) game = place(game, cell, correctTile(game, cell)).game
	assert.ok(hintTarget(game) >= 0)
	const result = playIdiom(game, { type: 'hint', cost: 5 }, 5)
	assert.equal(result.game.status, 'cleared')
	assert.equal(result.points, 5)
	assert.equal(playIdiom(result.game, { type: 'hint', cost: 10 }, result.points), null)
	assert.equal(readIdiom(structuredClone(result.game)).status, 'cleared')
})

// Match the app bundler's extensionless TS and JSON imports when loading the real storage module.
const newStore = async label => {
	const hook = registerHooks({
		resolve(specifier, context, nextResolve) {
			if (context.parentURL?.includes('/domain/') && /^\.\/[\w-]+$/.test(specifier)) specifier += '.ts'
			return nextResolve(specifier, context)
		},
		load(url, context, nextLoad) {
			if (url.includes('/data/puzzles/') && url.endsWith('.json')) {
				return { format: 'module', source: `export default ${readFileSync(new URL(url), 'utf8')}`, shortCircuit: true }
			}
			return nextLoad(url, context)
		}
	})
	try {
		return await import(`../domain/storage.ts?test=${label}`)
	} finally {
		hook.deregister()
	}
}

test('real storage migrates balance and preserves idiom through Sudoku and Gomoku writes', async t => {
	let disk = { ...newProgress(), version: 3, points: 40 }
	let fail = false
	globalThis.uni = {
		getStorageSync: () => structuredClone(disk),
		setStorageSync: (_, value) => {
			if (fail) throw new Error('disk unavailable')
			disk = structuredClone(value)
		}
	}
	t.after(() => { delete globalThis.uni })
	let store = await newStore('legacy')
	assert.equal(store.loadProgress(), true)
	assert.equal(store.progress.value.points, 240)
	assert.equal(store.idiomGame.value, null)

	const game = createGame()
	assert.ok(store.saveIdiom(game, 240))
	const hint = playIdiom(game, { type: 'hint', cost: 5 }, 240)
	fail = true
	assert.equal(store.saveIdiom(hint.game, hint.points), false)
	assert.equal(store.progress.value.points, 240)
	assert.equal(store.idiomGame.value.hintsUsed, 0)
	assert.deepEqual(disk.idiom, game)
	fail = false
	assert.ok(store.saveIdiom(hint.game, hint.points))
	store.awardGomokuWin()
	const [sudoku] = JSON.parse(readFileSync(new URL('../data/puzzles/easy.json', import.meta.url), 'utf8'))
	store.progress.value.active = newGame(sudoku)
	assert.notEqual(applyHint(store.progress.value, sudoku, sudoku.givens.indexOf('0')), null)
	store.persistProgress()
	assert.deepEqual(disk.idiom, hint.game)
	assert.equal(disk.active.hintsUsed, 1)
	assert.equal(disk.points, 235)

	store = await newStore('resume')
	assert.ok(store.loadProgress())
	assert.deepEqual(store.idiomGame.value, hint.game)
	let current = hint.game
	let points = disk.points
	for (const cell of blanks(game).filter(i => !hint.game.hinted.includes(i))) {
		({ game: current, points } = place(current, cell, correctTile(current, cell), points))
	}
	assert.equal(points, 240)
	assert.ok(store.saveIdiom(current, points))
	assert.equal(store.saveIdiom(current, points + 5), false)

	store = await newStore('cleared')
	assert.ok(store.loadProgress())
	assert.equal(store.idiomGame.value.status, 'cleared')
	assert.equal(store.progress.value.points, 240)
	fail = true
	assert.equal(store.saveIdiom(createGame(2), points), false)
	assert.equal(store.idiomGame.value.stage, 1)
	fail = false
	assert.ok(store.saveIdiom(createGame(2), points))
	assert.equal(disk.idiom.stage, 2)
	assert.equal(disk.idiom.hintsUsed, 0)

	disk.idiom.selected = -10
	const damaged = structuredClone(disk.idiom)
	store = await newStore('damaged')
	assert.ok(store.loadProgress())
	assert.equal(store.idiomDamaged.value, true)
	assert.equal(store.saveIdiom(createGame(), points), false)
	store.awardGomokuWin()
	assert.equal(disk.points, 245)
	assert.deepEqual(disk.idiom, damaged)
})
