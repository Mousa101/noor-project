import { api } from '../../api/client';
import { apiFailure } from './shortsApi';

/** The designed reasons of screen 22, in order, with the API's codes. The first is reviewed before all others. */
export const REPORT_REASONS = [
  { code: 'quran_text_error', key: 'Quran', urgent: true },
  { code: 'tafsir_or_attribution_error', key: 'Tafsir', urgent: false },
  { code: 'copyright_or_misattributed_recitation', key: 'Rights', urgent: false },
  { code: 'inappropriate', key: 'Inappropriate', urgent: false },
  { code: 'other', key: 'Other', urgent: false },
] as const;

export type ReportReason = (typeof REPORT_REASONS)[number]['code'];

export const DETAILS_LIMIT = 400;
export const LINK_LIMIT = 500;

/**
 * The link as the API accepts it: null when empty, "https://" added when only an address was typed, and undefined
 * when it is not a web address.
 */
export function reportLink(text: string): string | null | undefined {
  const typed = text.trim();
  if (!typed) {
    return null;
  }
  const link = /^https?:\/\//i.test(typed) ? typed : `https://${typed}`;
  return /^https?:\/\/[^\s/.]+(\.[^\s/.]+)+(\/\S*)?$/i.test(link) && link.length <= LINK_LIMIT ? link : undefined;
}

export interface ReportInput {
  shortId: string;
  reason: ReportReason;
  details: string;
  link: string | null;
  positionSec: number | null;
}

/** Sends a report (registered users). Sending again for the same short replaces the earlier one. */
export async function sendReport(input: ReportInput): Promise<void> {
  const { data, error } = await api.POST('/api/v1/reports', {
    body: {
      targetType: 'short',
      targetId: input.shortId,
      reason: input.reason,
      details: input.details.trim() || null,
      linkUrl: input.link,
      positionSec: input.positionSec,
    },
  });
  if (!data) {
    throw apiFailure(error, 'moderation.report_failed');
  }
}
