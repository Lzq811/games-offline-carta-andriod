<template>
	<view class="screen lobby">
		<scroll-view class="screen-scroll" scroll-y>
			<view class="sheet">
				<view class="heading">
					<text class="title">五子棋</text>
					<text v-if="balanceReady" class="folio">共 {{ progress.points }} 积分</text>
				</view>
				<text v-if="saveFailed" class="notice" role="status">积分尚未保存到本机。</text>
				<text v-else-if="!balanceReady" class="notice" role="status">共享积分不可用，仍可双人对战。</text>
				<text class="caption">选择难度</text>
				<button v-for="option in options" :key="option.id" class="ink-button entry" hover-class="none" @click="open(option.id)">
					<view class="entry-copy">
						<text>{{ option.label }}</text>
						<text class="folio">{{ statsLabel(option.id) }}</text>
					</view>
					<text aria-hidden="true">→</text>
				</button>
				<button class="ink-button compact back" hover-class="none" @click="back">返回游戏列表</button>
			</view>
		</scroll-view>
	</view>
</template>

<script setup lang="ts">
	import { ref } from 'vue'
	import { onShow } from '@dcloudio/uni-app'
	import { gomokuLabels, gomokuLevels } from '../../domain/gomoku'
	import { readGomokuStats } from '../../domain/gomoku-stats'
	import type { GomokuStatsKey } from '../../domain/gomoku-stats'
	import { balanceReady, loadProgress, persistProgress, progress, saveFailed } from '../../domain/storage'

	const options: { id: GomokuStatsKey; label: string }[] = [
		...gomokuLevels.map(level => ({ id: level, label: gomokuLabels[level] })),
		{ id: 'duo', label: '双人对战' }
	]
	const stats = ref<ReturnType<typeof readGomokuStats>>(null)
	let navigating = false
	onShow(() => {
		stats.value = readGomokuStats()
		loadProgress()
		if (saveFailed.value) persistProgress()
	})

	function statsLabel(id: GomokuStatsKey) {
		const result = stats.value?.[id]
		if (!result) return '统计暂不可用'
		const played = `共玩 ${result.played} 关`
		return id === 'duo' ? `${played} · 黑胜 ${result.blackWins} 关 · 白胜 ${result.whiteWins} 关`
			: `${played} · 胜 ${result.blackWins} 关`
	}

	function open(id: GomokuStatsKey) {
		if (navigating) return
		const level = id === 'duo' ? undefined : id
		if (level && !balanceReady.value) {
			const ready = loadProgress()
			if (!ready) return
		}
		navigating = true
		uni.navigateTo({
			url: `/pages/gomoku/game?mode=${level ? `solo&level=${level}` : 'duo'}`,
			animationType: 'none',
			fail: () => uni.showToast({ title: '未能打开对局，请重试', icon: 'none' }),
			complete: () => { navigating = false }
		})
	}

	function back() {
		if (navigating) return
		navigating = true
		uni.navigateBack({
			fail: () => uni.reLaunch({ url: '/pages/index/index' }),
			complete: () => { navigating = false }
		})
	}
</script>

<style lang="less" scoped>
	.lobby { --body-size: ~"max(0.875rem, 2.2vmin)"; }
	.sheet {
		box-sizing: border-box;
		min-height: var(--window-height);
		width: ~"min(86%, 100vmin)";
		margin: 0 auto;
		padding: calc(4vmin + var(--status-bar-height, 0px)) 0 calc(4vmin + env(safe-area-inset-bottom, 0px));
		display: flex;
		flex-direction: column;
		justify-content: center;
	}
	.heading, .entry { display: flex; justify-content: space-between; align-items: center; gap: 0.6em; }
	.title { font-size: 1.5em; font-weight: 800; }
	.folio { font: 400 0.86em/1.4 monospace; color: var(--rule); }
	.caption { margin-top: 1em; padding: 0.3em 0 0.1em; border-bottom: var(--line) solid var(--ink); font-weight: 750; }
	.entry { border-width: 0 0 var(--line); padding: 0.55em 0; text-align: left; font-weight: 750; }
	.entry-copy { display: flex; min-width: 0; align-items: baseline; gap: 0.55em; white-space: nowrap; }
	.entry-copy .folio { min-width: 0; overflow: hidden; text-overflow: ellipsis; font-size: 0.68em; }
	.notice { margin-top: 0.5em; font-weight: 750; }
	.ink-button.back { align-self: flex-start; min-height: 2rem; margin-top: 1.15em; padding: 0.15em 0.55em; }
</style>
