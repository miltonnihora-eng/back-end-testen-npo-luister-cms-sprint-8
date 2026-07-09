import { expect, test } from '@playwright/test';
import {
  deriveFeaturedOnlineStatus,
  type FeaturedItem,
  type FeaturedOnlineStatus,
} from './featured-item';

function makeFeaturedItem(overrides: Partial<FeaturedItem> = {}): FeaturedItem {
  return {
    id: 'featured-1',
    title: 'Uitgelicht item',
    podcast: {
      id: 'podcast-1',
      title: 'Voorbeeld podcast',
    },
    state: 'published',
    publicationBegin: '2026-07-08T10:00:00.000Z',
    publicationEnd: '2026-07-08T12:00:00.000Z',
    audit: {
      createdAt: '2026-07-08T09:00:00.000Z',
      createdBy: 'system',
      updatedAt: '2026-07-08T09:30:00.000Z',
      updatedBy: 'editor',
      modificationDateTime: '2026-07-08T09:30:00.000Z',
    },
    ...overrides,
  };
}

function expectStatus(item: FeaturedItem, now: string, expected: FeaturedOnlineStatus) {
  expect(deriveFeaturedOnlineStatus(item, new Date(now))).toBe(expected);
}

test.describe('Frontend | Uitgelicht: Foundation & shared data shapes', () => {
  test('shared featured item shape is available', () => {
    const item: FeaturedItem = makeFeaturedItem();

    expect(item.title).toBe('Uitgelicht item');
    expect(item.podcast.id).toBe('podcast-1');
    expect(item.state).toBe('published');
    expect(item.publicationBegin).toBeTruthy();
    expect(item.publicationEnd).toBeTruthy();
    expect(item.audit.updatedBy).toBe('editor');
  });

  test('published item is live when now is within publication window', () => {
    expectStatus(makeFeaturedItem(), '2026-07-08T11:00:00.000Z', 'live');
  });

  test('published item is scheduled when publication window starts in the future', () => {
    expectStatus(makeFeaturedItem(), '2026-07-08T09:00:00.000Z', 'scheduled');
  });

  test('published item is expired when publication window has ended', () => {
    expectStatus(makeFeaturedItem(), '2026-07-08T13:00:00.000Z', 'expired');
  });

  test('depublished item is always offline', () => {
    const item = makeFeaturedItem({
      state: 'depublished',
      publicationBegin: '2026-07-08T13:00:00.000Z',
      publicationEnd: '2026-07-08T14:00:00.000Z',
    });

    expectStatus(item, '2026-07-08T11:00:00.000Z', 'offline');
  });

  test('published item without explicit publication window is treated as live', () => {
    const item = makeFeaturedItem({
      publicationBegin: null,
      publicationEnd: null,
    });

    expectStatus(item, '2026-07-08T11:00:00.000Z', 'live');
  });
});