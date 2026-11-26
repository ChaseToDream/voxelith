/** F3 调试面板：默认隐藏，不参与玩法。 */
export class DebugPanel {
  private readonly element: HTMLElement;
  private visible = false;

  constructor(container: HTMLElement) {
    this.element = document.createElement('pre');
    this.element.className = 'debug-panel hidden';
    container.appendChild(this.element);
    window.addEventListener('keydown', this.handleKeyDown);
  }

  setText(text: string): void {
    this.element.textContent = text;
  }

  toggle(): void {
    this.visible = !this.visible;
    this.element.classList.toggle('hidden', !this.visible);
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (event.code !== 'F3') return;
    event.preventDefault();
    this.toggle();
  };
}
