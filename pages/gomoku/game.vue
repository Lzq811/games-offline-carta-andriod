<template>
	<view class="screen match">
		<scroll-view class="screen-scroll" scroll-y>
			<view class="match-layout">
				<view class="play-area">
					<template v-if="game">
						<view class="header">
							<text class="mode">第 {{ stage }} 关 · {{ modeLabel }}</text>
							<text class="folio">{{ balanceReady ? `共 ${progress.points} 积分` : '共享积分不可用' }}</text>
						</view>
						<text class="status" role="status">{{ status }}</text>
						<text v-if="saveFailed && balanceReady" class="notice" role="status">积分尚未保存到本机。</text>
						<GomokuBoard :board="game.board" :last="game.last" :win-line="winLine" :locked="locked" @place="place" />
						<view class="dock">
							<button class="ink-button compact" hover-class="none" @click="requestExit">返回</button>
							<button class="ink-button compact" hover-class="none" :disabled="!game.result || settling || leaving" @click="nextStage">下一关</button>
						</view>
					</template>
					<template v-else>
						<text class="status" role="status">{{ unavailable }}</text>
						<button class="ink-button" hover-class="none" @click="requestExit">返回玩法选择</button>
					</template>
				</view>
			</view>
		</scroll-view>
	</view>
</template>

<script setup lang="ts">
	import { computed, ref, shallowRef } from 'vue'
	import { onBackPress, onHide, onLoad, onShow, onUnload } from '@dcloudio/uni-app'
	import GomokuBoard from '../../components/GomokuBoard.vue'
	import { gomokuLabels, newGomoku, parseGomokuMode, playGomokuMove } from '../../domain/gomoku'
	import type { GomokuGame, GomokuMode } from '../../domain/gomoku'
	import { chooseGomokuMove } from '../../domain/gomoku-ai'
	import { recordGomokuResult, retryGomokuStats } from '../../domain/gomoku-stats'
	import {
		awardGomokuWin, balanceReady, loadProgress, persistProgress, progress,
		readGomokuProgress, recordGomokuCompletion, saveFailed, saveGomokuStage
	} from '../../domain/storage'

	const game = shallowRef<GomokuGame | null>(null)
	const unavailable = ref('无法打开对局。')
	const confirming = ref(false)
	const settling = ref(false)
	const visible = ref(false)
	const foreground = ref(true)
	const leaving = ref(false)
	const earnedPoints = ref(0)
	const stage = ref(1)
	let mode: GomokuMode | null = null
	let task: { cancelled: boolean } | null = null

	const modeLabel = computed(() => game.value?.mode === 'solo' ? `人机 · ${gomokuLabels[game.value.level]}` : '双人对战')
	const computerTurn = computed(() => game.value?.mode === 'solo' && game.value.turn === 2 && !game.value.result)
	const locked = computed(() => !visible.value || !foreground.value || leaving.value || confirming.value ||
		!game.value || Boolean(game.value.result) || computerTurn.value)
	const winLine = computed(() => {
		const result = game.value?.result
		return result?.winner ? result.line : []
	})
	const resultLabel = computed(() => {
		const current = game.value
		if (!current?.result) return ''
		if (!current.result.winner) return '平局'
		if (current.mode === 'duo') return current.result.winner === 1 ? '黑棋获胜' : '白棋获胜'
		return current.result.winner === 1 ? '你赢了' : '电脑获胜'
	})
	const status = computed(() => {
		const current = game.value
		if (!current) return ''
		if (!current.result) return computerTurn.value ? '白棋 · 电脑思考中' : current.turn === 1 ? '黑棋落子' : '白棋落子'
		return earnedPoints.value ? `${resultLabel.value} · +${earnedPoints.value} 积分` : resultLabel.value
	})

	onLoad(query => {
		mode = parseGomokuMode(query?.mode, query?.level)
		if (mode?.mode === 'solo' && !loadProgress()) {
			unavailable.value = '共享积分不可用，请返回后重试。'
		} else if (mode) {
			const saved = readGomokuProgress()
			if (saved === null) {
				unavailable.value = '无法读取关卡号，请返回后重试。'
			} else {
				stage.value = saved.stage
				game.value = newGomoku(mode)
			}
		}
		uni.$on('sudoku:app-show', onAppShow)
		uni.$on('sudoku:app-hide', onAppHide)
	})
	onShow(() => {
		visible.value = true
		resume()
	})
	onHide(() => {
		visible.value = false
		cancelComputer()
		retrySave()
	})
	onUnload(() => {
		visible.value = false
		cancelComputer()
		retrySave()
		game.value = null
		uni.$off('sudoku:app-show', onAppShow)
		uni.$off('sudoku:app-hide', onAppHide)
	})
	onBackPress(({ from }) => {
		if (leaving.value || from === 'navigateBack') return false
		requestExit()
		return true
	})

	function retrySave() {
		if (balanceReady.value && saveFailed.value) persistProgress()
		if (game.value?.result) recordGomokuCompletion(stage.value)
		retryGomokuStats()
	}

	function onAppShow() {
		foreground.value = true
		resume()
	}

	function onAppHide() {
		foreground.value = false
		cancelComputer()
		retrySave()
	}

	function resume() {
		if (!visible.value || !foreground.value) return
		retrySave()
		startComputer()
	}

	function cancelComputer() {
		if (task) task.cancelled = true
		task = null
	}

	function startComputer() {
		const snapshot = game.value
		if (!snapshot || snapshot.mode !== 'solo' || !computerTurn.value || task ||
			!visible.value || !foreground.value || leaving.value || confirming.value) return
		const currentTask = { cancelled: false }
		task = currentTask
		void chooseGomokuMove(snapshot, snapshot.level, { cancelled: () => currentTask.cancelled })
			.then(index => {
				if (task !== currentTask || !visible.value || !foreground.value || leaving.value ||
					confirming.value || game.value !== snapshot) return
				if (index !== null) commit(index)
			})
			.finally(() => { if (task === currentTask) task = null })
	}

	function commit(index: number) {
		if (!game.value) return
		const outcome = playGomokuMove(game.value, index)
		if (!outcome) return
		game.value = outcome.next
		if (outcome.earned) {
			earnedPoints.value = outcome.earned
			awardGomokuWin()
		}
		if (outcome.next.result) {
			recordGomokuCompletion(stage.value)
			recordGomokuResult(outcome.next, outcome.next.result)
			showResult()
		}
	}

	function showResult() {
		settling.value = true
		uni.showModal({
			title: resultLabel.value,
			content: earnedPoints.value
				? `第 ${stage.value} 关结束，获得 ${earnedPoints.value} 积分。${saveFailed.value ? '积分尚未保存到本机。' : ''}`
				: `第 ${stage.value} 关结束。`,
			showCancel: false,
			confirmText: '知道了',
			confirmColor: '#111111',
			complete: () => { settling.value = false }
		})
	}

	function place(index: number) {
		if (locked.value) return
		commit(index)
		startComputer()
	}

	function leave() {
		leaving.value = true
		cancelComputer()
		retrySave()
		const pages = getCurrentPages()
		const openLobby = () => {
			uni.reLaunch({
				url: '/pages/gomoku/index',
				fail: () => {
					leaving.value = false
					resume()
					uni.showToast({ title: '未能返回，请重试', icon: 'none' })
				}
			})
		}
		if (pages[pages.length - 2]?.route === 'pages/gomoku/index') {
			uni.navigateBack({ delta: 1, animationType: 'none', fail: openLobby })
		} else {
			openLobby()
		}
	}

	function nextStage() {
		if (!mode || !game.value?.result || confirming.value || settling.value || leaving.value) return
		const next = stage.value + 1
		if (!saveGomokuStage(next)) {
			uni.showToast({ title: '未能保存关卡号，请重试', icon: 'none' })
			return
		}
		cancelComputer()
		stage.value = next
		game.value = newGomoku(mode)
		earnedPoints.value = 0
		retrySave()
	}

	function requestExit() {
		if (confirming.value || settling.value || leaving.value) return
		if (game.value?.moves === 0) return leave()
		confirmIfPlaying('退出本局？', '退出后不会保留棋局。', '退出', leave)
	}

	function confirmIfPlaying(title: string, content: string, confirmText: string, action: () => void) {
		if (confirming.value || leaving.value) return
		if (!game.value || game.value.result) return action()
		confirming.value = true
		cancelComputer()
		let confirmed = false
		uni.showModal({
			title,
			content,
			confirmText,
			cancelText: '取消',
			confirmColor: '#111111',
			success: ({ confirm }) => { confirmed = confirm },
			complete: () => {
				if (confirmed) {
					// Let the modal finish its close callback before navigating.
					setTimeout(() => {
						confirming.value = false
						action()
						resume()
					}, 0)
				} else {
					confirming.value = false
					resume()
				}
			}
		})
	}
</script>

<style lang="less" scoped>
	.match {
		--body-size: ~"max(0.875rem, 2.45vmin)";
		--top: calc(0.6em + var(--status-bar-height, 0px));
		--bottom: calc(0.6em + env(safe-area-inset-bottom, 0px));
		--board-size: ~"min(92vw, max(15rem, calc(var(--window-height) - var(--top) - var(--bottom) - 8.5em)))";
	}
	.match-layout {
		box-sizing: border-box;
		min-height: var(--window-height);
		display: flex;
		flex-direction: column;
		padding: var(--top) 0 var(--bottom);
	}
	.play-area { width: var(--board-size); margin: auto; }
	.header {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		flex-wrap: wrap;
		gap: 0.25em 0.55em;
		border-bottom: var(--line) solid var(--ink);
		padding-bottom: 0.35em;
	}
	.mode { font-weight: 800; }
	.folio { font: 400 0.86em/1.4 monospace; color: var(--rule); }
	.status { display: block; margin: 0.45em 0 0.65em; font-weight: 750; }
	.notice { display: block; margin-bottom: 0.55em; font-size: 0.86em; font-weight: 750; }
	.dock { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.5em; margin-top: 0.65em; }
</style>
