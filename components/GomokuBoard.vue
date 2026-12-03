<template>
	<view class="gomoku-board" role="group" aria-label="15乘15五子棋棋盘">
		<view class="rules" aria-hidden="true">
			<view v-for="(position, i) in lines" :key="`row-${i}`" class="rule horizontal" :style="{ top: position }" />
			<view v-for="(position, i) in lines" :key="`col-${i}`" class="rule vertical" :style="{ left: position }" />
		</view>
		<button
			v-for="(cell, index) in board"
			:key="index"
			class="intersection"
			:class="{ winning: winning.has(index) }"
			:aria-label="cellLabel(index, cell)"
			:disabled="locked || cell !== 0"
			hover-class="none"
			@click="emit('place', index)"
		>
			<view v-if="cell" class="stone" :class="{ black: cell === 1 }" aria-hidden="true">
				<view v-if="index === last" class="stamp" />
			</view>
			<view v-else-if="starPoints.has(index)" class="star-point" aria-hidden="true" />
		</button>
	</view>
</template>

<script setup lang="ts">
	import { computed } from 'vue'
	import { at, boardSize, coordinates } from '../domain/gomoku'
	import type { Cell } from '../domain/gomoku'

	const props = defineProps<{ board: Cell[]; locked: boolean; last: number | null; winLine: number[] }>()
	const emit = defineEmits<{ place: [index: number] }>()
	const lines = Array.from({ length: boardSize }, (_, i) => `${(i + 0.5) * 100 / boardSize}%`)
	const starPoints = new Set([at(3, 3), at(3, 11), at(7, 7), at(11, 3), at(11, 11)])
	const winning = computed(() => new Set(props.winLine))

	function cellLabel(index: number, cell: Cell) {
		const [row, column] = coordinates(index)
		return `${row + 1}行${column + 1}列${cell === 1 ? '黑子' : cell === 2 ? '白子' : '空位'}`
	}
</script>

<style lang="less" scoped>
	.gomoku-board {
		position: relative;
		width: 100%;
		height: var(--board-size);
		display: grid;
		grid-template-rows: repeat(15, minmax(0, 1fr));
		grid-template-columns: repeat(15, minmax(0, 1fr));
		background: var(--paper);
		outline: var(--line) solid var(--ink);
		outline-offset: calc(-1 * var(--line));
	}
	.rules { position: absolute; top: 0; right: 0; bottom: 0; left: 0; pointer-events: none; }
	.rule { position: absolute; background: var(--rule); }
	.horizontal { left: calc(100% / 30); right: calc(100% / 30); height: var(--line); transform: translateY(-50%); }
	.vertical { top: calc(100% / 30); bottom: calc(100% / 30); width: var(--line); transform: translateX(-50%); }
	.intersection, .intersection[disabled] {
		position: relative;
		display: grid;
		place-items: center;
		min-width: 0;
		min-height: 0;
		margin: 0;
		padding: 0;
		border: 0;
		border-radius: 0;
		background: transparent;
		opacity: 1;
	}
	.intersection::after { border: 0; }
	.star-point {
		width: 23%;
		height: 23%;
		min-width: 3px;
		min-height: 3px;
		border-radius: 50%;
		background: var(--ink);
		pointer-events: none;
	}
	.stone {
		box-sizing: border-box;
		width: 79%;
		height: 79%;
		border: ~"max(2px, var(--line))" solid var(--ink);
		border-radius: 50%;
		background: var(--paper);
		display: grid;
		place-items: center;
	}
	.stone.black { background: var(--ink); }
	.stamp { width: 30%; height: 30%; background: var(--ink); }
	.black .stamp { background: var(--paper); }
	.winning::before {
		content: '';
		position: absolute;
		top: 6%;
		left: 6%;
		width: 19%;
		height: 19%;
		border-top: var(--line) solid var(--ink);
		border-left: var(--line) solid var(--ink);
		pointer-events: none;
	}
</style>
