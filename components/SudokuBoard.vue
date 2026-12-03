<template>
	<view class="board-frame">
		<view class="col-labels" aria-hidden="true">
			<text v-for="c in digits" :key="c" :class="{ active: selected >= 0 && col(selected) === c - 1 }">{{ c }}</text>
		</view>
		<view class="row-labels" aria-hidden="true">
			<text v-for="(label, r) in rowLabels" :key="label" :class="{ active: selected >= 0 && row(selected) === r }">{{ label }}</text>
		</view>
		<view class="board" aria-label="数独棋盘">
			<view class="grid">
				<view v-for="r in digits" :key="r" class="row" :class="{ division: r === 3 || r === 6 }">
					<button
						v-for="c in digits"
						:key="c"
						class="cell"
						hover-class="none"
						:class="{
							division: c === 3 || c === 6,
							selected: index(r, c) === selected,
							axis: selected >= 0 && (row(selected) === r - 1 || col(selected) === c - 1),
							'active-box': selected >= 0 && box(index(r, c)) === box(selected),
							matching: selected >= 0 && !!values[selected] && values[index(r, c)] === values[selected],
							fixed: givens[index(r, c)] !== '0',
							incorrect: errors.has(index(r, c)),
							'conflict-peer': conflictPeers.has(index(r, c))
						}"
						:aria-label="describe(r, c)"
						@click="emit('select', index(r, c))"
					>
						<text v-if="values[index(r, c)]" class="value">{{ values[index(r, c)] }}</text>
						<text v-if="errors.has(index(r, c)) || conflictPeers.has(index(r, c))" class="error" aria-hidden="true">
							{{ errors.has(index(r, c)) ? '×' : '!' }}
						</text>
					</button>
				</view>
			</view>
		</view>
	</view>
</template>

<script setup lang="ts">
	import { box, col, digits, row } from '../domain/sudoku'

	const props = defineProps<{
		givens: string
		values: number[]
		selected: number
		errors: Set<number>
		conflictPeers: Set<number>
	}>()
	const emit = defineEmits<{ select: [index: number] }>()
	const index = (r: number, c: number) => (r - 1) * 9 + c - 1
	const rowLabels = 'ABCDEFGHI'.split('')

	function describe(r: number, c: number) {
		const i = index(r, c)
		const value = props.values[i] || '空格'
		return `${rowLabels[r - 1]}${c}，${value}${props.givens[i] !== '0' ? '，原题' : props.values[i] ? '，填入' : ''}${props.errors.has(i) ? '，填错' : props.conflictPeers.has(i) ? '，与选中格重复' : ''}`
	}
</script>

<style lang="less" scoped>
	.board-frame {
		--board-line: ~"max(1px, calc(var(--board-size) / 360))";
		--box-line: ~"max(2px, calc(1.8 * var(--board-line)))";
		--outer-line: calc(2.25 * var(--board-line));
		display: grid;
		margin-block: 0.3em;
		grid-template-columns: var(--coordinates) minmax(0, 1fr);
		grid-template-rows: var(--coordinates) auto;
	}
	.col-labels, .row-labels {
		display: grid;
		place-items: center;
		font: 600 var(--coordinates)/1 monospace;
		> text { font-size: 0.7em; color: var(--rule); }
		> .active { font-weight: 900; color: var(--ink); }
	}
	.col-labels { grid-row: 1; grid-column: 2; grid-template-columns: repeat(9, 1fr); padding-inline: var(--outer-line); }
	.row-labels { grid-row: 2; grid-column: 1; grid-template-rows: repeat(9, 1fr); padding-block: var(--outer-line); }
	.board {
		grid-row: 2;
		grid-column: 2;
		position: relative;
		width: 100%;
		box-sizing: border-box;
		border: var(--outer-line) solid var(--ink);
		&::before { content: ''; display: block; padding-top: 100%; }
	}

	.grid { position: absolute; top: 0; right: 0; bottom: 0; left: 0; display: flex; flex-direction: column; }

	.row {
		display: flex;
		flex: 1 1 0;
		min-height: 0;
		&.division .cell::after { border-bottom: var(--box-line) solid var(--ink); }
		&:last-child .cell::after { border-bottom: 0; }
	}

	.cell {
		position: relative;
		flex: 1 1 0;
		min-width: 0;
		height: 100%;
		padding: 0;
		border-radius: 0;
		line-height: 1;
		display: flex;
		justify-content: center;
		align-items: center;
		background: transparent;
		&::after {
			top: 0;
			right: 0;
			bottom: 0;
			left: 0;
			width: auto;
			height: auto;
			transform: none;
			border: 0;
			border-radius: 0;
			border-right: var(--board-line) solid var(--rule);
			border-bottom: var(--board-line) solid var(--rule);
			pointer-events: none;
		}
		&.division::after { border-right: var(--box-line) solid var(--ink); }
		&:last-child::after { border-right: 0; }
		&.active-box { background: #f2f2f2; }
		&.axis { background: #e7e7e7; }
		&.matching { background: #d8d8d8; }
		&.conflict-peer, &.incorrect { background: #dedede; }
		&.selected { background: #ccc; }
		&.selected::before {
			content: '';
			position: absolute;
			top: 9%;
			right: 9%;
			bottom: 9%;
			left: 9%;
			border: calc(2 * var(--board-line)) solid var(--ink);
			pointer-events: none;
		}
	}

	.value {
		--digit-size: calc(var(--board-size) * 0.058);
		position: relative;
		font: 400 1em/1 monospace;
		font-size: var(--digit-size);
	}
	.cell:not(.fixed) .value { font-size: calc(var(--digit-size) + 2px); font-weight: 800; }
	.error { position: absolute; top: 11%; right: 12%; font: 900 1em/1 monospace; font-size: ~"max(0.6rem, calc(var(--board-size) * 0.023))"; }
</style>
