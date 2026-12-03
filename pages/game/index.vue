<template>
	<view v-if="game && puzzle" class="screen game">
		<scroll-view class="screen-scroll" scroll-y>
			<view class="game-layout">
				<view class="play-area">
					<view class="header">
						<text class="chapter">{{ labels[level] }} / 第{{ game.id.split('-')[1] }}题</text>
						<text>用时 {{ formatTime(displayMs, finished) }}</text>
						<button class="points" hover-class="none" @click="showPointsRules">共{{ progress.points }}积分</button>
						<text class="mistakes">错误 {{ game.mistakes }} 次</text>
					</view>
					<SudokuBoard
						:givens="puzzle.givens"
						:values="game.values"
						:selected="selected"
						:errors="errors"
						:conflict-peers="conflictPeers"
						@select="select"
					/>
					<view class="dock">
						<view v-if="finished" class="result">
							<button class="ink-button" hover-class="none" @click="goHome">返回首页</button>
							<button class="ink-button next" hover-class="none" @click="advance">下一题</button>
						</view>
						<NumberPad v-else :editable="editable" :can-undo="!replayRequired && game.undo.length > 0" :remaining="remaining"
							@number="enter" @undo="revert" @restart="restart" @hint="requestHint" @back="goHome" />
					</view>
				</view>
			</view>
		</scroll-view>
	</view>
	<view v-else class="screen empty">
		<text>暂无进行中的棋局</text>
		<button class="ink-button" hover-class="none" @click="goHome">返回首页</button>
	</view>
</template>

<script setup lang="ts">
	import { computed, ref } from 'vue'
	import { onHide, onLoad, onShow, onUnload } from '@dcloudio/uni-app'
	import NumberPad from '../../components/NumberPad.vue'
	import SudokuBoard from '../../components/SudokuBoard.vue'
	import { banks, findPuzzle } from '../../domain/catalog'
	import { loadProgress, persistProgress, progress, saveFailed } from '../../domain/storage'
	import {
		applyHint, clearReward, complete, formatTime, hintCost, hintTarget, isSolved, labels, maxMistakes,
		mistakeCost, needsReplay, newGame, nextPuzzle, playDigit, related, remainingDigits, undo, wrongCells
	} from '../../domain/sudoku'
	import type { Game, Level, Puzzle } from '../../domain/sudoku'

	const game = ref<Game | null>(null)
	const puzzle = computed(() => game.value ? findPuzzle(game.value.id) : undefined)
	const level = computed(() => (puzzle.value?.id.split('-')[0] ?? 'easy') as Level)
	const selected = ref(-1)
	const finished = ref(false)
	const displayMs = ref(0)
	const errors = computed(() => game.value && puzzle.value ? wrongCells(game.value.values, puzzle.value) : new Set<number>())
	const remaining = computed(() => game.value && puzzle.value ? remainingDigits(game.value.values, puzzle.value) : [])
	const conflictPeers = computed(() => {
		const i = selected.value
		const values = game.value?.values
		const peers = new Set<number>()
		if (values && errors.value.has(i)) {
			values.forEach((digit, j) => {
				if (i !== j && digit === values[i] && related(i, j)) peers.add(j)
			})
		}
		return peers
	})
	const replayRequired = computed(() => game.value !== null && needsReplay(game.value))
	const editable = computed(() => !finished.value && !replayRequired.value &&
		selected.value >= 0 && puzzle.value?.givens[selected.value] === '0')
	let timer: ReturnType<typeof setInterval> | undefined
	let started: number | null = null
	let confirming = false
	let pageVisible = false

	onLoad(() => {
		loadProgress()
		game.value = progress.value.active
		displayMs.value = game.value?.elapsedMs ?? 0
		uni.$on('sudoku:app-show', resumeVisiblePage)
		uni.$on('sudoku:app-hide', stopClock)
	})
	onShow(() => {
		pageVisible = true
		resumeVisiblePage()
	})
	onHide(() => {
		pageVisible = false
		stopClock()
	})
	onUnload(() => {
		pageVisible = false
		uni.$off('sudoku:app-show', resumeVisiblePage)
		uni.$off('sudoku:app-hide', stopClock)
		stopClock()
	})

	function resumeVisiblePage() {
		if (!pageVisible) return
		startClock()
		if (replayRequired.value) void showReplay()
	}

	function startClock() {
		if (!game.value || timer !== undefined) return
		if (!finished.value && !replayRequired.value) started = Date.now()
		timer = setInterval(() => {
			checkpoint()
			if (saveFailed.value || !finished.value) persistProgress()
		}, 5000)
	}

	function checkpoint() {
		if (!game.value || started === null) return
		const now = Date.now()
		game.value.elapsedMs += Math.max(0, now - started)
		started = now
		const minute = Math.floor(game.value.elapsedMs / 60000) * 60000
		if (minute !== displayMs.value) displayMs.value = minute
	}

	function stopClock() {
		if (timer === undefined && started === null && !saveFailed.value) return
		checkpoint()
		started = null
		if (timer !== undefined) {
			clearInterval(timer)
			timer = undefined
		}
		if (game.value && (!finished.value || saveFailed.value)) persistProgress()
	}

	function select(index: number) {
		if (!finished.value && !replayRequired.value && !confirming) selected.value = index
	}

	function enter(digit: number) {
		const currentPuzzle = puzzle.value
		if (confirming || !currentPuzzle || !editable.value ||
			!playDigit(progress.value, currentPuzzle, selected.value, digit)) return
		afterMove()
	}

	function afterMove() {
		if (!game.value || !puzzle.value) return
		checkpoint()
		if (replayRequired.value) {
			started = null
			persistProgress()
			void showReplay()
			return
		}
		if (isSolved(game.value, puzzle.value)) {
			const reward = complete(progress.value, level.value, game.value.id)
			if (!reward) return
			finished.value = true
			started = null
			selected.value = -1
			displayMs.value = game.value.elapsedMs
			persistProgress()
			void confirmModal({
				title: '数独完成',
				content: `用时 ${formatTime(displayMs.value, true)}。基础奖励 ${clearReward} 积分，填错 ${game.value.mistakes} 次扣 ${reward.deducted} 积分，实得 ${reward.earned} 积分。`,
				showCancel: false,
				confirmText: '知道了'
			})
			return
		}
		persistProgress()
	}

	function revert() {
		if (!game.value || finished.value || replayRequired.value || confirming) return
		const restored = undo(game.value)
		if (restored === null) return
		selected.value = restored
		checkpoint()
		persistProgress()
	}

	function replace(puzzle: Puzzle) {
		progress.value.active = newGame(puzzle)
		game.value = progress.value.active
		selected.value = -1
		finished.value = false
		displayMs.value = 0
		started = Date.now()
		persistProgress()
	}

	async function restart() {
		if (finished.value || confirming) return
		if (replayRequired.value) return showReplay()
		const current = game.value
		const accepted = await confirmModal({
			title: '重开本题？',
			content: '本题的填写、错误次数和用时将清空。',
			confirmText: '重开',
			cancelText: '取消'
		})
		if (accepted && current === progress.value.active && puzzle.value) replace(puzzle.value)
	}

	async function showReplay() {
		if (!replayRequired.value || confirming) return
		const current = game.value
		const accepted = await confirmModal({
			title: '需要重玩',
			content: `本题错误已超过 ${maxMistakes} 次，请重玩当前关卡。`,
			showCancel: false,
			confirmText: '重玩本题'
		})
		if (accepted && current === progress.value.active && puzzle.value) replace(puzzle.value)
	}

	async function requestHint() {
		const current = game.value
		const currentPuzzle = puzzle.value
		const target = selected.value
		if (confirming || finished.value || replayRequired.value || !current || !currentPuzzle ||
			hintTarget(current, currentPuzzle, target) < 0) return
		const cost = hintCost(current.hintsUsed)
		if (progress.value.points < cost) {
			uni.showToast({ title: `积分不足，需要 ${cost} 积分`, icon: 'none' })
			return
		}
		const accepted = await confirmModal({
			title: '使用提示？',
			content: `第${current.hintsUsed + 1}次提示，将消耗 ${cost} 积分`,
			confirmText: '使用提示',
			cancelText: '取消'
		})
		if (!accepted || current !== progress.value.active) return
		const index = applyHint(progress.value, currentPuzzle, target)
		if (index === null) return
		selected.value = index
		afterMove()
	}

	function showPointsRules() {
		if (confirming) return
		void confirmModal({
			title: '积分规则',
			content: `通关基础奖励 ${clearReward} 积分，每填错一次在结算时从奖励中扣 ${mistakeCost} 积分。每局前两次提示分别消耗 ${hintCost(0)}、${hintCost(1)} 积分，之后每次 ${hintCost(2)} 积分。`,
			showCancel: false,
			confirmText: '知道了'
		})
	}

	async function confirmModal(options: UniApp.ShowModalOptions) {
		confirming = true
		try {
			return await new Promise<boolean>(resolve => {
				let accepted = false
				uni.showModal({
					...options,
					confirmColor: '#111111',
					success: ({ confirm }) => { accepted = confirm },
					complete: () => resolve(accepted)
				})
			})
		} finally {
			confirming = false
		}
	}

	function advance() {
		if (!finished.value || confirming) return
		replace(nextPuzzle(banks[level.value], progress.value.completed[level.value], game.value?.id))
	}

	function goHome() {
		uni.navigateBack({ fail: () => uni.reLaunch({ url: '/pages/sudoku/index' }) })
	}
</script>

<style lang="less" scoped>
	.game {
		--body-size: ~"max(0.875rem, 3.2vmin)";
		--key-columns: 9;
		--board-size: calc(100vw - 2 * var(--gutter));
		--coordinates: var(--gutter);
		--content-width: calc(var(--board-size) * 0.95 + var(--coordinates) * 0.05);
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
		font-weight: 400;
		line-height: 1.4;
		white-space: nowrap;
	}
	.points {
		margin: 0;
		padding: 0 0.25em;
		border-radius: 0;
		background: var(--paper);
		color: var(--ink);
		font: inherit;
	}
	.points::after { border: var(--line) solid var(--ink); border-radius: 0; }
	.dock { padding-top: 0.5em; }
	.result { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.35em; }
	.next { border-width: calc(2 * var(--line)); font-weight: 750; }
	.empty { box-sizing: border-box; gap: 0.75em; padding: calc(var(--gutter) + var(--status-bar-height, 0px)) var(--gutter) var(--gutter); }

	@media (orientation: landscape) {
		.game {
			--board-size: ~"min(59vw, max(16rem, calc(var(--window-height) - var(--top-space) - var(--bottom-space) - 9em)))";
			--coordinates: ~"max(1rem, calc(var(--board-size) * 0.052))";
		}
	}
</style>
