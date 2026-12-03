<template>
	<view class="screen home">
		<scroll-view class="screen-scroll" scroll-y>
			<view class="sheet">
				<text class="title">纸上数独</text>
				<button v-if="active" class="ink-button resume" hover-class="none" @click="openGame">
					<text>继续上局</text>
					<text class="folio">{{ labels[active.level] }} · 第 {{ active.number }} 题 →</text>
				</button>
				<text v-if="saveFailed" class="notice" role="status">未保存到本机，进度暂留在应用内。</text>
				<view class="caption">
					<text>选择题库</text>
					<text class="folio">共 {{ puzzleCount }} 题</text>
				</view>
				<button v-for="level in levels" :key="level" class="ink-button entry" hover-class="none" @click="start(level)">
					<view class="entry-copy">
						<text class="level">{{ labels[level] }}</text>
						<text class="folio">已完成 {{ progress.completed[level].length }} / {{ banks[level].length }}</text>
					</view>
					<text v-if="unlockRequirement(level, progress.completed)" class="folio">未解锁</text>
					<text v-else aria-hidden="true">→</text>
				</button>
				<button class="ink-button compact back" hover-class="none" @click="back">返回游戏列表</button>
			</view>
		</scroll-view>
	</view>
</template>

<script setup lang="ts">
	import { computed } from 'vue'
	import { onShow } from '@dcloudio/uni-app'
	import { banks } from '../../domain/catalog'
	import { loadProgress, persistProgress, progress, saveFailed } from '../../domain/storage'
	import { labels, levels, newGame, nextPuzzle, unlockRequirement } from '../../domain/sudoku'
	import type { Level } from '../../domain/sudoku'

	const puzzleCount = levels.reduce((total, level) => total + banks[level].length, 0)
		.toLocaleString('zh-CN')
	const active = computed(() => {
		const id = progress.value.active?.id
		if (!id) return null
		const [level, number] = id.split('-')
		return { level: level as Level, number }
	})
	let navigating = false
	let confirming = false
	onShow(() => {
		loadProgress()
		if (saveFailed.value) persistProgress()
	})

	function back() {
		if (navigating || confirming) return
		navigating = true
		uni.navigateBack({
			fail: () => uni.reLaunch({ url: '/pages/index/index' }),
			complete: () => { navigating = false }
		})
	}

	function openGame() {
		if (navigating) return
		navigating = true
		uni.navigateTo({
			url: '/pages/game/index',
			animationType: 'none',
			fail: () => uni.showToast({ title: '未能打开棋局，请重试', icon: 'none' }),
			complete: () => { navigating = false }
		})
	}

	function start(level: Level) {
		if (navigating || confirming) return
		const requirement = unlockRequirement(level, progress.value.completed)
		if (requirement) {
			confirming = true
			uni.showModal({
				title: `${labels[level]}未解锁`,
				content: `再完成 ${requirement.remaining} 道${labels[requirement.previous]}题即可解锁。`,
				showCancel: false,
				confirmText: '知道了',
				confirmColor: '#111111',
				complete: () => { confirming = false }
			})
			return
		}
		const begin = () => {
			progress.value.active = newGame(nextPuzzle(banks[level], progress.value.completed[level], progress.value.active?.id))
			persistProgress()
			openGame()
		}
		if (!progress.value.active) return begin()
		confirming = true
		uni.showModal({
			title: '开始新局？',
			content: '当前未完成的棋局将被替换。',
			confirmText: '开始新局',
			cancelText: '取消',
			confirmColor: '#111111',
			success: ({ confirm }) => { if (confirm) begin() },
			complete: () => { confirming = false }
		})
	}
</script>

<style lang="less" scoped>
	.home { --body-size: ~"max(0.875rem, 2.2vmin)"; }
	.sheet {
		box-sizing: border-box;
		min-height: var(--window-height);
		display: flex;
		flex-direction: column;
		justify-content: center;
		width: ~"min(86%, 100vmin)";
		margin: 0 auto;
		padding: calc(4vmin + var(--status-bar-height, 0px)) 0 calc(4vmin + env(safe-area-inset-bottom, 0px));
	}
	.title { display: block; margin-bottom: 0.65em; font-size: 1.5em; font-weight: 750; line-height: 1.25; text-align: center; }
	.resume { justify-content: space-between; text-align: left; gap: 0.6em; padding: 0.55em; margin-bottom: 0.8em; font-weight: 750; }
	.caption { display: flex; align-items: center; justify-content: space-between; gap: 0.6em; padding: 0.36em 0; border-bottom: var(--line) solid var(--ink); font-weight: 750; }
	.folio { font: 400 0.86em/1.4 monospace; color: var(--rule); }
	.entry { justify-content: flex-start; gap: 0.65em; border-width: 0 0 var(--line); padding: 0.6em 0; text-align: left; }
	.entry-copy { display: flex; flex: 1; flex-direction: column; gap: 0.15em; }
	.level { font-size: 1.2em; font-weight: 800; }
	.notice { display: block; margin: 0.6em 0; font-size: 0.86em; font-weight: 750; }
	.back { align-self: flex-start; margin-top: 1.15em; }
</style>
