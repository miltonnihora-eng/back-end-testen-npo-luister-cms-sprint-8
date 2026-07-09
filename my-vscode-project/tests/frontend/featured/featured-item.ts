export type FeaturedState = 'published' | 'depublished';

export type FeaturedOnlineStatus = 'live' | 'scheduled' | 'expired' | 'offline';

export type FeaturedPodcastRef = {
  id: string;
  title?: string | null;
};

export type FeaturedAuditInfo = {
  createdAt?: string | null;
  createdBy?: string | null;
  updatedAt?: string | null;
  updatedBy?: string | null;
  modificationDateTime?: string | null;
};

export type FeaturedItem = {
  id: string;
  title: string;
  podcast: FeaturedPodcastRef;
  state: FeaturedState;
  publicationBegin: string | null;
  publicationEnd: string | null;
  audit: FeaturedAuditInfo;
};

function parseDate(value: string | null | undefined): number | null {
  if (!value) {
    return null;
  }

  const timestamp = Date.parse(value);
  return Number.isNaN(timestamp) ? null : timestamp;
}

export function deriveFeaturedOnlineStatus(
  item: Pick<FeaturedItem, 'state' | 'publicationBegin' | 'publicationEnd'>,
  now: Date = new Date()
): FeaturedOnlineStatus {
  if (item.state === 'depublished') {
    return 'offline';
  }

  const nowTime = now.getTime();
  const publicationBegin = parseDate(item.publicationBegin);
  const publicationEnd = parseDate(item.publicationEnd);

  if (publicationBegin !== null && publicationBegin > nowTime) {
    return 'scheduled';
  }

  if (publicationEnd !== null && publicationEnd < nowTime) {
    return 'expired';
  }

  return 'live';
}