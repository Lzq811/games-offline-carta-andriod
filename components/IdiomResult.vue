<template>
	<view class="result-backdrop">
		<view class="result-sheet" role="dialog" aria-modal="true" aria-label="通关成功">
			<view class="result-heading">
				<text class="result-title">第 {{ game.stage }} 关通关成功</text>
				<text class="reward">+{{ clearReward }} 积分</text>
			</view>
			<text v-if="game.stage === idiomStageCount" class="list-label">本档 5000 关已全部通关</text>
			<text class="list-label">本关成语</text>
			<scroll-view class="result-list" scroll-y>
				<view v-for="word in game.puzzle.words" :key="word.word" class="entry">
					<text class="word">{{ word.word }}</text>
					<view class="details">
						<text>拼音：{{ word.pinyin || '暂无' }}</text>
						<text>释义：{{ word.definition }}</text>
						<text>出处：{{ word.derivation || '暂无' }}</text>
						<text>例句：{{ word.example || '暂无' }}</text>
					</view>
				</view>
			</scroll-view>
			<view class="result-actions">
				<button class="ink-button compact" hover-class="none" @click="emit('home')">返回题库</button>
				<button v-if="game.stage < idiomStageCount" class="ink-button compact" hover-class="none"
					:disabled="loading" @click="emit('next')">{{ loading ? '读取中' : '下一关' }}</button>
			</view>
		</view>
	</view>
</template>

<script setup lang="ts">
	import { clearReward } from '../domain/sudoku'
	import { idiomStageCount } from '../domain/idiom-levels'
	import type { IdiomGame } from '../domain/idiom'

	defineProps<{ game: IdiomGame; loading: boolean }>()
	const emit = defineEmits<{ home: []; next: [] }>()
</script>

<style lang="less" scoped>
	.result-backdrop {
		position: fixed;
		inset: 0;
		z-index: 4;
		display: flex;
		align-items: center;
		justify-content: center;
		box-sizing: border-box;
		padding: calc(0.5rem + var(--status-bar-height, 0px)) 0.75rem calc(0.5rem + env(safe-area-inset-bottom, 0px));
		background: rgba(0, 0, 0, 0.44);
	}
	.result-sheet {
		display: flex;
		flex-direction: column;
		box-sizing: border-box;
		width: 100%;
		max-width: 31rem;
		height: 100%;
		max-height: 34rem;
		padding: 0.75rem;
		border: 3px solid var(--ink);
		background: var(--paper);
		font-size: 1rem;
	}
	.result-heading { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.35rem 0.7rem; }
	.result-title { font-size: 1.15em; font-weight: 750; }
	.reward { font: 700 0.85em monospace; }
	.list-label { margin: 0.55rem 0 0.25rem; color: var(--rule); font-size: 0.85em; }
	.result-list { flex: 1 1 auto; height: 0; min-height: 0; border-top: 1px solid var(--rule); }
	.entry {
		display: grid;
		grid-template-columns: 4.25em minmax(0, 1fr);
		gap: 0.45em;
		padding: 0.35rem 0;
		border-bottom: 1px solid var(--rule);
		font-size: 16px;
		font-weight: 400;
		line-height: 1.5;
	}
	.word { font-weight: 600; }
	.details { display: flex; flex-direction: column; gap: 0.18em; min-width: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
	.result-actions { display: flex; gap: 0.5rem; margin-top: 0.6rem; }
	.result-actions .compact { flex: 1; min-height: 2rem; }
</style>
