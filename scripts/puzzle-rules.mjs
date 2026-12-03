const range = Array.from({ length: 9 }, (_, i) => i)
const rows = range.map(r => range.map(c => r * 9 + c))
const cols = range.map(c => range.map(r => r * 9 + c))
const boxes = range.map(b => range.map(i =>
	(Math.floor(b / 3) * 3 + Math.floor(i / 3)) * 9 + (b % 3) * 3 + i % 3
))
export const units = [...rows, ...cols, ...boxes]
const memberships = Array.from({ length: 81 }, (_, i) => [
	Math.floor(i / 9), 9 + i % 9, 18 + Math.floor(i / 27) * 3 + Math.floor(i % 9 / 3)
])
const peers = memberships.map((ids, i) => [...new Set(ids.flatMap(id => units[id]))].filter(j => j !== i))
const full = 511
const bits = range.map(i => 1 << i)
const single = n => n && !(n & (n - 1))

function candidates(values, i) {
	let mask = full
	for (const j of peers[i]) if (values[j]) mask &= ~bits[values[j] - 1]
	return mask
}

export function countSolutions(board) {
	const values = [...board]
	function visit() {
		let at = -1
		let best = 0
		let size = 10
		for (let i = 0; i < 81; i++) {
			if (values[i]) continue
			const mask = candidates(values, i)
			let n = 0
			for (let m = mask; m; m &= m - 1) n++
			if (!n) return 0
			if (n < size) {
				at = i
				best = mask
				size = n
				if (n === 1) break
			}
		}
		if (at < 0) return 1
		let count = 0
		for (const bit of bits) {
			if (!(bit & best)) continue
			values[at] = 32 - Math.clz32(bit)
			count += visit()
			if (count >= 2) break
		}
		values[at] = 0
		return count
	}
	return visit()
}

function logicalSolve(board, level) {
	const remaining = board.map((value, i) => value ? 0 : candidates(board, i))
	let blanks = board.filter(value => !value).length
	const filled = board.map(Boolean)
	const place = (i, bit) => {
		filled[i] = true
		remaining[i] = 0
		blanks--
		for (const j of peers[i]) remaining[j] &= ~bit
	}
	const remove = (cells, bit, except) => {
		let changed = false
		for (const i of cells) {
			if (except.includes(i) || !(remaining[i] & bit)) continue
			remaining[i] &= ~bit
			changed = true
		}
		return changed
	}
	function advanced() {
		for (const unit of units) {
			for (const bit of bits) {
				const cells = unit.filter(i => remaining[i] & bit)
				if (cells.length < 2) continue
				for (const id of memberships[cells[0]]) {
					const target = units[id]
					if (target !== unit && cells.every(i => memberships[i].includes(id)) &&
						remove(target, bit, cells)) return true
				}
			}
			for (const i of unit) {
				const mask = remaining[i]
				if (!mask || !single(mask & (mask - 1))) continue
				const pair = unit.filter(j => remaining[j] === mask)
				if (pair.length === 2 && remove(unit, mask, pair)) return true
			}
		}
		for (const [lines, crosses, coordinate] of [[rows, cols, i => i % 9], [cols, rows, i => Math.floor(i / 9)]]) {
			for (const bit of bits) {
				const matches = lines.map(line => line.filter(i => remaining[i] & bit))
				for (const a of range) {
					if (matches[a].length !== 2) continue
					const positions = matches[a].map(coordinate)
					for (let b = a + 1; b < 9; b++) {
						if (matches[b].length !== 2 || !matches[b].every((i, j) => coordinate(i) === positions[j])) continue
						const corners = [...matches[a], ...matches[b]]
						const first = remove(crosses[positions[0]], bit, corners)
						const second = remove(crosses[positions[1]], bit, corners)
						if (first || second) return true
					}
				}
			}
		}
		return false
	}
	while (blanks) {
		if (remaining.some((mask, i) => !filled[i] && !mask)) return false
		const naked = remaining.findIndex(single)
		if (naked >= 0) {
			place(naked, remaining[naked])
			continue
		}
		if (!level) return false
		let placed = false
		for (const unit of units) {
			for (const bit of bits) {
				const found = unit.filter(i => remaining[i] & bit)
				if (found.length !== 1) continue
				place(found[0], bit)
				placed = true
				break
			}
			if (placed) break
		}
		if (!placed && (level < 2 || !advanced())) return false
	}
	return true
}

export function grade(board) {
	return ['easy', 'medium', 'hard'].find((_, level) => logicalSolve(board, level))
}

export function canonical(givens, solution) {
	const keys = []
	for (let flip = 0; flip < 2; flip++) {
		for (let turn = 0; turn < 4; turn++) {
			const labels = new Map()
			let key = ''
			for (let i = 0; i < 81; i++) {
				let r = Math.floor(i / 9)
				let c = flip ? 8 - i % 9 : i % 9
				for (let t = 0; t < turn; t++) [r, c] = [c, 8 - r]
				const at = r * 9 + c
				if (!labels.has(solution[at])) labels.set(solution[at], labels.size + 1)
				key += `${labels.get(solution[at])}${givens[at] === '0' ? '0' : '1'}`
			}
			keys.push(key)
		}
	}
	return keys.sort()[0]
}
