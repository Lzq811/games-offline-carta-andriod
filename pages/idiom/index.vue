<template>
	<view class="screen idiom-screen">
		<scroll-view v-if="idiomGame && !loadMessage" class="screen-scroll" :scroll-y="!cleared" :aria-hidden="cleared">
			<view class="game-layout">
				<view class="play-area">
					<view class="header">
						<text>{{ idiomLabels[level] }} / 第{{ idiomGame.stage }}关</text>
						<text class="balance">共{{ points }}积分</text>
					</view>
					<IdiomBoard :game="idiomGame" @select="cell => act({ type: 'select', cell })" />
					<view class="dock">
						<view class="tools">
							<button class="ink-button compact" :disabled="cleared" hover-class="none" @click="home">返回</button>
							<button class="ink-button compact" hover-class="none" :disabled="confirming || cleared"
								@click="requestHint">提示</button>
							<button class="ink-button compact" hover-class="none" :disabled="!canClear"
								@click="act({ type: 'clear' })">清除</button>
						</view>
						<IdiomTilePool :game="idiomGame" @tile="tile => act({ type: 'place', tile })" />
					</view>
				</view>
			</view>
		</scroll-view>
		<view v-else-if="loadMessage" class="load-error" role="status">
			<text>{{ loadMessage }}</text>
			<button v-if="!damaged" class="ink-button compact" hover-class="none" @click="open(true)">重试</button>
			<button class="ink-button compact" hover-class="none" @click="home">返回题库</button>
		</view>
		<view v-else-if="loading" class="load-error" role="status"><text>正在读取题目</text></view>

		<IdiomResult v-if="idiomGame && cleared" :game="idiomGame" :loading="loading" @home="home" @next="nextStage" />
	</view>
</template>

<script setup lang="ts">
	import { computed, ref } from 'vue'
	import { onLoad, onShow, onUnload } from '@dcloudio/uni-app'
	import IdiomBoard from '../../components/IdiomBoard.vue'
	import IdiomResult from '../../components/IdiomResult.vue'
	import IdiomTilePool from '../../components/IdiomTilePool.vue'
	import { canEdit, hintTarget, newIdiom, playIdiom } from '../../domain/idiom'
	import type { IdiomAction } from '../../domain/idiom'
	import { idiomLabels, idiomStageCount, isIdiomLevel } from '../../domain/idiom-levels'
	import type { IdiomLevel } from '../../domain/idiom-levels'
	import { loadIdiomPuzzle } from '../../domain/idiom-loader'
	import { balanceReady, damagedIdiomLevels, idiomGames, loadProgress, progress, saveIdiom } from '../../domain/storage'
	import { hintCost } from '../../domain/sudoku'

	const level = ref<IdiomLevel>('student')
	const idiomGame = computed(() => idiomGames.value[level.value])
	const points = computed(() => progress.value.points)
	const damaged = computed(() => damagedIdiomLevels.value.includes(level.value))
	const loadMessage = ref('')
	const loading = ref(false)
	const confirming = ref(false)
	const cleared = computed(() => !loadMessage.value && idiomGame.value?.status === 'cleared')
	const canClear = computed(() => {
		const game = idiomGame.value
		return !!game && !confirming.value && canEdit(game, game.selected) && game.placed[game.selected] !== null
	})
	let navigating = false
	let disposed = false

	onLoad(query => {
		const requested = query?.level
		if (isIdiomLevel(requested)) level.value = requested
	})
	onShow(() => { open() })
	onUnload(() => { disposed = true })

	async function open(retry = false) {
		if (loading.value) return
		if (!loadProgress(retry)) {
			loadMessage.value = '暂时无法读取共享积分，请重试。'
		} else if (damaged.value) {
			loadMessage.value = '无法读取成语接龙存档。原存档和积分已保留。'
		} else {
			loadMessage.value = ''
			if (!idiomGame.value) {
				const message = await start(1)
				if (!disposed) loadMessage.value = message
			}
		}
	}

	async function start(stage: number) {
		loading.value = true
		try {
			const puzzle = await loadIdiomPuzzle(level.value, stage)
			if (disposed) return ''
			return saveIdiom(level.value, newIdiom(stage, puzzle), points.value) ? '' : '未能保存，请重试。'
		} catch {
			return '暂时无法读取本地题库，请重试。'
		} finally {
			loading.value = false
		}
	}

	function act(action: IdiomAction) {
		const game = idiomGame.value
		if (!game || !balanceReady.value || loadMessage.value ||
			(confirming.value && action.type !== 'hint')) return
		const next = playIdiom(game, action, points.value)
		if (next && !saveIdiom(level.value, next.game, next.points)) toast('未能保存，请重试')
	}

	function requestHint() {
		const game = idiomGame.value
		if (!game || confirming.value || hintTarget(game) < 0) return
		const cost = hintCost(game.hintsUsed)
		if (points.value < cost) {
			toast('积分不足')
			return
		}
		confirming.value = true
		uni.showModal({
			title: '填入一个正确字',
			content: `第 ${game.hintsUsed + 1} 次提示将消耗 ${cost} 积分。`,
			cancelText: '取消',
			confirmText: '使用提示',
			confirmColor: '#111111',
			success: result => {
				if (result.confirm && game === idiomGame.value) act({ type: 'hint', cost })
			},
			complete: () => { confirming.value = false }
		})
	}

	async function nextStage() {
		const game = idiomGame.value
		if (!game || game.status !== 'cleared' || game.stage >= idiomStageCount || loading.value) return
		const message = await start(game.stage + 1)
		if (message && !disposed) toast(message)
	}

	function toast(title: string) {
		uni.showToast({ title, icon: 'none' })
	}

	function home() {
		if (navigating) return
		navigating = true
		uni.navigateBack({
			fail: () => uni.reLaunch({ url: '/pages/idiom/levels' }),
			complete: () => { navigating = false }
		})
	}
</script>

<style lang="less" scoped>
	.idiom-screen {
		--body-size: ~"max(0.875rem, 3.2vmin)";
		--content-width: calc(100vw - 2 * var(--gutter));
		--top-space: calc(0.35em + var(--status-bar-height, 0px));
		--bottom-space: calc(0.35em + env(safe-area-inset-bottom, 0px));
	}
	.game-layout {
		box-sizing: border-box;
		min-height: var(--window-height);
		display: flex;
		flex-direction: column;
		padding: var(--top-space) 0 var(--bottom-space);
	}
	.play-area {
		width: ~"min(100%, var(--content-width))";
		margin: auto;
	}
	.header {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		flex-wrap: wrap;
		gap: 0.25em 0.5em;
		padding-bottom: 0.65em;
		font-size: 0.9em;
		line-height: 1.4;
	}
	.balance { padding: 0 0.25em; border: var(--line) solid var(--ink); white-space: nowrap; }
	.dock { display: flex; flex-direction: column; gap: 0.45em; padding-top: 0.5em; }
	.tools { display: flex; flex-flow: row nowrap; gap: 0.5em; }
	.tools > .compact {
		flex: 1 1 0%;
		width: 0;
		min-width: 0;
		margin: 0;
		min-height: ~"max(1.75rem, 1.5em)";
		padding-inline: 0.3em;
	}
	.load-error { display: grid; gap: 0.75em; justify-items: center; padding: var(--top-space) var(--gutter) var(--bottom-space); text-align: center; }
	@media (orientation: landscape) {
		.idiom-screen {
			--content-width: ~"min(59vw, max(16rem, calc(var(--window-height) - var(--top-space) - var(--bottom-space) - 9em)))";
		}
	}
</style>
