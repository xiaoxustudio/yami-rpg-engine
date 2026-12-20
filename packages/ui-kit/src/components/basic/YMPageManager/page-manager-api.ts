export interface PageManagerApi extends HTMLElement {
	index: string | null;
	active: HTMLElement | null;
	switchEventEnabled: boolean;
	switch(value: string | null): void;
	on(...args: unknown[]): void;
}
