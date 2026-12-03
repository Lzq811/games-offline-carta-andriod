import { mkdirSync, writeFileSync } from 'node:fs'
import { canonical, countSolutions, grade, units } from './puzzle-rules.mjs'

const output = new URL('../data/puzzles/', import.meta.url)
const banks = { easy: [], medium: [], hard: [] }
const seen = new Set()
let seed = 0x59d09b3a
function random() {
	seed ^= seed << 13
	seed ^= seed >>> 17
	seed ^= seed << 5
	return (seed >>> 0) / 4294967296
}
function shuffled(values) {
	const result = [...values]
	for (let i = result.length - 1; i > 0; i--) {
		const j = Math.floor(random() * (i + 1))
		;[result[i], result[j]] = [result[j], result[i]]
	}
	return result
}
const cells = Array.from({ length: 81 }, (_, i) => i)
const digits = Array.from({ length: 9 }, (_, i) => i + 1)
const peers = cells.map(i => [...new Set(units.filter(unit => unit.includes(i)).flat())].filter(j => i !== j))
function solvedBoard() {
	const board = cells.map(() => 0)
	function fill(i) {
		if (i === 81) return true
		for (const digit of shuffled(digits)) {
			if (peers[i].some(j => board[j] === digit)) continue
			board[i] = digit
			if (fill(i + 1)) return true
		}
		board[i] = 0
		return false
	}
	if (!fill(0)) throw new Error('Could not generate a solved grid')
	return board
}

for (let attempt = 0; attempt < 25000; attempt++) {
	if (Object.values(banks).every(bank => bank.length === 500)) break
	const board = solvedBoard()
	const solution = board.join('')
	const accepted = new Set()
	let holes = 0
	for (const i of shuffled(cells)) {
		const digit = board[i]
		board[i] = 0
		if (countSolutions(board) !== 1) {
			board[i] = digit
			continue
		}
		if (++holes < 36) continue
		const level = grade(board)
		if (!level || banks[level].length >= 500 || accepted.has(level)) continue
		const givens = board.join('')
		const key = canonical(givens, solution)
		if (seen.has(key)) continue
		seen.add(key)
		accepted.add(level)
		const id = `${level}-${String(banks[level].length + 1).padStart(3, '0')}`
		banks[level].push({ id, givens, solution })
	}
}
if (!Object.values(banks).every(bank => bank.length === 500)) {
	throw new Error(`Incomplete banks: ${Object.values(banks).map(bank => bank.length)}`)
}
mkdirSync(output, { recursive: true })
for (const [level, bank] of Object.entries(banks)) {
	const path = new URL(`${level}.json`, output)
	writeFileSync(path, `[\n${bank.map(puzzle => `\t${JSON.stringify(puzzle)}`).join(',\n')}\n]\n`)
	console.log(`${level}: ${bank.length}`)
}
