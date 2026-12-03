import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { buildBeginnerBank, levels } from '../domain/sudoku.ts'
import { canonical, grade, units } from './puzzle-rules.mjs'

// Exact cover: each placement covers a cell and a digit in each of its three units.
function independentlySolve(givens) {
	const slots = Array.from({ length: 324 }, () => new Set())
	const positions = []
	for (let i = 0; i < 81; i++) {
		for (let n = 1; n <= 9; n++) {
			if (givens[i] !== '0' && Number(givens[i]) !== n) continue
			const r = Math.floor(i / 9)
			const c = i % 9
			const b = Math.floor(r / 3) * 3 + Math.floor(c / 3)
			const columns = [i, 81 + r * 9 + n - 1, 162 + c * 9 + n - 1, 243 + b * 9 + n - 1]
			const id = positions.push({ i, n, columns }) - 1
			for (const col of columns) slots[col].add(id)
		}
	}
	const active = new Set(slots.keys())
	const solution = Array(81).fill(0)
	const answers = []
	function search() {
		if (!active.size) {
			answers.push(solution.join(''))
			return
		}
		let choice
		for (const col of active) {
			if (choice === undefined || slots[col].size < slots[choice].size) choice = col
			if (slots[choice].size <= 1) break
		}
		for (const id of [...slots[choice]]) {
			const { i, n, columns } = positions[id]
			const removed = []
			for (const col of columns) active.delete(col)
			for (const col of columns) {
				for (const other of slots[col]) {
					for (const affected of positions[other].columns) {
						if (active.has(affected) && slots[affected].delete(other)) removed.push([affected, other])
					}
				}
			}
			solution[i] = n
			search()
			if (answers.length > 1) return
			for (const [col, other] of removed) slots[col].add(other)
			for (const col of columns) active.add(col)
		}
	}
	search()
	return answers
}

const allIds = new Set()
const boards = new Set()
function readBank(level) {
	const path = new URL(`../data/puzzles/${level}.json`, import.meta.url)
	return JSON.parse(readFileSync(path, 'utf8'))
}

const easy = readBank('easy')
for (const level of levels) {
	const puzzles = level === 'beginner' ? buildBeginnerBank(easy) : level === 'easy' ? easy : readBank(level)
	assert.equal(puzzles.length, 500)
	for (const [index, { id, givens, solution }] of puzzles.entries()) {
		assert.equal(id, `${level}-${String(index + 1).padStart(3, '0')}`)
		assert.ok(!allIds.has(id))
		allIds.add(id)
		assert.match(givens, /^[0-9]{81}$/)
		assert.match(solution, /^[1-9]{81}$/)
		assert.ok([...givens].every((digit, i) => digit === '0' || digit === solution[i]), id)
		for (const unit of units) assert.equal(new Set(unit.map(i => solution[i])).size, 9, id)
		assert.deepEqual(independentlySolve(givens), [solution], id)
		if (level === 'beginner') assert.equal([...givens].filter(digit => digit === '0').length, 26, id)
		assert.equal(grade([...givens].map(Number)), level === 'beginner' ? 'easy' : level, id)
		const key = canonical(givens, solution)
		assert.ok(!boards.has(key), `${id}: duplicate`)
		boards.add(key)
	}
	console.log(`${level}: ${puzzles.length} verified`)
}
