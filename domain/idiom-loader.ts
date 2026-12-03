import { decodeIdiomPuzzle, shardFirst } from './idiom-shard'
import type { IdiomLevel } from './idiom-levels'

let cached: { path: string; raw: unknown } | undefined

function readLocal(path: string): Promise<unknown> {
	// #ifdef APP-PLUS
	return new Promise((resolve, reject) => {
		plus.io.resolveLocalFileSystemURL(`_www/${path}`, entry => {
			const fileEntry = entry as unknown as PlusIoFileEntry
			if (!fileEntry.isFile) return reject(new Error('Not a file'))
			fileEntry.file(file => {
				const reader = new plus.io.FileReader()
				reader.onerror = reject
				reader.onabort = reject
				reader.onload = () => {
					try { resolve(JSON.parse(reader.result ?? '')) } catch (error) { reject(error) }
				}
				reader.readAsText(file, 'utf-8')
			}, reject)
		}, reject)
	})
	// #endif
	// #ifdef H5
	const url = new URL(path, document.baseURI)
	return fetch(url).then(response => {
		if (!response.ok) throw new Error('Cannot load shard')
		return response.json()
	})
	// #endif
	// #ifndef APP-PLUS || H5
	return Promise.reject(new Error('Unsupported platform'))
	// #endif
}

export async function loadIdiomPuzzle(level: IdiomLevel, stage: number) {
	const path = `static/idiom/${level}/${shardFirst(stage)}.json`
	const raw = cached?.path === path ? cached.raw : await readLocal(path)
	try {
		const puzzle = decodeIdiomPuzzle(raw, level, stage)
		cached = { path, raw }
		return puzzle
	} catch (error) {
		if (cached?.path === path) cached = undefined
		throw error
	}
}
