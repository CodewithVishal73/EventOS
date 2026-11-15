import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import Button from '../../ui/Button';

describe('Button component DOM hygiene', () => {
  it('does not leak fullWidth prop to the DOM button element', () => {
    const { container } = render(<Button fullWidth>Submit</Button>);
    const button = container.querySelector('button');
    expect(button).toBeDefined();
    // Non-standard fullWidth prop should not leak as an attribute to HTML button DOM element
    expect(button.getAttribute('fullWidth')).toBeNull();
    expect(button.getAttribute('fullwidth')).toBeNull();
  });

  it('applies full width styling class when fullWidth or full prop is passed', () => {
    const { container: c1 } = render(<Button full>Full Button</Button>);
    const btn1 = c1.querySelector('button');
    expect(btn1.className).toContain('full');

    const { container: c2 } = render(<Button fullWidth>FullWidth Button</Button>);
    const btn2 = c2.querySelector('button');
    expect(btn2.className).toContain('full');
  });
});
