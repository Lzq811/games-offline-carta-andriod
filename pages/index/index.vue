<template>
	<view class="screen home">
		<scroll-view class="screen-scroll" scroll-y>
			<view class="sheet">
				<view class="caption">
					<text class="title">选择游戏</text>
					<text v-if="balanceReady" class="folio">共 {{ progress.points }} 积分</text>
				</view>
				<text v-if="saveFailed" class="notice" role="status">未保存到本机，进度暂留在应用内。</text>
				<button v-for="game in games" :key="game.url" class="ink-button entry" hover-class="none" @click="open(game.url)">
					<view class="entry-copy">
						<text class="game-name">{{ game.name }}</text>
						<text class="folio">{{ game.detail }}</text>
					</view>
					<text aria-hidden="true">→</text>
				</button>
			</view>
		</scroll-view>
	</view>
</template>

<script setup lang="ts">
	import { onShow } from '@dcloudio/uni-app'
	import { balanceReady, loadProgress, persistProgress, progress, saveFailed } from '../../domain/storage'

	const games = [
		{ name: '纸上数独', detail: '四档题库', url: '/pages/sudoku/index' },
		{ name: '五子棋', detail: '四档人机 · 同机双人', url: '/pages/gomoku/index' },
		{ name: '成语接龙', detail: '三档题库 · 交叉填字', url: '/pages/idiom/levels' }
	]
	let navigating = false
	onShow(() => {
		loadProgress()
		if (saveFailed.value) persistProgress()
	})

	function showNavigationFailure(url: string, error: unknown) {
		const detail = error && typeof error === 'object' && 'errMsg' in error && typeof error.errMsg === 'string'
			? error.errMsg
			: error instanceof Error ? error.message : ''
		console.error('[game navigation]', url, error)
		uni.showModal({
			title: '未能打开游戏',
			content: `目标页面：${url}\n${detail || '系统未返回错误详情'}`,
			showCancel: false,
			confirmText: '知道了',
			confirmColor: '#111111',
			complete: () => { navigating = false }
		})
	}

	function open(url: string) {
		if (navigating) return
		navigating = true
		try {
			uni.navigateTo({
				url,
				animationType: 'none',
				success: () => { navigating = false },
				fail: error => showNavigationFailure(url, error)
			})
		} catch (error) {
			showNavigationFailure(url, error)
		}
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
	.title { font-size: 1.5em; font-weight: 800; line-height: 1.25; }
	.caption { display: flex; align-items: center; justify-content: space-between; gap: 0.6em; padding: 0.36em 0; border-bottom: var(--line) solid var(--ink); font-weight: 750; }
	.folio { font: 400 0.86em/1.4 monospace; color: var(--rule); }
	.entry { justify-content: flex-start; gap: 0.65em; border-width: 0 0 var(--line); padding: 0.85em 0; text-align: left; }
	.entry-copy { display: flex; flex: 1; flex-direction: column; gap: 0.15em; }
	.game-name { font-size: 1.2em; font-weight: 800; }
	.notice { display: block; margin: 0.6em 0; font-size: 0.86em; font-weight: 750; }
</style>
