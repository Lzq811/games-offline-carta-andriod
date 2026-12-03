import { readFileSync, writeFileSync } from 'node:fs'
import { createIndex, generatorVersion, tryPuzzle, wordCount } from '../domain/idiom-generator.ts'

const lexicon = new URL('../data/idiom/lexicon.json', import.meta.url)
const entries = JSON.parse(readFileSync(lexicon, 'utf8'))
const index = createIndex(entries)
const fallback = []
for (let count = 4; count <= 8; count++) {
	const first = 1 + (count - 4) * 8
	for (const stage of [first, first + 2, first + 5, first + 7]) {
		let puzzle
		for (let salt = 100; salt < 500 && !puzzle; salt++) puzzle = tryPuzzle(stage, entries, index, salt)
		if (!puzzle || wordCount(stage) !== count) throw new Error(`Cannot build fallback for stage ${stage}`)
		fallback.push(puzzle)
	}
}
const lines = fallback.map(puzzle => `\t\t${JSON.stringify(puzzle)}`)
writeFileSync(new URL('../data/idiom/generated.json', import.meta.url),
	`{\n\t"version": ${generatorVersion},\n\t"index": ${JSON.stringify(index)},\n\t"fallback": [\n${lines.join(',\n')}\n\t]\n}\n`)
console.log(`${entries.length} idioms; ${fallback.length} fallback puzzles`)
