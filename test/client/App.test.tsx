// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App, parseRoute } from '../../src/client/App.js';
import '../support/dom.js';

describe('routing', () => {
  it('parses round views from the hash', () => {
    expect(parseRoute('#/rounds/abc-1/apply')).toEqual({ roundId: 'abc-1', view: 'apply' });
    expect(parseRoute('#/rounds/abc-1/officer')).toEqual({ roundId: 'abc-1', view: 'officer' });
    expect(parseRoute('#/rounds//results')).toBeNull();
    expect(parseRoute('#/rounds/a b/results')).toBeNull();
    expect(parseRoute('')).toBeNull();
  });

  it('shows a hint when no round is selected', () => {
    window.location.hash = '';
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Allotment plot allocation' })).toBeInTheDocument();
    expect(screen.getByText(/round id/)).toBeInTheDocument();
  });
});
