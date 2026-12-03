import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { countSolutions, createIndex, isHan, tryPuzzle, wordCount } from '../domain/idiom-generator.ts'
import { idiomBankVersion, idiomLevels, idiomShardSize, idiomStageCount } from '../domain/idiom-levels.ts'
import { decodeIdiomPuzzle } from '../domain/idiom-shard.ts'

const verify = process.argv.includes('--verify')
const [dictionaryPath, requested] = process.argv.slice(2).filter(arg => arg !== '--verify')
if (!dictionaryPath || (requested && !idiomLevels.includes(requested))) {
	throw new Error('Usage: node scripts/generate-idiom-shards.mjs <jieba-dict.txt> [student|advanced|expert] [--verify]')
}
const source = name => readFileSync(new URL(`../data/idiom/${name}`, import.meta.url), 'utf8')
const output = fileURLToPath(new URL('../static/idiom/', import.meta.url))
const frequencyData = readFileSync(dictionaryPath)
if (createHash('sha256').update(frequencyData).digest('hex') !== '7197c3211ddd98962b036cdf40324d1ea2bfaa12bd028e68faa70111a88e12a8') {
	throw new Error('Unexpected Jieba dictionary; use the documented v0.42.1 file')
}
const frequencies = new Map()
const characters = new Map()
for (const line of frequencyData.toString('utf8').split(/\r?\n/)) {
	const [word, raw] = line.split(' ')
	const frequency = Number(raw)
	if (!frequency) continue
	if (word.length === 4) frequencies.set(word, frequency)
	for (const char of word) characters.set(char, (characters.get(char) ?? 0) + frequency)
}
const dictionary = new Map()
const sourceRows = JSON.parse(source('idiom.json'))
for (const { word, explanation, derivation, example, pinyin } of sourceRows) {
	if (typeof word !== 'string' || word.length !== 4 || ![...word].every(isHan) ||
		typeof explanation !== 'string' || !explanation.trim() || explanation.trim() === '无' ||
		dictionary.has(word)) continue
	dictionary.set(word, { word, definition: explanation, derivation: derivation ?? '', example: example ?? '', pinyin: pinyin ?? '' })
}
const expert = [...dictionary.values()]
const studentWords = new Set(source('student.txt').split(/\r?\n/)
	.flatMap(line => line.split(/[、，,]|——/).map(token => token.trim()))
	.filter(word => word.length === 4 && [...word].every(isHan)))
const student = [...studentWords].filter(word => dictionary.has(word)).map(word => dictionary.get(word))
const score = word => [...word].reduce((sum, char) => sum + Math.log1p(characters.get(char) ?? 0), 0)
const advanced = expert.map(entry => ({
	entry, frequency: frequencies.get(entry.word) ?? 0, score: score(entry.word)
})).sort((a, b) => b.frequency - a.frequency || b.score - a.score ||
	(a.entry.word < b.entry.word ? -1 : 1)).slice(0, Math.floor(expert.length / 2)).map(item => item.entry)
const levels = { student, advanced, expert }
console.log(`Eligible words: student=${student.length}, advanced=${advanced.length}, expert=${expert.length}`)
console.log(`Unmatched student tokens: ${[...studentWords].filter(word => !dictionary.has(word)).join('、')}`)

for (const level of requested ? [requested] : idiomLevels) {
	const entries = levels[level]
	const index = createIndex(entries)
	const levelSeed = idiomLevels.indexOf(level) + 1
	const fingerprints = new Set()
	const vocabulary = new Set()
	let maxTiles = 0
	const folder = resolve(output, level)
	const permitted = new Set(entries.map(entry => entry.word))
	if (!verify) mkdirSync(folder, { recursive: true })
	for (let first = 1; first <= idiomStageCount; first += idiomShardSize) {
		const path = resolve(folder, `${first}.json`)
		const raw = verify ? JSON.parse(readFileSync(path, 'utf8')) : null
		const words = []
		const ids = new Map()
		const puzzles = []
		for (let stage = first; stage < first + idiomShardSize; stage++) {
			const digest = createHash('sha256').update(`${level}:${stage}`).digest()
			const count = stage < 33 ? wordCount(stage) : 8 + (digest.readUInt32LE(0) % 5)
			if (verify) {
				const puzzle = decodeIdiomPuzzle(raw, level, stage)
				const fingerprint = puzzle.words.map(item => item.word).sort().join('|')
				if (puzzle.words.length !== count || fingerprints.has(fingerprint) ||
					puzzle.words.some(word => !permitted.has(word.word) ||
						['definition', 'derivation', 'example', 'pinyin'].some(field => dictionary.get(word.word)[field] !== word[field])) ||
					countSolutions(puzzle, entries, index) !== 1) throw new Error(`Invalid ${level} stage ${stage}`)
				fingerprints.add(fingerprint)
				for (const word of puzzle.words) vocabulary.add(word.word)
				maxTiles = Math.max(maxTiles, puzzle.tiles.length)
				continue
			}
			let puzzle
			for (let attempt = 0; attempt < 150 && !puzzle; attempt++) {
				const candidate = tryPuzzle(stage, entries, index, levelSeed * 100000 + attempt, { count })
				if (!candidate) continue
				const fingerprint = candidate.words.map(item => item.word).sort().join('|')
				if (fingerprints.has(fingerprint)) continue
				fingerprints.add(fingerprint)
				puzzle = candidate
			}
			if (!puzzle) throw new Error(`Cannot generate ${level} stage ${stage} (${count} words)`)
			maxTiles = Math.max(maxTiles, puzzle.tiles.length)
			puzzles.push([
				puzzle.rows, puzzle.cols, puzzle.cells.map(cell => (cell.row * puzzle.cols + cell.col) * 2 + Number(cell.fixed)),
				puzzle.words.map(word => {
					vocabulary.add(word.word)
					if (!ids.has(word.word)) {
						ids.set(word.word, words.length)
						words.push([word.word, word.definition, word.pinyin, word.derivation, word.example])
					}
					return [ids.get(word.word), ...word.cells]
				}), puzzle.tiles.join('')
			])
		}
		if (!verify) {
			writeFileSync(`${path}.tmp`, JSON.stringify({ version: idiomBankVersion, level, first, words, puzzles }))
			renameSync(`${path}.tmp`, path)
		}
		console.log(`${level}: ${first}-${first + idiomShardSize - 1}; used ${vocabulary.size} words; max ${maxTiles} tiles`)
	}
}
