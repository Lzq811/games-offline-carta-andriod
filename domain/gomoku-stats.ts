import { gomokuLevels } from './gomoku'
import type { GomokuLevel, GomokuMode, GomokuResult, Stone } from './gomoku'

export type GomokuStatsKey = GomokuLevel | 'duo'
type Tally = { played: number; blackWins: number; whiteWins: number }
type Stats = Record<GomokuStatsKey, Tally>

const key = 'gomoku.stats.v1'
const modes = [...gomokuLevels, 'duo'] as const
const pending: { mode: GomokuStatsKey; winner: Stone | null }[] = []

function count(value: unknown): number {
	return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : 0
}

function readTally(value: unknown): Tally {
	const fields = value && typeof value === 'object' ? value as Record<string, unknown> : {}
	return { played: count(fields.played), blackWins: count(fields.blackWins), whiteWins: count(fields.whiteWins) }
}

export function readGomokuStats(): Stats | null {
	let saved: unknown
	try {
		saved = uni.getStorageSync(key)
	} catch {
		return null
	}
	const fields = saved && typeof saved === 'object' ? saved as Record<string, unknown> : {}
	const stats = {} as Stats
	for (const mode of modes) stats[mode] = readTally(fields[mode])
	for (const { mode, winner } of pending) {
		const tally = stats[mode]
		tally.played++
		if (winner === 1) tally.blackWins++
		if (winner === 2) tally.whiteWins++
	}
	if (pending.length) {
		try {
			uni.setStorageSync(key, stats)
			pending.length = 0
		} catch {
			// Keep unsaved results for the next storage attempt.
		}
	}
	return stats
}

export function recordGomokuResult(mode: GomokuMode, result: GomokuResult) {
	pending.push({ mode: mode.mode === 'solo' ? mode.level : 'duo', winner: result.winner })
	readGomokuStats()
}

export function retryGomokuStats() {
	if (pending.length) readGomokuStats()
}
