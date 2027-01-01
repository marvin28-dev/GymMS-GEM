import { describe, expect, it } from 'vitest';
import { noticeText } from '../../gem-frontend/src/i18n/noticeText.js';

describe('notification language', () => {
  it('renders personal tasks in French with their original names and due dates', () => {
    const task = { title: 'New Task Assigned', body: '"Open Studio A" has been assigned to you, due 03 Jan.' };
    expect(noticeText(task, 'fr')).toEqual({
      title: 'Nouvelle tâche',
      body: 'La tâche « Open Studio A » vous a été attribuée, à terminer le 03 janv.',
    });
    expect(noticeText(task, 'en')).toBe(task);
  });

  it('preserves payment details and leaves authored announcements untouched', () => {
    const payment = { title: 'Payment Received', body: '5 000 XAF received from Awa Card.' };
    expect(noticeText(payment, 'fr')).toEqual({ title: 'Paiement reçu', body: '5 000 XAF reçus de Awa Card.' });
    const announcement = { ...payment, audience: 'all' };
    expect(noticeText(announcement, 'fr')).toBe(announcement);
  });
});
