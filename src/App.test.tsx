import { render, screen, fireEvent } from '@testing-library/react';
import App from './App';

test('shows the four tabs and switches to Closet', () => {
  render(<App />);
  for (const t of ['Today', 'Closet', 'History', 'Settings']) {
    expect(screen.getByRole('tab', { name: t })).toBeTruthy();
  }
  fireEvent.click(screen.getByRole('tab', { name: 'Closet' }));
  expect(screen.getByRole('heading', { level: 1, name: 'Closet' })).toBeTruthy();
});
