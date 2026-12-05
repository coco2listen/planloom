export type EditorSelection = {
  field: string;
  start: number | null;
  end: number | null;
  direction: 'forward' | 'backward' | 'none' | null;
};

export function readEditorSelection(target: EventTarget): EditorSelection | undefined {
  if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) return;
  const field = target.dataset.editField;
  if (field) return { field, start: target.selectionStart, end: target.selectionEnd, direction: target.selectionDirection };
}

export function restoreEditorSelection(id: string, selection: EditorSelection) {
  const field = document.getElementById(id + selection.field);
  if (!(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) || field.disabled) return false;
  field.focus({ preventScroll: true });
  if (selection.start !== null && selection.end !== null) {
    field.setSelectionRange(selection.start, selection.end, selection.direction ?? undefined);
  }
  return true;
}
