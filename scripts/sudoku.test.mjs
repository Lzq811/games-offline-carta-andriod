import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
	applyHint, buildBeginnerBank, complete, edit, formatTime, hintCost, isSolved, needsReplay, newGame,
	newProgress, nextPuzzle, playDigit, readProgress, remainingDigits, undo, unlockRequirement, wrongCells
} from '../domain/sudoku.ts'

const bank = JSON.parse(readFileSync(new URL('../data/puzzles/easy.json', import.meta.url), 'utf8'))
const [puzzle] = bank
const fixed = [...puzzle.givens].findIndex(n => n !== '0')
const blank = puzzle.givens.indexOf('0')
const lookup = id => bank.find(item => item.id === id)

test('fixed clues cannot be overwritten or erased', () => {
	const game = newGame(puzzle)
	assert.equal(edit(game, puzzle, fixed, 9), false)
	assert.equal(edit(game, puzzle, fixed, 0), false)
	assert.equal(edit(game, puzzle, -1, 3), false)
	assert.equal(game.undo.length, 0)
	assert.equal(game.values[fixed], Number(puzzle.givens[fixed]))
})

test('undo restores filled and erased numbers and limits history', () => {
	const game = newGame(puzzle)
	assert.ok(edit(game, puzzle, blank, 4))
	assert.ok(edit(game, puzzle, blank, 0))
	assert.equal(undo(game), blank)
	assert.equal(game.values[blank], 4)
	assert.equal(undo(game), blank)
	assert.equal(game.values[blank], 0)
	for (let i = 0; i < 60; i++) edit(game, puzzle, blank, i % 2 + 1)
	assert.equal(game.undo.length, 50)
})

test('wrong inputs count once per changed entry and do not use up digits', () => {
	const game = newGame(puzzle)
	const initial = remainingDigits(game.values, puzzle)
	const correct = Number(puzzle.solution[blank])
	const wrong = correct % 9 + 1
	assert.ok(edit(game, puzzle, blank, wrong))
	assert.equal(edit(game, puzzle, blank, wrong), false)
	assert.deepEqual([...wrongCells(game.values, puzzle)], [blank])
	assert.deepEqual(remainingDigits(game.values, puzzle), initial)
	assert.ok(edit(game, puzzle, blank, correct))
	assert.equal(wrongCells(game.values, puzzle).size, 0)
	assert.equal(remainingDigits(game.values, puzzle)[correct - 1], initial[correct - 1] - 1)
	undo(game)
	assert.equal(game.mistakes, 1)
	assert.deepEqual([...wrongCells(game.values, puzzle)], [blank])
	assert.deepEqual(remainingDigits(game.values, puzzle), initial)
})

test('detects only a fully solved board', () => {
	const game = newGame(puzzle)
	assert.equal(isSolved(game, puzzle), false)
	for (let i = 0; i < 81; i++) if (puzzle.givens[i] === '0') edit(game, puzzle, i, Number(puzzle.solution[i]))
	assert.equal(isSolved(game, puzzle), true)
	edit(game, puzzle, blank, Number(puzzle.solution[blank]) % 9 + 1)
	assert.equal(isSolved(game, puzzle), false)
})

test('each completed play earns five points but counts once toward unlocking', () => {
	const progress = newProgress()
	assert.equal(progress.points, 200)
	progress.active = newGame(puzzle)
	assert.deepEqual(complete(progress, 'easy', puzzle.id), { deducted: 0, earned: 5 })
	assert.equal(complete(progress, 'easy', puzzle.id), null)
	assert.equal(progress.active, null)
	assert.equal(progress.points, 205)
	progress.active = newGame(puzzle)
	complete(progress, 'easy', puzzle.id)
	assert.equal(progress.points, 210)
	assert.deepEqual(progress.completed.easy, [puzzle.id])
	assert.equal(nextPuzzle(bank, progress.completed.easy).id, bank[1].id)
	assert.equal(nextPuzzle(bank, bank.map(item => item.id), bank[499].id).id, puzzle.id)
})

test('mistakes only reduce the completion reward and do not reduce the balance', () => {
	const progress = newProgress()
	progress.active = newGame(puzzle)
	const correct = Number(puzzle.solution[blank])
	assert.ok(playDigit(progress, puzzle, blank, correct % 9 + 1))
	assert.ok(playDigit(progress, puzzle, blank, (correct + 1) % 9 + 1))
	assert.equal(progress.points, 200)
	for (let i = 0; i < 81; i++) {
		if (puzzle.givens[i] === '0') playDigit(progress, puzzle, i, Number(puzzle.solution[i]))
	}
	assert.equal(isSolved(progress.active, puzzle), true)
	assert.deepEqual(complete(progress, 'easy', puzzle.id), { deducted: 2, earned: 3 })
	assert.equal(progress.points, 203)
})

test('the fourth mistake requires replay without deducting from the balance', () => {
	const progress = newProgress()
	const game = progress.active = newGame(puzzle)
	const correct = Number(puzzle.solution[blank])
	const wrong = correct % 9 + 1
	assert.ok(playDigit(progress, puzzle, blank, wrong))
	assert.equal(playDigit(progress, puzzle, blank, wrong), false)
	assert.equal(undo(game), blank)
	assert.equal(progress.points, 200)
	for (let count = 2; count <= 4; count++) {
		if (count > 2) assert.ok(playDigit(progress, puzzle, blank, 0))
		assert.ok(playDigit(progress, puzzle, blank, wrong))
		assert.equal(game.mistakes, count)
		assert.equal(progress.points, 200)
		assert.equal(needsReplay(game), count === 4)
	}
	assert.equal(playDigit(progress, puzzle, blank, correct), false)
	assert.equal(applyHint(progress, puzzle, blank), null)
	const restored = readProgress(progress, lookup)
	assert.equal(needsReplay(restored.active), true)
	assert.equal(complete(restored, 'easy', puzzle.id), null)
	restored.active = newGame(puzzle)
	assert.equal(needsReplay(restored.active), false)
	assert.equal(restored.points, 200)
})

test('hints correct an eligible cell and charge 5, 10, then 20 points per play', () => {
	const progress = newProgress()
	progress.points = 0
	const game = progress.active = newGame(puzzle)
	const correct = Number(puzzle.solution[blank])
	const second = puzzle.givens.indexOf('0', blank + 1)
	assert.equal(applyHint(progress, puzzle, blank), null)
	assert.equal(game.values[blank], 0)
	assert.equal(game.hintsUsed, 0)

	assert.ok(playDigit(progress, puzzle, blank, correct % 9 + 1))
	progress.points = 55
	assert.equal(applyHint(progress, puzzle, blank), blank)
	assert.equal(game.values[blank], correct)
	assert.equal(game.mistakes, 1)
	assert.equal(progress.points, 50)
	assert.equal(applyHint(progress, puzzle, fixed), second)
	assert.equal(progress.points, 40)
	assert.notEqual(applyHint(progress, puzzle, -1), null)
	assert.equal(progress.points, 20)
	const last = applyHint(progress, puzzle, blank)
	assert.notEqual(last, null)
	assert.equal(progress.points, 0)
	assert.equal(game.hintsUsed, 4)
	assert.equal(undo(game), last)
	assert.equal(progress.points, 0)
	assert.equal(game.hintsUsed, 4)
	assert.deepEqual(readProgress(progress, lookup), progress)

	progress.active = newGame(puzzle)
	assert.equal(hintCost(progress.active.hintsUsed), 5)
})

test('unlocks each difficulty after 20 distinct completions in the previous one', () => {
	const progress = newProgress()
	const { completed } = progress
	assert.equal(unlockRequirement('beginner', completed), null)
	for (const [previous, next] of [['beginner', 'easy'], ['easy', 'medium'], ['medium', 'hard']]) {
		assert.deepEqual(unlockRequirement(next, completed), { previous, remaining: 20 })
		for (let i = 1; i <= 19; i++) complete(progress, previous, `${previous}-${i}`)
		complete(progress, previous, `${previous}-19`)
		assert.deepEqual(unlockRequirement(next, completed), { previous, remaining: 1 })
		complete(progress, previous, `${previous}-20`)
		assert.equal(unlockRequirement(next, completed), null)
	}
})

test('round-trips save data and rejects corrupt saves', () => {
	const progress = newProgress()
	progress.active = newGame(puzzle)
	edit(progress.active, puzzle, blank, Number(puzzle.solution[blank]) % 9 + 1)
	progress.active.elapsedMs = 66787
	const stored = JSON.parse(JSON.stringify(progress))
	assert.deepEqual(readProgress(stored, lookup), stored)
	assert.equal(stored.active.mistakes, 1)
	assert.equal(formatTime(stored.active.elapsedMs), '1 分钟')
	assert.equal(formatTime(stored.active.elapsedMs, true), '1 分 6 秒')
	assert.equal(undo(stored.active), blank)
	assert.equal(stored.active.values[blank], 0)
	assert.equal(readProgress({ ...stored, version: 5 }, lookup), null)
	assert.equal(readProgress({ ...stored, points: 1.5 }, lookup), null)
	assert.equal(readProgress({ ...stored, active: { ...stored.active, hintsUsed: -1 } }, lookup), null)
	assert.equal(readProgress({ ...stored, active: { ...stored.active, id: 'missing' } }, lookup), null)
	stored.active.values[fixed] = 0
	assert.equal(readProgress(stored, lookup), null)
})

test('migrates legacy notes while keeping game progress and numeric undo', () => {
	const active = newGame(puzzle)
	const wrong = Number(puzzle.solution[blank]) % 9 + 1
	active.values[blank] = wrong
	const second = puzzle.givens.indexOf('0', blank + 1)
	const notes = Array(81).fill(0)
	notes[second] = 4
	const restored = readProgress({
		version: 1,
		completed: { easy: [bank[1].id], medium: [], hard: [] },
		active: {
			id: puzzle.id, elapsedMs: 66787, values: active.values, notes,
			undo: [{ index: blank, value: 0, notes: 0 }, { index: second, value: 0, notes: 0 }]
		}
	}, lookup)
	assert.equal(restored.version, 4)
	assert.equal(restored.points, 200)
	assert.deepEqual(restored.completed.easy, [bank[1].id])
	assert.deepEqual(restored.completed.beginner, [])
	assert.equal(restored.active.elapsedMs, 66787)
	assert.equal(restored.active.mistakes, 1)
	assert.equal(restored.active.hintsUsed, 0)
	assert.equal('notes' in restored.active, false)
	assert.equal(restored.active.values[blank], wrong)
	assert.deepEqual(restored.active.undo, [{ index: blank, value: 0 }])
})

test('adds beginner progress to old saves and can resume a beginner game', () => {
	const beginners = buildBeginnerBank(bank)
	const find = id => lookup(id) ?? beginners.find(item => item.id === id)
	const stored = newProgress()
	const { beginner: _, ...oldCompleted } = stored.completed
	oldCompleted.easy.push(puzzle.id)
	stored.active = newGame(bank[1])
	const { hintsUsed: unusedHints, ...oldActive } = stored.active
	const restored = readProgress({ version: 2, completed: oldCompleted, active: oldActive }, find)
	assert.equal(restored.points, 200)
	assert.deepEqual(restored.active, stored.active)
	assert.deepEqual(restored.completed.easy, [puzzle.id])
	assert.deepEqual(restored.completed.beginner, [])

	complete(restored, 'beginner', beginners[0].id)
	restored.active = newGame(nextPuzzle(beginners, restored.completed.beginner))
	assert.equal(restored.active.id, 'beginner-002')
	assert.deepEqual(readProgress(restored, find), restored)
})

test('upgrading an existing balance grants 200 points only once', () => {
	const progress = newProgress()
	progress.active = newGame(puzzle)
	progress.active.hintsUsed = 1
	const upgraded = readProgress({ ...progress, version: 3, points: -3 }, lookup)
	assert.equal(upgraded.points, 197)
	assert.deepEqual(upgraded.active, progress.active)
	assert.deepEqual(readProgress(upgraded, lookup), upgraded)
})
