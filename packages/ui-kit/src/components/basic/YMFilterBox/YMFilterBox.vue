<script setup lang="ts">
import { nextTick, ref } from 'vue';

interface Props {
	id?: string;
	width?: number | string;
	height?: number | string;
}

const props = withDefaults(defineProps<Props>(), { id: '' });

const root = ref<HTMLElement | null>(null);
const canvasRef = ref<HTMLCanvasElement | null>(null);
const canvasVisible = ref(false);
const canvasWidth = ref(0);
const canvasHeight = ref(0);
let dataValue: [number, number, number, number] | null = null;

const read = (): [number, number, number, number] | null => dataValue;

const write = (tint: [number, number, number, number]): void => {
	dataValue = tint;
	update();
};

const draw = (): void => {
	const cv = canvasRef.value;
	if (!cv || !dataValue) return;
	const ctx = cv.getContext('2d') as
		| (CanvasRenderingContext2D & { gradient?: CanvasGradient })
		| null;
	if (!ctx) return;
	(cv as HTMLCanvasElement & { context: CanvasRenderingContext2D }).context = ctx;

	const { context, width, height } = cv as HTMLCanvasElement & {
		context: CanvasRenderingContext2D & { gradient?: CanvasGradient };
	};
	const [red, green, blue, gray] = dataValue as number[];
	if (!context.gradient) {
		const gradient = context.createLinearGradient(0, 0, 0, height);
		gradient.addColorStop(0, '#ff0000');
		gradient.addColorStop(1 / 6, '#ffff00');
		gradient.addColorStop(2 / 6, '#00ff00');
		gradient.addColorStop(3 / 6, '#00ffff');
		gradient.addColorStop(4 / 6, '#0000ff');
		gradient.addColorStop(5 / 6, '#ff00ff');
		gradient.addColorStop(1, '#ff0000');
		context.gradient = gradient;
	}
	context.globalCompositeOperation = 'source-over';
	context.fillStyle = context.gradient;
	context.fillRect(0, 0, width, height);

	const leftGradient = context.createLinearGradient(0, 0, width >> 1, 0);
	leftGradient.addColorStop(0, 'rgba(0, 0, 0, 1)');
	leftGradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
	context.fillStyle = leftGradient;
	context.fillRect(0, 0, width >> 1, height);
	const rightGradient = context.createLinearGradient(width >> 1, 0, width, 0);
	rightGradient.addColorStop(0, 'rgba(255, 255, 255, 0)');
	rightGradient.addColorStop(1, 'rgba(255, 255, 255, 1)');
	context.fillStyle = rightGradient;
	context.fillRect(width >> 1, 0, width - (width >> 1), height);

	if (gray) {
		context.globalCompositeOperation = 'saturation';
		context.globalAlpha = gray / 255;
		context.fillStyle = '#ffffff';
		context.fillRect(0, 0, width, height);
		context.globalAlpha = 1;
	}

	const addR = Math.max(red, 0);
	const addG = Math.max(green, 0);
	const addB = Math.max(blue, 0);
	if (addR || addG || addB) {
		context.globalCompositeOperation = 'lighter';
		context.fillStyle = `rgba(${addR}, ${addG}, ${addB}, 1)`;
		context.fillRect(0, 0, width, height);
	}

	const subR = Math.max(-red, 0);
	const subG = Math.max(-green, 0);
	const subB = Math.max(-blue, 0);
	if (subR || subG || subB) {
		context.globalCompositeOperation = 'difference';
		context.fillStyle = '#ffffff';
		context.fillRect(0, 0, width, height);
		context.globalCompositeOperation = 'lighter';
		context.fillStyle = `rgba(${subR}, ${subG}, ${subB}, 1)`;
		context.fillRect(0, 0, width, height);
		context.globalCompositeOperation = 'difference';
		context.fillStyle = '#ffffff';
		context.fillRect(0, 0, width, height);
	}
};

const update = (): void => {
	const element = root.value;
	if (!element || !dataValue) return;
	if (!canvasVisible.value) {
		canvasWidth.value = parseInt(String(props.width ?? element.getAttribute('width') ?? '0'));
		canvasHeight.value = parseInt(
			String(props.height ?? element.getAttribute('height') ?? '0')
		);
		canvasVisible.value = true;
		void nextTick(draw);
		return;
	}
	draw();
};

const clear = (): void => {
	canvasVisible.value = false;
	canvasRef.value = null;
};

defineExpose({ read, write, update, clear, root });
</script>

<template>
	<div
		ref="root"
		class="filter-box"
		:class="$style.box"
		:id="props.id"
		:width="props.width"
		:height="props.height"
	>
		<canvas v-if="canvasVisible" ref="canvasRef" :width="canvasWidth" :height="canvasHeight" />
	</div>
</template>

<style module lang="scss">
.box {
	display: block;
	overflow: hidden;
	padding: 1px;
	border: var(--input-border);
	border-radius: 2px;
}
</style>
