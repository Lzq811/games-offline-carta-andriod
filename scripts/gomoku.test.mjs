import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
	at, boardCells, gomokuLevels, newGomoku, parseGomokuMode, playGomokuMove
} from '../domain/gomoku.ts'
import { chooseGomokuMove } from '../domain/gomoku-ai.ts'
import { applyHint, newGame, newProgress, readProgress } from '../domain/sudoku.ts'

const duo = { mode: 'duo' }
const solo = { mode: 'solo', level: 'hard' }
const spaced = [210, 212, 214, 216, 218]

function replay(black, white, mode = solo) {
	let next = newGomoku(mode)
	let earned = 0
	for (let i = 0; i < black.length; i++) {
		({ next, earned } = playGomokuMove(next, black[i]))
		if (i < white.length) ({ next, earned } = playGomokuMove(next, white[i]))
	}
	return { next, earned }
}

test('validates route parameters and starts a new blank board for both modes', () => {
	assert.deepEqual(parseGomokuMode('duo', undefined), duo)
	assert.equal(parseGomokuMode('duo', 'hard'), null)
	assert.equal(parseGomokuMode('solo', 'unknown'), null)
	assert.equal(parseGomokuMode(undefined, 'hard'), null)
	for (const level of gomokuLevels) {
		const mode = parseGomokuMode('solo', level)
		assert.deepEqual(mode, { mode: 'solo', level })
	}
	for (const mode of [solo, duo]) {
		const prior = playGomokuMove(newGomoku(mode), 1).next
		const fresh = newGomoku(mode)
		assert.equal(prior.board[1], 1)
		assert.equal(fresh.turn, 1)
		assert.equal(fresh.board.length, boardCells)
		assert.ok(fresh.board.every(cell => cell === 0))
	}
})

test('finds horizontal, vertical, and both diagonal wins, including board edges', () => {
	for (const [row, column, dr, dc] of [[0, 10, 0, 1], [0, 14, 1, 0], [0, 0, 1, 1], [0, 14, 1, -1]]) {
		const cells = Array.from({ length: 5 }, (_, step) => at(row + step * dr, column + step * dc))
		const { next, earned } = replay(cells, spaced.slice(0, 4))
		assert.equal(next.result.winner, 1)
		assert.deepEqual(new Set(next.result.line), new Set(cells))
		assert.equal(earned, 5)
	}
})

test('wins with six in a row and does not issue rewards for a finished game', () => {
	const { next, earned } = replay([0, 1, 2, 4, 5, 3], spaced)
	assert.equal(next.result.line.length, 6)
	assert.equal(earned, 5)
	assert.equal(playGomokuMove(next, 6), null)
})

test('does not wrap across rows or accept occupied, fractional, and out-of-range cells', () => {
	const { next } = replay([12, 13, 14, 15, 16], spaced.slice(0, 4))
	assert.equal(next.result, null)
	for (const cell of [12, 210, -1, 1.5, boardCells]) assert.equal(playGomokuMove(next, cell), null)
	assert.equal(next.moves, 9)
	assert.equal(next.turn, 2)
})

test('draws only when both sides have used all 80 stones without a win', () => {
	const black = []
	const white = []
	for (let row = 0; row < 15; row++) {
		for (let column = 0; column < 15; column++) {
			((row + 2 * column) % 4 < 2 ? black : white).push(at(row, column))
		}
	}
	for (const mode of [solo, duo]) {
		const before = replay(black.slice(0, 80), white.slice(0, 79), mode).next
		assert.equal(before.moves, 159)
		assert.equal(before.result, null)
		assert.equal(before.turn, 2)
		const { next, earned } = playGomokuMove(before, white[79])
		assert.equal(next.moves, 160)
		assert.equal(next.board.filter(cell => cell === 1).length, 80)
		assert.equal(next.board.filter(cell => cell === 2).length, 80)
		assert.deepEqual(next.result, { winner: null })
		assert.equal(earned, 0)
		assert.equal(playGomokuMove(next, white[80]), null)
	}
})

test('prioritizes a win over a draw on the 160th move', async () => {
	const black = []
	const white = [0, 1, 2, 3]
	for (let row = 4; row < 15; row++) {
		for (let column = 0; column < 15; column++) {
			((row + 2 * column) % 4 < 2 ? black : white).push(at(row, column))
		}
	}
	const before = replay(black.slice(0, 80), white.slice(0, 79)).next
	assert.equal(await chooseGomokuMove(before, 'hard'), 4)
	const lastMove = playGomokuMove(before, 4)
	assert.equal(lastMove.next.moves, 160)
	assert.equal(lastMove.next.result.winner, 2)
	assert.equal(lastMove.earned, 0)
})

test('only a human win against the computer earns points', () => {
	const black = [0, 2, 4, 6, 8]
	const white = [15, 16, 17, 18, 19]
	const computerWin = replay(black, white)
	assert.equal(computerWin.next.result.winner, 2)
	assert.equal(computerWin.earned, 0)
	for (const level of gomokuLevels) {
		assert.equal(replay(white, black.slice(0, 4), { mode: 'solo', level }).earned, 5)
	}
	assert.equal(replay(white, black.slice(0, 4), duo).earned, 0)
	assert.equal(replay(black, white, duo).earned, 0)
	assert.equal(replay([0], []).earned, 0)
})

test('uses the same persisted balance for a Gomoku win and a Sudoku hint', () => {
	const [puzzle] = JSON.parse(readFileSync(new URL('../data/puzzles/easy.json', import.meta.url), 'utf8'))
	const lookup = id => id === puzzle.id ? puzzle : undefined
	const progress = newProgress()
	progress.active = newGame(puzzle)
	progress.points = 0
	const { earned } = replay([0, 1, 2, 3, 4], spaced.slice(0, 4))
	assert.equal(earned, 5)
	progress.points += earned
	const stored = JSON.stringify(progress)
	// A failed write retries this same snapshot rather than replaying the reward.
	for (let i = 0; i < 2; i++) {
		const copy = readProgress(JSON.parse(stored), lookup)
		assert.equal(copy.points, 5)
		assert.notEqual(applyHint(copy, puzzle, -1), null)
		assert.equal(readProgress(JSON.parse(JSON.stringify(copy)), lookup).points, 0)
		assert.equal(Object.hasOwn(copy, 'gomoku'), false)
	}
})

test('all four computer levels play legally and take an immediate win', async () => {
	const first = replay([112], []).next
	const win = replay([0, 2, 4, 6, 8], [105, 106, 107, 108]).next
	for (const level of gomokuLevels) {
		const legal = await chooseGomokuMove(first, level, { random: () => 0.4 })
		assert.ok(Number.isInteger(legal) && first.board[legal] === 0)
		assert.equal(await chooseGomokuMove(win, level), 109)
	}
	assert.deepEqual(first.board.filter(Boolean), [1])
	assert.equal(await chooseGomokuMove(newGomoku(solo), 'hard'), null)
	assert.equal(await chooseGomokuMove(playGomokuMove(newGomoku(duo), 112).next, 'hard'), null)
})

test('the entry level varies its play; other levels block an immediate loss', async () => {
	const first = replay([112], []).next
	const simple = await chooseGomokuMove(first, 'beginner', { random: () => 0 })
	const varied = await chooseGomokuMove(first, 'beginner', { random: () => 0.99 })
	assert.notEqual(simple, varied)
	const threat = replay([6, 7, 8, 9], [5, 62, 65]).next
	for (const level of ['easy', 'medium', 'hard']) {
		assert.equal(await chooseGomokuMove(threat, level), 10)
	}
})

test('advanced play recognizes a double open-three and has a legal budget fallback', async t => {
	const fork = replay([0, 2, 4, 6, 8], [111, 113, 97, 127]).next
	assert.equal(await chooseGomokuMove(fork, 'medium'), 112)
	let reads = 0
	const clock = t.mock.method(Date, 'now', () => reads++ ? 300 : 0)
	try {
		assert.equal(await chooseGomokuMove(fork, 'hard'), 112)
	} finally {
		clock.mock.restore()
	}
})

test('a cancelled computer move cannot be returned for submission', async () => {
	const first = replay([112], []).next
	assert.equal(await chooseGomokuMove(first, 'hard', { cancelled: () => true }), null)
	let checks = 0
	const result = await chooseGomokuMove(first, 'hard', { cancelled: () => ++checks > 8 })
	assert.equal(result, null)
	assert.deepEqual(first.board.filter(Boolean), [1])
})
