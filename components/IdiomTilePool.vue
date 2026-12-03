<template>
	<view class="tile-pool" :style="layout" aria-label="备选字牌">
		<button v-for="(char, id) in game.puzzle.tiles" :key="id" class="ink-button tile"
			:class="{ used: used.has(id) }" :aria-label="used.has(id) ? `${char}，已填` : char"
			:disabled="used.has(id) || game.status === 'cleared'" hover-class="none" @click="emit('tile', id)">
			<text aria-hidden="true">{{ char }}</text>
		</button>
	</view>
</template>

<script setup lang="ts">
	import { computed } from 'vue'
	import type { IdiomGame } from '../domain/idiom'

	const props = defineProps<{ game: IdiomGame }>()
	const emit = defineEmits<{ tile: [id: number] }>()
	const layout = computed(() => {
		const cols = Math.max(10, Math.ceil(props.game.puzzle.tiles.length / 3))
		return {
			'--tile-max': `${2.25 * 10 / cols}rem`,
			'--tile-fit': `calc((var(--content-width) - ${(cols - 1) * 3}px) / ${cols})`,
			gridTemplateColumns: `repeat(${cols}, minmax(0, min(var(--tile-max), var(--tile-fit))))`
		}
	})
	const used = computed(() => new Set(props.game.placed))
</script>

<style lang="less" scoped>
	.tile-pool {
		display: grid;
		justify-content: start;
		gap: 3px;
	}
	.tile {
		width: 100%;
		margin: 0;
		min-width: 0;
		min-height: 0;
		aspect-ratio: 15 / 14;
		padding: 0;
		font: 700 ~"min(1.1em, calc(min(var(--tile-max), var(--tile-fit)) * 0.56))/1" KaiTi, STKaiti, "Noto Sans CJK SC", system-ui, sans-serif;
	}
	.tile.used text { visibility: hidden; }
</style>
