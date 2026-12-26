import { reactive } from 'vue';

export interface BasicState {
	message: string;
	greet: (() => Promise<unknown>) | null;
}

export const basicState = reactive<BasicState>({
	message: 'Hello from Basic Extension',
	greet: null
});

export function resetBasicState(): void {
	basicState.message = 'Hello from Basic Extension';
	basicState.greet = null;
}
