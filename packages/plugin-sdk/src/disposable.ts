export interface Disposable {
	dispose(): void;
}

export type DisposeFn = () => void;

export function toDisposable(fn: DisposeFn): Disposable {
	let disposed = false;
	return {
		dispose() {
			if (disposed) return;
			disposed = true;
			fn();
		}
	};
}

export function disposeSafely(disposable: Disposable | DisposeFn): void {
	try {
		if (typeof disposable === 'function') disposable();
		else disposable.dispose();
	} catch (error) {
		console.error('[yami] disposable failed:', error);
	}
}

export class Scope {
	private _disposed = false;
	private readonly disposables: Disposable[] = [];

	get disposed(): boolean {
		return this._disposed;
	}

	add<T extends Disposable | DisposeFn>(value: T): Disposable {
		const disposable: Disposable =
			typeof value === 'function' ? toDisposable(value as DisposeFn) : (value as Disposable);
		if (this._disposed) {
			disposeSafely(disposable);
			return disposable;
		}
		this.disposables.push(disposable);
		return disposable;
	}

	dispose(): void {
		if (this._disposed) return;
		this._disposed = true;
		for (let index = this.disposables.length - 1; index >= 0; index--) {
			disposeSafely(this.disposables[index]);
		}
		this.disposables.length = 0;
	}
}
