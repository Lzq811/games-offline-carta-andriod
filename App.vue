<script lang="ts">
	export default {
		onShow() {
			uni.$emit('sudoku:app-show')
		},
		onHide() {
			uni.$emit('sudoku:app-hide')
		}
	}
</script>

<style>
	page { background: #fff; color: #111; font-family: system-ui, sans-serif; }
	.screen {
		--ink: #111;
		--paper: #fff;
		--rule: #595959;
		--guide: #ededed;
		--gutter: 4vmin;
		--body-size: max(0.875rem, 3.7vmin);
		--line: max(1px, 0.21vmin);
		--window-height: calc(100vh - var(--window-top, 0px));
		height: var(--window-height);
		display: flex;
		flex-direction: column;
		overflow: hidden;
		font-size: var(--body-size);
	}
	.screen-scroll { flex: 1; height: 0; min-height: 0; }
	.ink-button {
		display: flex;
		align-items: center;
		justify-content: center;
		box-sizing: border-box;
		min-height: max(2.75rem, 2.7em);
		margin: 0;
		padding: 0.28em;
		background: var(--paper);
		color: var(--ink);
		border: var(--line) solid var(--ink);
		border-radius: 0;
		font-size: inherit;
		line-height: 1.25;
	}
	.ink-button::after { border: 0; }
	.ink-button.compact {
		min-height: max(2.5rem, 2em);
		padding: 0.15em 0.65em;
		font-size: 0.8em;
		white-space: nowrap;
	}
	.screen .ink-button[disabled]:not([type]) { color: #111; border-style: dashed; background: #fff; }
	.ink-button[aria-pressed="true"] { border-width: calc(2 * var(--line)); font-weight: 800; }
	button:focus-visible { outline: calc(2 * var(--line)) solid var(--ink); outline-offset: calc(-3 * var(--line)); }
</style>
