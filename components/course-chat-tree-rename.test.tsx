// #146 PR 8d student-tester round 1: Escape in the course-tree rename box must cancel, as it does under "Chats".
// Orbit now passes renamingId/onRenameCommit to CourseChatTree, so a student renaming a course chat from the row menu
// gets this box. Pressing Escape left the box open with the typed name, and the next click anywhere saved it.
// No DOM test environment here, so this walks the element tree CourseChatTree returns (it uses no hooks) and calls the
// rename box's handlers the way the browser would. Synthetic names only.
import { isValidElement, type ReactElement, type ReactNode } from 'react';
import { expect, it, vi } from 'vitest';
import { CourseChatTree } from './course-chat-tree';

type InputProps = { onKeyDown?: (e: unknown) => void; onBlur?: (e: unknown) => void; defaultValue?: string; 'aria-label'?: string };

function findRenameBox(node: ReactNode): ReactElement<InputProps> | null {
  if (Array.isArray(node)) { for (const n of node) { const hit = findRenameBox(n); if (hit) return hit; } return null; }
  if (!isValidElement(node)) return null;
  const props = node.props as InputProps & { children?: ReactNode };
  if (node.type === 'input' && props['aria-label'] === 'Chat name') return node as ReactElement<InputProps>;
  return findRenameBox(props.children);
}

it('Escape in the course-tree rename box cancels and never saves the typed name', () => {
  const onRenameCommit = vi.fn();
  const onRenameCancel = vi.fn(); // an optional cancel callback, if the fix adds one
  const props = {
    storageKey: 'test-course-tree', courses: [{ id: 'course', name: 'BIOL 1001 Test' }], folders: [],
    chats: [{ id: 'chat', title: 'Cell biology notes', projectId: 'course' }], activeId: null,
    onCourse: () => {}, onSection: () => {}, onChat: () => {}, renamingId: 'chat', onRenameCommit, onRenameCancel,
  };
  const tree = CourseChatTree(props as Parameters<typeof CourseChatTree>[0]);
  const box = findRenameBox(tree);
  expect(box).not.toBeNull();

  // The student typed a new name, then pressed Escape.
  const target = { value: 'Name I gave up on', defaultValue: 'Cell biology notes', blurred: false, blur() { this.blurred = true; } };
  const event = { key: 'Escape', target, currentTarget: target, preventDefault() {}, stopPropagation() {} };
  box!.props.onKeyDown?.(event);
  // If Escape blurs the box, the browser then fires blur with whatever value the box holds.
  if (target.blurred) box!.props.onBlur?.({ target, currentTarget: target });

  expect(onRenameCommit).not.toHaveBeenCalledWith('chat', 'Name I gave up on');
  // Something must have cancelled: a cancel callback, the old name restored, or a commit of the unchanged name.
  const cancelled = onRenameCancel.mock.calls.length > 0 || target.value === 'Cell biology notes'
    || onRenameCommit.mock.calls.some(([, title]) => title === 'Cell biology notes');
  expect(cancelled).toBe(true);
});
