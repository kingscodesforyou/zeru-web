import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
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
  afterEach(() => {
    vi.useRealTimers();
  });

  it('embeds the parent-child note tree inside the first column with no folders', () => {
    const { container } = renderApp();
    expect(screen.getByText('在线体验')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: '分栏' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('便签树')).toBeInTheDocument();
    expect(screen.getByDisplayValue('周五 · 需求评审')).toBeInTheDocument();
    expect(screen.getByText('零知识私密库 · AI 永不可见')).toBeInTheDocument();

    // Note tree lives inside .sidebar, not a separate .tree-pane column
    expect(container.querySelector('.tree-pane')).toBeNull();
    expect(container.querySelector('.sidebar .note-tree')).not.toBeNull();
    expect(screen.queryByText('文件夹')).toBeNull();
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

  it('hides locked private note content and requires the hinted password to unlock', () => {
    const { container } = renderApp();
    const privateView = container.querySelectorAll('.view-item')[3];
    fireEvent.click(privateView);

    // Locked note title is visible with hidden content mask; actual content is not in the DOM
    expect(screen.getAllByText('私密内容已隐藏 · 输入密码解锁后查看').length).toBeGreaterThan(0);
    expect(screen.queryByText(/不再需要的东西/)).toBeNull();
    expect(screen.getAllByText(/演示密码：123456/).length).toBeGreaterThan(0);

    // Wrong password is rejected
    const pwInput = screen.getByPlaceholderText('输入演示密码（123456）');
    fireEvent.change(pwInput, { target: { value: '000000' } });
    fireEvent.click(screen.getByRole('button', { name: '解锁' }));
    expect(screen.getByRole('alert')).toHaveTextContent('密码不正确');
    expect(screen.queryByDisplayValue('周日 · 只给自己看')).toBeNull();

    // Correct password unlocks and reveals the editor
    fireEvent.change(pwInput, { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: '解锁' }));
    expect(screen.getByDisplayValue('周日 · 只给自己看')).toBeInTheDocument();

    // Clicking "立即锁定" re-locks and hides content again
    fireEvent.click(screen.getByRole('button', { name: '立即锁定' }));
    expect(screen.queryByDisplayValue('周日 · 只给自己看')).toBeNull();
    expect(screen.getAllByText('私密内容已隐藏 · 输入密码解锁后查看').length).toBeGreaterThan(0);
  });

  it('opens a docked AI conversation animation without backdrop blur or user input and supports undo/replay', () => {
    vi.useFakeTimers();
    const { container } = renderApp();
    const trigger = container.querySelector('.ai-trigger') as Element;
    expect(trigger).not.toBeNull();

    fireEvent.click(trigger);

    // Docked inside workspace without backdrop or textarea input
    expect(container.querySelector('.ai-backdrop')).toBeNull();
    expect(container.querySelector('.workspace.ai-open .ai-drawer')).not.toBeNull();
    expect(container.querySelector('.ai-drawer textarea')).toBeNull();
    expect(screen.getByText(/不联网、不调用任何模型/)).toBeInTheDocument();

    // Advance animation to completion
    act(() => {
      vi.advanceTimersByTime(4500);
    });

    expect(screen.getByText(/已完成全部变更/)).toBeInTheDocument();
    expect(screen.getByDisplayValue(/AI 待办汇总/)).toBeInTheDocument();

    // Undo restores the workspace
    fireEvent.click(screen.getByRole('button', { name: '撤销这次执行' }));
    expect(screen.getByText(/已一键撤销本次 AI 操作/)).toBeInTheDocument();
    expect(screen.queryByDisplayValue(/AI 待办汇总/)).toBeNull();
  });

  it('starts nested tags collapsed and toggles child tags via the chevron without filtering', () => {
    const { container } = renderApp();
    // Child tag "会议" under "工作" is collapsed initially
    expect(container.querySelector('.tag-tree [title="工作/会议"]')).toBeNull();

    // Expand "工作" tag
    fireEvent.click(screen.getByRole('button', { name: '展开 工作' }));
    expect(container.querySelector('.tag-tree [title="工作/会议"]')).not.toBeNull();
    // Expanding does not activate the tag filter
    expect(container.querySelector('.tag-row.active')).toBeNull();

    // Collapse "工作" tag again
    fireEvent.click(screen.getByRole('button', { name: '折叠 工作' }));
    expect(container.querySelector('.tag-tree [title="工作/会议"]')).toBeNull();
  });

  it('shows the limited-mode notice beside the search bar and on desktop-only buttons and context menus', () => {
    const { container } = renderApp();
    const noticeText = '当前浏览器演示模式功能有限，可下载客户端体验完整功能。';
    expect(container.querySelector('.demo-header .demo-limit-notice')).toHaveTextContent(noticeText);

    // Clicking an unimplemented status bar button shows the limited-mode toast
    fireEvent.click(screen.getByRole('button', { name: '同步…' }));
    expect(screen.getByRole('status')).toHaveTextContent(noticeText);

    // Right-clicking a note card opens the Zeru note context menu
    const firstCard = container.querySelector('.note-card') as Element;
    fireEvent.contextMenu(firstCard);
    expect(screen.getByRole('menu', { name: '便签操作' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: '新建子便签' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: '在文件资源管理器中显示' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('menuitem', { name: '在文件资源管理器中显示' }));
    expect(screen.getByRole('status')).toHaveTextContent(noticeText);

    // Right-clicking a tag opens the Zeru tag context menu
    const tagRow = container.querySelector('.tag-row') as Element;
    fireEvent.contextMenu(tagRow);
    expect(screen.getByRole('menu', { name: '标签操作' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: '重命名' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: '合并到…' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: '删除标签…' })).toBeInTheDocument();
  });
});
