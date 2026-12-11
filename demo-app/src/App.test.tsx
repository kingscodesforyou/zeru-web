import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from './App';
import { I18nProvider } from './i18n';

function renderApp() {
  return render(
    <I18nProvider initialLocale="zh-CN">
      <App />
    </I18nProvider>,
  );
}

describe('demo app shell', () => {
  it('renders the manager, note tree and editor with a seeded note', () => {
    renderApp();
    expect(screen.getByText('在线体验')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: '分栏' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('便签树')).toBeInTheDocument();
    expect(screen.getByDisplayValue('周五 · 需求评审')).toBeInTheDocument();
    expect(screen.getByText('零知识私密库 · AI 永不可见')).toBeInTheDocument();
  });

  it('switches to timeline and calendar layouts', () => {
    const { container } = renderApp();
    fireEvent.click(screen.getByRole('tab', { name: '时间线' }));
    expect(screen.getByRole('tab', { name: '时间线' })).toHaveAttribute('aria-selected', 'true');
    expect(container.querySelector('.timeline-pane')).not.toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: '日历' }));
    expect(screen.getByRole('tab', { name: '日历' })).toHaveAttribute('aria-selected', 'true');
    expect(container.querySelector('.calendar-pane')).not.toBeNull();
  });

  it('opens the AI drawer and shows the privacy guard', () => {
    const { container } = renderApp();
    const trigger = container.querySelector('.ai-trigger');
    expect(trigger).not.toBeNull();
    fireEvent.click(trigger as Element);
    expect(screen.getByText('计划 → 预览 → 执行 → 撤销')).toBeInTheDocument();
    expect(screen.getByText(/不联网、不调用任何模型/)).toBeInTheDocument();
  });

  it('isolates private notes until unlocked', () => {
    const { container } = renderApp();
    const privateView = container.querySelectorAll('.view-item')[3];
    fireEvent.click(privateView);
    expect(screen.getAllByText('已锁定').length).toBeGreaterThan(0);
    fireEvent.click(screen.getAllByRole('button', { name: /解锁演示私密便签/ })[0]);
    expect(screen.getByDisplayValue('周日 · 只给自己看')).toBeInTheDocument();
  });
});
