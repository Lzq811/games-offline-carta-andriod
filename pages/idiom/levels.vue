<template>
	<view class="screen levels">
		<scroll-view class="screen-scroll" scroll-y>
			<view class="sheet">
				<text class="title">成语接龙</text>
				<view class="caption">
					<text>选择题库</text>
					<text>每档 {{ idiomStageCount }} 关</text>
				</view>
				<button v-for="level in idiomLevels" :key="level" class="ink-button entry" hover-class="none"
					@click="open(level)">
					<view class="entry-copy">
						<text class="name">{{ idiomLabels[level] }}</text>
						<text class="folio">{{ description(level) }}</text>
					</view>
					<text aria-hidden="true">→</text>
				</button>
				<button class="ink-button compact" hover-class="none" @click="back">返回游戏列表</button>
			</view>
		</scroll-view>
	</view>
</template>

<script setup lang="ts">
	import { onShow } from '@dcloudio/uni-app'
	import { idiomLabels, idiomLevels, idiomStageCount } from '../../domain/idiom-levels'
	import type { IdiomLevel } from '../../domain/idiom-levels'
	import { damagedIdiomLevels, idiomGames, loadProgress } from '../../domain/storage'

	let navigating = false
	onShow(() => { loadProgress() })

	function description(level: IdiomLevel) {
		if (damagedIdiomLevels.value.includes(level)) return '存档无法读取'
		const game = idiomGames.value[level]
		if (!game) return '第 1 关'
		const complete = game.stage - Number(game.status !== 'cleared')
		return complete === idiomStageCount ? '已全部通关' :
			`已完成 ${complete} / ${idiomStageCount} 关`
	}

	function open(level: IdiomLevel) {
		if (navigating) return
		navigating = true
		uni.navigateTo({
			url: `/pages/idiom/index?level=${level}`,
			animationType: 'none',
			fail: () => uni.showToast({ title: '未能打开题库，请重试', icon: 'none' }),
			complete: () => { navigating = false }
		})
	}

	function back() {
		uni.navigateBack({ fail: () => uni.reLaunch({ url: '/pages/index/index' }) })
	}
</script>

<style lang="less" scoped>
	.levels { --body-size: ~"max(0.875rem, 2.2vmin)"; }
	.sheet {
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
		gap: 0.7em;
		width: 100%;
		max-width: 32rem;
		margin: 0 auto;
		padding: calc(var(--gutter) + var(--status-bar-height, 0px)) var(--gutter)
			calc(var(--gutter) + env(safe-area-inset-bottom, 0px));
	}
	.title { font-family: KaiTi, STKaiti, system-ui, sans-serif; font-size: 1.65em; font-weight: 750; }
	.caption, .entry { display: flex; justify-content: space-between; gap: 0.5em; }
	.caption, .folio { color: var(--rule); font-size: 0.82em; }
	.entry { width: 100%; padding: 0.55em 0.7em; text-align: left; }
	.entry-copy { display: flex; flex-direction: column; }
	.name { font-weight: 650; }
	.compact { width: 100%; }
</style>
