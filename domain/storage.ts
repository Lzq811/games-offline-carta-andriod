import { ref } from 'vue'
import { findPuzzle } from './catalog'
import { gomokuWinPoints } from './gomoku'
import { readIdiom, sharedSnapshot } from './idiom'
import type { IdiomGame } from './idiom'
import { idiomLevels, idiomStageCount } from './idiom-levels'
import type { IdiomLevel } from './idiom-levels'
import { newProgress, readProgress } from './sudoku'

const key = 'sudoku.progress.v1'
const gomokuStageKey = 'gomoku.stage.v1'
export const progress = ref(newProgress())
export const saveFailed = ref(false)
export const balanceReady = ref(false)
export const idiomGames = ref<Partial<Record<IdiomLevel, IdiomGame>>>({})
export const damagedIdiomLevels = ref<IdiomLevel[]>([])
let rawIdiom: unknown
let legacyIdiom: unknown
let rawIdiomLevels: Record<string, unknown> = {}
let loaded = false

function restoreIdiom(raw: unknown) {
	rawIdiom = raw
	legacyIdiom = raw
	rawIdiomLevels = {}
	if (raw && typeof raw === 'object' && 'version' in raw && raw.version === 2 && 'levels' in raw &&
		raw.levels && typeof raw.levels === 'object' && !Array.isArray(raw.levels)) {
		rawIdiomLevels = { ...raw.levels }
		legacyIdiom = 'legacy' in raw ? raw.legacy : undefined
	}
	const games: Partial<Record<IdiomLevel, IdiomGame>> = {}
	const damaged: IdiomLevel[] = []
	for (const level of idiomLevels) {
		if (!Object.prototype.hasOwnProperty.call(rawIdiomLevels, level)) continue
		const game = readIdiom(rawIdiomLevels[level])
		if (game && game.stage <= idiomStageCount && game.puzzle.version === 2) games[level] = game
		else damaged.push(level)
	}
	idiomGames.value = games
	damagedIdiomLevels.value = damaged
}

export function loadProgress(retry = false) {
	if (loaded && (!retry || balanceReady.value)) return balanceReady.value
	try {
		const stored: unknown = uni.getStorageSync(key)
		if (stored !== '' && stored !== null && stored !== undefined) {
			restoreIdiom(stored && typeof stored === 'object' && 'idiom' in stored ? stored.idiom : undefined)
			const restored = readProgress(stored, findPuzzle)
			if (!restored) {
				uni.showModal({
					title: '无法读取存档',
					content: '题库仍可使用。开始新局后将保存新的进度。',
					showCancel: false,
					confirmText: '知道了',
					confirmColor: '#111111'
				})
			} else {
				progress.value = restored
				balanceReady.value = true
			}
		} else {
			restoreIdiom(undefined)
			balanceReady.value = true
		}
		loaded = true
	} catch {
		uni.showModal({
			title: '无法读取存档',
			content: '暂时无法读取本机存档。请返回首页重试。',
			showCancel: false,
			confirmText: '知道了',
			confirmColor: '#111111'
		})
	}
	return balanceReady.value
}

export function persistProgress() {
	try {
		uni.setStorageSync(key, sharedSnapshot(progress.value, rawIdiom))
		loaded = true
		balanceReady.value = true
		saveFailed.value = false
	} catch {
		saveFailed.value = true
	}
}

export function saveIdiom(level: IdiomLevel, game: IdiomGame, points: number) {
	if (!balanceReady.value || damagedIdiomLevels.value.includes(level) || game.stage > idiomStageCount ||
		game.puzzle.version !== 2 || !readIdiom(game) || !Number.isSafeInteger(points)) return false
	const current = idiomGames.value[level]
	if (!current ? game.stage !== 1 || game.status !== 'playing' :
		current.status === 'cleared' ? game.stage !== current.stage + 1 || game.status !== 'playing' :
		game.stage !== current.stage) return false
	const levels = { ...rawIdiomLevels, [level]: game }
	const raw = { version: 2, levels, legacy: legacyIdiom }
	try {
		uni.setStorageSync(key, sharedSnapshot({ ...progress.value, points }, raw))
	} catch {
		return false
	}
	rawIdiom = raw
	rawIdiomLevels = levels
	idiomGames.value = { ...idiomGames.value, [level]: game }
	progress.value.points = points
	saveFailed.value = false
	return true
}

export function awardGomokuWin() {
	if (!balanceReady.value) return
	progress.value.points += gomokuWinPoints
	persistProgress()
}

export function readGomokuProgress(): { stage: number; completed: number } | null {
	try {
		const saved: unknown = uni.getStorageSync(gomokuStageKey)
		// Older installs only saved the current stage when advancing.
		if (typeof saved === 'number' && Number.isSafeInteger(saved) && saved >= 1) {
			return { stage: saved, completed: saved - 1 }
		}
		if (saved && typeof saved === 'object' && 'stage' in saved && 'completed' in saved) {
			const { stage, completed } = saved
			if (typeof stage === 'number' && Number.isSafeInteger(stage) && stage >= 1 &&
				typeof completed === 'number' && (completed === stage - 1 || completed === stage)) {
				return { stage, completed }
			}
		}
		return { stage: 1, completed: 0 }
	} catch {
		return null
	}
}

export function recordGomokuCompletion(stage: number) {
	const current = readGomokuProgress()
	if (!current || current.stage !== stage || current.completed === stage) return
	writeGomokuProgress(stage, stage)
}

export function saveGomokuStage(stage: number) {
	if (!Number.isSafeInteger(stage) || stage < 1) return false
	return writeGomokuProgress(stage, stage - 1)
}

function writeGomokuProgress(stage: number, completed: number) {
	try {
		uni.setStorageSync(gomokuStageKey, { stage, completed })
		return true
	} catch {
		return false
	}
}
