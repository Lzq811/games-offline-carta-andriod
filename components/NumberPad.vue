<template>
	<view class="pad">
		<view class="tools">
			<button class="ink-button compact" hover-class="none" @click="emit('back')">返回</button>
			<button class="ink-button compact" hover-class="none" @click="emit('restart')">重开</button>
			<button class="ink-button compact" hover-class="none" @click="emit('hint')">提示</button>
			<button class="ink-button compact" hover-class="none" :disabled="!canUndo" @click="emit('undo')">撤销</button>
			<button class="ink-button compact" hover-class="none" :disabled="!editable" @click="emit('number', 0)">擦除</button>
		</view>
		<view class="numbers" aria-label="数字键盘">
			<button
				v-for="digit in digits"
				:key="digit"
				class="ink-button key"
				:class="{ exhausted: remaining[digit - 1] === 0 }"
				hover-class="none"
				:disabled="!editable && remaining[digit - 1] !== 0"
				:aria-disabled="remaining[digit - 1] === 0"
				:aria-label="`数字 ${digit}，还需填 ${remaining[digit - 1]} 格`"
				@click="pressDigit(digit)"
			>
				<text>{{ digit }}</text>
				<text class="remaining">{{ remaining[digit - 1] }}</text>
			</button>
		</view>
	</view>
</template>

<script setup lang="ts">
	import { digits } from '../domain/sudoku'

	const props = defineProps<{ editable: boolean; canUndo: boolean; remaining: number[] }>()
	const emit = defineEmits<{ number: [digit: number]; undo: []; restart: []; hint: []; back: [] }>()

	function pressDigit(digit: number) {
		if (props.remaining[digit - 1] === 0) {
			uni.showToast({ title: `数字 ${digit} 已用完`, icon: 'none' })
			return
		}
		if (props.editable) emit('number', digit)
	}
</script>

<style lang="less" scoped>
	.pad { display: flex; flex-direction: column; gap: 0.45em; }
	.tools { display: flex; gap: 0.5em; }
	.tools .compact {
		flex: 1 1 0;
		min-width: 0;
		min-height: ~"max(1.75rem, 1.5em)";
		padding-inline: 0.3em;
	}
	.numbers { display: grid; gap: 0.3em; grid-template-columns: repeat(var(--key-columns), minmax(0, 1fr)); }
	.key { flex-direction: column; gap: 0.16em; font: 700 1.3em/1 monospace; min-height: ~"max(2.75rem, 1.95em)"; }
	.key.exhausted { border-style: dashed; background: var(--guide); }
	.remaining { font-size: ~"max(0.625rem, 0.52em)"; font-weight: 400; }
</style>
