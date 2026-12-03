<template>
	<view class="screen guide">
		<scroll-view :key="selected" class="screen-scroll" scroll-y>
			<view class="sheet">
				<template v-if="lesson">
					<button class="ink-button contents" hover-class="none" @click="selected = -1">← 教程目录</button>
					<view class="masthead">
						<text class="kicker">第 {{ selected + 1 }} / {{ tutorials.length }} 篇 · {{ lesson.level }}</text>
						<text class="title" role="heading" aria-level="1">{{ lesson.title }}</text>
						<text class="summary">{{ lesson.summary }}</text>
					</view>
					<view class="steps">
						<view v-for="(step, index) in lesson.steps" :key="step" class="step">
							<text class="step-number" aria-hidden="true">{{ index + 1 }}</text>
							<text>{{ step }}</text>
						</view>
					</view>
					<view class="example">
						<text class="tag">格子示例</text>
						<text>{{ lesson.example }}</text>
					</view>
					<text class="tip">记住：{{ lesson.tip }}</text>
					<view class="pager">
						<button v-if="selected > 0" class="ink-button" hover-class="none" @click="selected--">← 上一篇</button>
						<button v-if="selected + 1 < tutorials.length" class="ink-button next" hover-class="none" @click="selected++">下一篇 →</button>
						<button v-else class="ink-button next" hover-class="none" @click="selected = -1">返回目录</button>
					</view>
				</template>
				<template v-else>
					<view class="masthead">
						<text class="kicker">九宫练习册 / 解题手册</text>
						<text class="title" role="heading" aria-level="1">数独教程</text>
						<text class="summary">从看懂棋盘到排除候选，五篇练习教你不靠猜来解题。</text>
					</view>
					<button v-for="(item, index) in tutorials" :key="item.title" class="ink-button lesson-link"
						hover-class="none" @click="selected = index">
						<text class="tag">{{ index + 1 }}</text>
						<view class="lesson-copy">
							<text class="kicker">{{ item.level }}</text>
							<text class="lesson-title">{{ item.title }}</text>
							<text class="summary">{{ item.summary }}</text>
						</view>
						<text aria-hidden="true">→</text>
					</button>
				</template>
			</view>
		</scroll-view>
	</view>
</template>

<script setup lang="ts">
	import { computed, ref } from 'vue'
	import { tutorials } from '../../data/tutorials'

	const selected = ref(-1)
	const lesson = computed(() => tutorials[selected.value])
</script>

<style lang="less" scoped>
	.guide { --body-size: ~"max(1rem, 2.5vmin)"; }
	.sheet {
		width: ~"min(calc(100% - 2 * var(--gutter)), 34em)";
		margin: auto;
		padding: var(--gutter) 0 calc(var(--gutter) + env(safe-area-inset-bottom));
	}
	.masthead {
		display: flex;
		flex-direction: column;
		gap: 0.42em;
		border-top: calc(3 * var(--line)) solid var(--ink);
		padding: 0.85em 0 1em;
	}
	.kicker { font: 700 0.8em/1.4 monospace; color: var(--rule); }
	.title { font-size: 2em; line-height: 1.2; font-weight: 850; }
	.summary { color: var(--rule); font-size: 0.9em; line-height: 1.55; }
	.lesson-link {
		gap: 0.7em;
		justify-content: flex-start;
		text-align: left;
		white-space: normal;
		border-width: var(--line) 0 0;
		padding: 0.7em 0;
	}
	.lesson-link:last-child { border-bottom-width: var(--line); }
	.lesson-copy { display: flex; flex: 1; flex-direction: column; gap: 0.22em; min-width: 0; }
	.lesson-title { font-size: 1.05em; font-weight: 800; }
	.tag, .step-number { font: 750 0.85em/1.25 monospace; flex-shrink: 0; }
	.tag { border: var(--line) solid var(--ink); padding: 0.26em 0.42em; align-self: flex-start; }
	.contents { padding-inline: 0.65em; margin-bottom: 0.7em; }
	.steps { display: flex; flex-direction: column; gap: 0.65em; }
	.step { display: flex; gap: 0.65em; line-height: 1.7; }
	.step-number { padding-top: 0.3em; }
	.example {
		display: flex;
		flex-direction: column;
		gap: 0.5em;
		border-left: calc(3 * var(--line)) solid var(--ink);
		background: #f3f3f3;
		padding: 0.7em;
		margin-top: 1em;
		line-height: 1.65;
	}
	.tip { display: block; margin-block: 0.9em; font-size: 0.9em; line-height: 1.65; }
	.pager { display: flex; gap: 0.65em; border-top: var(--line) solid var(--ink); padding-top: 0.7em; }
	.pager .ink-button { padding-inline: 0.65em; }
	.next { margin-left: auto; }
</style>
