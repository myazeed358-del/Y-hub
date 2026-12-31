import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHandleTestKnowledge } from '../createHandleTestKnowledge';
import { generateLessonPlan } from '../../lesson-plan/generateLessonPlan';
import { generateChatResponse } from '../../ai-chat/mockChatResponse';
import type { ChatMessage } from '../../ai-chat/chat.types';

afterEach(() => {
  vi.useRealTimers();
});

describe('AI generator state immutability and LaTeX escaping', () => {
  it('does not mutate existing message objects in place when triggering knowledge test', async () => {
    vi.useFakeTimers();
    const originalMessage: ChatMessage = {
      id: 'ai-1',
      role: 'ai',
      content: 'Fuzzy sets intro',
      canTestKnowledge: true,
    };
    let state: ChatMessage[] = [originalMessage];

    const handler = createHandleTestKnowledge({
      messages: state,
      setMessages: (update) => {
        state = typeof update === 'function' ? update(state) : update;
      },
      setIsThinking: () => {},
    });

    const pending = handler(0, 'fuzzy sets');
    await vi.advanceTimersByTimeAsync(1500);
    await pending;

    expect(originalMessage.canTestKnowledge).toBe(true);
    expect(state[0].canTestKnowledge).toBe(false);
    expect(state[1]?.quiz?.length).toBeGreaterThan(0);
  });

  it('produces properly escaped LaTeX commands in lesson plan and mock chat responses', async () => {
    vi.useFakeTimers();

    const lessonPending = generateLessonPlan('fuzzy sets', 'This textbook covers fuzzy sets thoroughly.');
    await vi.advanceTimersByTimeAsync(1500);
    const lesson = await lessonPending;

    expect(lesson.explanation).toContain('\\mu_A(x)');
    expect(lesson.explanation).toContain('\\cap');
    expect(lesson.explanation).toContain('\\min');
    expect(lesson.latexFormula).toBe('\\mu_{A \\cap B}(x) = \\min(\\mu_A(x), \\mu_B(x))');

    const chatPending = generateChatResponse(
      [{ id: 'u1', role: 'user', content: 'Explain fuzzy sets' }],
      [{ text: 'Fuzzy set theory overview', source: 'Page 1' }]
    );
    await vi.advanceTimersByTimeAsync(1500);
    const chat = await chatPending;

    expect(chat.content).toContain('\\mu_A(x)');
    expect(chat.content).toContain('\\cap');
    expect(chat.content).toContain('\\min');
  });
});
