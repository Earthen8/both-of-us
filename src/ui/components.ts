import { STRINGS_ID } from '../config/strings.id';

export function clearElement(el: HTMLElement): void {
  el.replaceChildren();
}

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  options?: {
    className?: string;
    text?: string;
    attrs?: Record<string, string>;
  },
  children?: Array<HTMLElement | string | null | undefined>,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (options?.className) {
    node.className = options.className;
  }
  if (options?.text !== undefined) {
    node.textContent = options.text;
  }
  if (options?.attrs) {
    for (const [k, v] of Object.entries(options.attrs)) {
      node.setAttribute(k, v);
    }
  }
  if (children) {
    for (const child of children) {
      if (child === null || child === undefined) continue;
      node.append(typeof child === 'string' ? document.createTextNode(child) : child);
    }
  }
  return node;
}

export function createButton(
  label: string,
  onClick: () => void,
  variant: 'primary' | 'secondary' | 'accent' | 'ghost' | 'danger' = 'secondary',
  extraClass = '',
): HTMLButtonElement {
  const variantClass = variant === 'secondary' ? '' : `btn-${variant}`;
  const btn = el('button', {
    className: ['btn', variantClass, extraClass].filter(Boolean).join(' '),
    text: label,
    attrs: { type: 'button' },
  });
  btn.addEventListener('click', onClick);
  return btn;
}

export function announce(message: string, priority: 'polite' | 'assertive' = 'polite'): void {
  const id = priority === 'assertive' ? 'assertive-announcer' : 'polite-announcer';
  const container = document.getElementById(id);
  if (!container) return;
  container.textContent = '';
  requestAnimationFrame(() => {
    container.textContent = message;
  });
}

export function createStatusBanner(
  tag: string,
  message: string,
  tone: 'neutral' | 'ok' | 'error' = 'neutral',
): HTMLElement {
  const toneClass = tone === 'neutral' ? '' : `is-${tone}`;
  return el('div', { className: ['status-banner', toneClass].filter(Boolean).join(' ') }, [
    el('span', { className: 'status-tag', text: tag }),
    el('span', { text: message }),
  ]);
}

export function openShortcutsDialog(): void {
  const existing = document.getElementById('shortcuts-dialog') as HTMLDialogElement | null;
  if (existing) {
    existing.showModal();
    return;
  }

  const dialog = el('dialog', {
    className: 'studio-dialog',
    attrs: { id: 'shortcuts-dialog', 'aria-labelledby': 'shortcuts-dialog-title' },
  });

  const closeBtn = createButton(STRINGS_ID.common.close, () => dialog.close(), 'ghost');
  const header = el('div', { className: 'dialog-header' }, [
    el('h2', { text: STRINGS_ID.common.helpTitle, attrs: { id: 'shortcuts-dialog-title' } }),
    closeBtn,
  ]);

  const list = el('ul', { className: 'shortcut-list' });
  for (const item of STRINGS_ID.shortcuts) {
    list.append(
      el('li', { className: 'shortcut-row' }, [
        el('span', { text: item.action }),
        el('kbd', { className: 'kbd-key', text: item.key }),
      ]),
    );
  }

  dialog.append(header, list);
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
}

export function openConfirmDialog(
  title: string,
  body: string,
  confirmLabel: string,
  onConfirm: () => void,
): void {
  const dialog = el('dialog', {
    className: 'studio-dialog',
    attrs: { 'aria-labelledby': 'confirm-dialog-title' },
  });

  const cancelBtn = createButton(STRINGS_ID.common.cancel, () => dialog.close(), 'ghost');
  const confirmBtn = createButton(
    confirmLabel,
    () => {
      dialog.close();
      onConfirm();
    },
    'primary',
  );

  dialog.append(
    el('div', { className: 'dialog-header' }, [
      el('h2', { text: title, attrs: { id: 'confirm-dialog-title' } }),
    ]),
    el('p', { text: body }),
    el('div', { className: 'intro-cta-row', attrs: { style: 'margin-top: 1.5rem; margin-bottom: 0;' } }, [
      confirmBtn,
      cancelBtn,
    ]),
  );

  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
}
