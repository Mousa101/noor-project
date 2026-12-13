import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { configure, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { api } from '../../../api/client';
import { ThemeProvider } from '../../../app/theme/ThemeProvider';
import '../../../shared/i18n/i18n';
import { ReportScreen } from '../ReportScreen';
import { reportLink } from '../reports';

// The first render loads the whole Quran file, which can take over a second on a busy machine.
configure({ asyncUtilTimeout: 5000 });

const mockGoBack = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: jest.fn(), goBack: mockGoBack }),
  useRoute: () => ({ params: { shortId: 'a1', positionSec: 24.7 } }),
}));

const SHORT = {
  id: 'a1',
  title: 'test',
  description: null,
  fromVerseId: 193,
  toVerseId: 193,
  reciterName: null,
  riwayah: null,
  topicCode: null,
  durationMs: 45_000,
  width: 540,
  height: 960,
  publishedAt: '2026-12-11T00:00:00Z',
  viewCount: 1,
  posterUrl: null,
  creator: null,
  isTestData: true,
};
jest.spyOn(api, 'GET').mockImplementation((() => Promise.resolve({ data: SHORT, response: {} })) as never);
const postSpy = jest.spyOn(api, 'POST');

const open = async () => {
  await render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } } })}>
      <ThemeProvider>
        <ReportScreen />
      </ThemeProvider>
    </QueryClientProvider>,
  );
  await waitFor(() => expect(screen.getByTestId('report-submit')).toBeTruthy());
};

beforeEach(() => {
  jest.clearAllMocks();
  postSpy.mockImplementation((() => Promise.resolve({ data: { id: 'r1' }, response: {} })) as never);
});

describe('report a short (22)', () => {
  it('accepts web addresses only', () => {
    expect(reportLink('  ')).toBeNull();
    expect(reportLink('qurancomplex.gov.sa/page')).toBe('https://qurancomplex.gov.sa/page');
    expect(reportLink('http://example.org')).toBe('http://example.org');
    expect(reportLink('ftp://example.org')).toBeUndefined();
    expect(reportLink('not a link')).toBeUndefined();
  });

  it('sends the reason, the details, the link and where the short was, then goes back', async () => {
    await open();
    expect(screen.getByTestId('report-time')).toHaveTextContent('٠:٢٤');
    expect(screen.getByTestId('reason-quran_text_error').props.accessibilityState.checked).toBe(true);
    await fireEvent.press(screen.getByTestId('reason-inappropriate'));
    await fireEvent.changeText(screen.getByTestId('report-details'), ' music ');
    expect(screen.getByTestId('report-counter')).toHaveTextContent('٧ / ٤٠٠');
    await fireEvent.changeText(screen.getByTestId('report-link'), 'example.org/a');
    await fireEvent.press(screen.getByTestId('report-submit'));
    await waitFor(() => expect(screen.getByTestId('report-done')).toBeTruthy());
    expect(postSpy).toHaveBeenCalledWith('/api/v1/reports', {
      body: { targetType: 'short', targetId: 'a1', reason: 'inappropriate', details: 'music', linkUrl: 'https://example.org/a', positionSec: 24 },
    });
    await waitFor(() => expect(mockGoBack).toHaveBeenCalledTimes(1));
  });

  it('refuses a bad link before sending', async () => {
    await open();
    await fireEvent.changeText(screen.getByTestId('report-link'), 'not a link');
    await fireEvent.press(screen.getByTestId('report-submit'));
    expect(screen.getByTestId('report-problem')).toBeTruthy();
    expect(postSpy).not.toHaveBeenCalled();
  });

  it('keeps what was written when sending fails', async () => {
    postSpy.mockImplementation((() => Promise.reject(new Error('offline'))) as never);
    await open();
    await fireEvent.changeText(screen.getByTestId('report-details'), 'kept');
    await fireEvent.press(screen.getByTestId('report-submit'));
    await waitFor(() => expect(screen.getByTestId('report-problem')).toBeTruthy());
    expect(screen.getByTestId('report-details').props.value).toBe('kept');
    expect(mockGoBack).not.toHaveBeenCalled();
  });
});
