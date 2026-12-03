<template>
	<view class="idiom-board" :style="layout" aria-label="成语填字棋盘">
		<button v-for="(cell, i) in game.puzzle.cells" :key="i" class="ink-button square"
			:class="{ linked: linked.has(i), given: cell.fixed }"
			:style="{ gridArea: `${cell.row + 1} / ${cell.col + 1}` }"
			:aria-label="cellLabel(i)" :aria-pressed="i === game.selected"
			:disabled="game.status === 'cleared'" hover-class="none" @click="emit('select', i)">
			<text>{{ valueAt(game, i) }}</text>
			<text v-if="wrongAt(game, i)" class="mark" aria-hidden="true">!</text>
			<text v-else-if="game.hinted.includes(i)" class="mark hint-mark" aria-hidden="true">示</text>
		</button>
	</view>
</template>

<script setup lang="ts">
	import { computed } from 'vue'
	import { valueAt, wrongAt } from '../domain/idiom'
	import type { IdiomGame } from '../domain/idiom'

	const props = defineProps<{ game: IdiomGame }>()
	const emit = defineEmits<{ select: [cell: number] }>()
	const layout = computed(() => {
		const { rows, cols } = props.game.puzzle
		const span = Math.max(rows, cols)
		return {
			'--cell-size': `min(2.9rem, calc((var(--board-size) - ${(span - 1) * 3}px) / ${span}))`,
			gridTemplateColumns: `repeat(${cols}, var(--cell-size))`,
			gridTemplateRows: `repeat(${rows}, var(--cell-size))`
		}
	})
	const linked = computed(() => new Set(props.game.puzzle.words
		.filter(word => word.cells.includes(props.game.selected)).flatMap(word => word.cells)))

	function cellLabel(i: number) {
		const cell = props.game.puzzle.cells[i]
		const value = valueAt(props.game, i) || '空格'
		const state = cell.fixed ? '，已知字' : props.game.hinted.includes(i) ? '，提示字' :
			wrongAt(props.game, i) ? '，填错' : ''
		return `第${cell.row + 1}行第${cell.col + 1}列，${value}${state}`
	}
</script>

<style lang="less" scoped>
	.idiom-board {
		--board-size: ~"min(24rem, calc(var(--content-width) * 0.9))";
		display: grid;
		width: var(--board-size);
		aspect-ratio: 1;
		place-content: center;
		gap: 3px;
		margin: 0 auto;
		font-size: ~"min(1.4em, 1.85rem, calc(var(--cell-size) * 0.68))";
	}
	.square {
		position: relative;
		width: 100%;
		height: 100%;
		min-height: 0;
		min-width: 0;
		padding: 0;
		border-color: var(--rule);
		font: inherit;
		font-family: KaiTi, STKaiti, "Noto Sans CJK SC", system-ui, sans-serif;
	}
	.square.linked { background: var(--guide); }
	.square.given { font-weight: 800; }
	.square[aria-pressed="true"] { box-shadow: inset 0 0 0 1px var(--ink); }
	.mark {
		position: absolute;
		inset: auto 0.14em 0.1em auto;
		color: var(--ink);
		font: 800 0.45em/1 system-ui, sans-serif;
		text-decoration: none;
	}
	.hint-mark { font-weight: 600; }
</style>
