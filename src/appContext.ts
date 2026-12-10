// Shared app context handed to each view module by app.ts.
// `state` is a live getter: app.ts reassigns its `state` variable (undo, demo mode, import, reset),
// so views must read `ctx.state` every time and never keep a copy of it.

export type SaveStateOptions = {
  dirtyDate?: string;
  changedPhotos?: { dateKey: string; photo: any }[];
  deletedPhotoId?: string;
  syncRoot?: boolean;
  fullSync?: boolean;
  photosChanged?: boolean;
};

export interface AppCtx {
  /** Current app state (live; re-read on every use). */
  readonly state: any;
  /** True while previewing Demo Mode (live). */
  readonly isDemoMode: boolean;
  /** Swap in a whole new state object (undo restore). Modules never assign state themselves. */
  replaceState(next: any): void;
  saveState(skipCloud?: boolean, syncOpts?: SaveStateOptions): void;
  renderAll(): void;
  showToast(message: string, type?: string, allowUndo?: boolean): void;
  switchView(viewName: string): void;
  selectDateAndInspect(dateStr: string, switchToHub?: boolean): void;
  getCombinedTasksForDate(dateStr: string): any[];
}
