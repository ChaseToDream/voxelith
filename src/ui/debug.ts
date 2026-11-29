/** F3 调试面板：默认显示，按 F3 切换，不参与玩法。 */
export class DebugPanel {
  private readonly element: HTMLElement;
  private visible = true;

  constructor(container: HTMLElement) {
    this.element = document.createElement('pre');
    this.element.className = 'debug-panel';
    container.appendChild(this.element);
    window.addEventListener('keydown', this.handleKeyDown, true);
  }

  get isVisible(): boolean {
    return this.visible;
  }

  setText(text: string): void {
    this.element.textContent = text;
  }

  setVisible(value: boolean): void {
    this.visible = value;
    this.element.classList.toggle('hidden', !value);
  }

  toggle(): void {
    this.setVisible(!this.visible);
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (event.code !== 'F3' || event.repeat) return;
    const target = event.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable)
    ) {
      return;
    }
    event.preventDefault();
    this.toggle();
  };
}
