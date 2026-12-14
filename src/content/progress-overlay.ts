import type { PageTranslationStatus } from '../messaging/protocol';
import overlayStyles from './progress-overlay.css?inline';
import { OVERLAY_INSET, ProgressOverlayPlacement } from './progress-overlay-placement';

export interface ProgressOverlayActions {
  onStop: () => void;
  onRetry: () => void;
  onRestore: () => void;
}

export class TranslationProgressOverlay {
  private host: HTMLDivElement | undefined;
  private detailToggle: HTMLButtonElement | undefined;
  private statusElement: HTMLElement | undefined;
  private countElement: HTMLElement | undefined;
  private detailElement: HTMLElement | undefined;
  private progressElement: HTMLElement | undefined;
  private stopButton: HTMLButtonElement | undefined;
  private retryButton: HTMLButtonElement | undefined;
  private restoreButton: HTMLButtonElement | undefined;
  private showingIssue = false;
  private readonly placement = new ProgressOverlayPlacement();
  private detachPlacement: (() => void) | undefined;

  constructor(
    private readonly document: Document,
    private readonly actions: ProgressOverlayActions,
  ) {}

  update(status: PageTranslationStatus): void {
    if (status.state === 'idle') {
      this.remove();
      return;
    }

    this.ensureMounted();
    if (
      !this.statusElement ||
      !this.detailToggle ||
      !this.countElement ||
      !this.detailElement ||
      !this.progressElement ||
      !this.stopButton ||
      !this.retryButton ||
      !this.restoreButton
    ) {
      return;
    }

    const isTranslating = status.state === 'scanning' || status.state === 'translating';
    const stateLabel: Record<PageTranslationStatus['state'], string> = {
      idle: '准备就绪',
      scanning: '正在识别正文',
      translating: '正在翻译',
      completed: status.failed > 0 ? '部分未译' : '翻译完成',
      stopped: '翻译已停止',
      error: '翻译遇到问题',
    };
    const processed = status.translated + status.failed;
    const progress =
      status.total > 0
        ? Math.max(0, Math.min(100, Math.round((processed / status.total) * 100)))
        : 0;

    this.statusElement.textContent = stateLabel[status.state];
    this.countElement.textContent = status.total
      ? `${isTranslating ? processed : status.translated}/${status.total}`
      : '';
    if (this.detailElement.textContent !== status.message)
      this.detailElement.textContent = status.message;
    const hasIssue =
      status.state === 'error' || (status.state === 'completed' && status.failed > 0);
    this.detailToggle.dataset.phase =
      hasIssue && status.state === 'completed' ? 'partial' : status.state;
    if (hasIssue !== this.showingIssue) this.setDetailsOpen(hasIssue);
    this.showingIssue = hasIssue;
    this.progressElement.style.width = `${progress}%`;
    const track = this.progressElement.parentElement!;
    track.hidden = !isTranslating;
    if (status.total > 0) track.setAttribute('aria-valuenow', String(progress));
    else track.removeAttribute('aria-valuenow');
    this.stopButton.hidden = !isTranslating && !status.watchingChanges;
    this.stopButton.textContent = isTranslating ? '停止' : '停止补译';
    this.stopButton.title = isTranslating ? '停止翻译' : '停止自动补译';
    this.stopButton.setAttribute('aria-label', this.stopButton.title);
    this.retryButton.hidden = isTranslating || status.failed === 0;
    this.retryButton.textContent = `重试 ${status.failed}`;
    this.retryButton.title = `重试失败内容（${status.failed}）`;
    this.retryButton.setAttribute('aria-label', this.retryButton.title);
    this.restoreButton.hidden = status.translated === 0;
  }

  remove(): void {
    this.detachPlacement?.();
    this.detachPlacement = undefined;
    this.host?.remove();
    this.host = undefined;
    this.detailToggle = undefined;
    this.statusElement = undefined;
    this.countElement = undefined;
    this.detailElement = undefined;
    this.progressElement = undefined;
    this.stopButton = undefined;
    this.retryButton = undefined;
    this.restoreButton = undefined;
    this.showingIssue = false;
  }

  private setDetailsOpen(open: boolean): void {
    if (!this.detailToggle || !this.detailElement) return;
    this.detailToggle.setAttribute('aria-expanded', String(open));
    this.detailElement.hidden = !open;
  }

  private ensureMounted(): void {
    if (this.host?.isConnected) return;
    this.detachPlacement?.();

    const host = this.document.createElement('div');
    host.dataset.domlingoOverlay = 'true';
    const shadow = host.attachShadow({ mode: 'closed' });
    const style = this.document.createElement('style');
    style.textContent = overlayStyles;

    const panel = this.document.createElement('section');
    panel.className = 'panel domlingo-ui';
    panel.style.setProperty('--dl-overlay-gap', `${OVERLAY_INSET}px`);
    panel.setAttribute('aria-live', 'polite');
    panel.setAttribute('aria-label', 'DomLingo 翻译进度');
    const bar = this.document.createElement('div');
    bar.className = 'bar';
    const detailToggle = this.document.createElement('button');
    detailToggle.type = 'button';
    detailToggle.className = 'status-toggle';
    detailToggle.title = '翻译详情';
    detailToggle.setAttribute('aria-expanded', 'false');
    detailToggle.setAttribute('aria-keyshortcuts', 'ArrowUp ArrowDown ArrowLeft ArrowRight');
    const statusElement = this.document.createElement('strong');
    const countElement = this.document.createElement('span');
    countElement.className = 'count';
    detailToggle.append(statusElement, countElement);
    const detailElement = this.document.createElement('p');
    detailElement.id = 'translation-detail';
    detailElement.hidden = true;
    detailToggle.setAttribute('aria-controls', detailElement.id);
    detailToggle.addEventListener('click', () =>
      this.setDetailsOpen(detailElement.hidden === true),
    );
    const track = this.document.createElement('div');
    track.className = 'track';
    track.setAttribute('role', 'progressbar');
    track.setAttribute('aria-label', '翻译进度');
    const progressElement = this.document.createElement('div');
    progressElement.className = 'progress';
    track.append(progressElement);

    const actions = this.document.createElement('div');
    actions.className = 'actions';
    const restoreButton = this.document.createElement('button');
    restoreButton.type = 'button';
    restoreButton.dataset.action = 'restore';
    restoreButton.textContent = '恢复原文';
    const stopButton = this.document.createElement('button');
    stopButton.type = 'button';
    stopButton.dataset.action = 'stop';
    stopButton.textContent = '停止翻译';
    const retryButton = this.document.createElement('button');
    retryButton.type = 'button';
    retryButton.dataset.action = 'retry';
    retryButton.textContent = '重试失败内容';
    actions.append(restoreButton, retryButton, stopButton);
    bar.append(detailToggle, actions);
    panel.append(bar, track, detailElement);
    shadow.append(style, panel);

    this.detailToggle = detailToggle;
    this.statusElement = statusElement;
    this.countElement = countElement;
    this.detailElement = detailElement;
    this.progressElement = progressElement;
    this.stopButton = stopButton;
    this.retryButton = retryButton;
    this.restoreButton = restoreButton;
    stopButton.addEventListener('click', this.actions.onStop);
    retryButton.addEventListener('click', this.actions.onRetry);
    restoreButton.addEventListener('click', this.actions.onRestore);

    this.document.documentElement.append(host);
    this.host = host;
    this.detachPlacement = this.placement.attach(panel, detailToggle);
  }
}
