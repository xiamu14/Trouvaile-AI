export interface TimelineEvent {
  id: string;
  content: string;
  occurredAt: string;
  localDate: string;
  localTime: string | null;
  timezone: string;
  groupLabel: string | null;
  moodLabel: string | null;
  source: string;
  createdAt: string;
  updatedAt: string;
}
