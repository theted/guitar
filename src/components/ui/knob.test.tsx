import { fireEvent, render, screen } from '@testing-library/react';
import { Knob, knobPosition, knobValue } from './knob';

describe('knob dial', () => {
  it('goes from one end to the other, on steps', () => {
    expect(knobPosition(0, 0, 100, false)).toBe(0);
    expect(knobPosition(100, 0, 100, false)).toBe(1);
    expect(knobValue(0.504, 0, 100, 1, false)).toBe(50);
    expect(knobValue(7, 0, 100, 1, false)).toBe(100);
  });

  it('gives practice tempos most of the travel when logarithmic', () => {
    // On a straight dial 300 bpm would sit a fifth of the way round
    expect(knobPosition(300, 30, 1300, false)).toBeLessThan(0.25);
    expect(knobPosition(300, 30, 1300, true)).toBeGreaterThan(0.55);
    for (const bpm of [30, 60, 110, 300, 700, 1300]) {
      expect(knobValue(knobPosition(bpm, 30, 1300, true), 30, 1300, 5, true)).toBe(bpm);
    }
  });
});

describe('Knob', () => {
  const setup = (value = 50) => {
    const onChange = vi.fn();
    const view = render(<Knob aria-label="Volume" min={0} max={100} value={value} onChange={onChange} />);
    return { onChange, dial: view.container.querySelector('.knob')!, input: screen.getByRole('slider', { name: 'Volume' }) };
  };

  it('is a slider to the keyboard and screen readers', () => {
    const { input, onChange } = setup();
    expect(input).toHaveValue('50');
    fireEvent.change(input, { target: { value: '55' } });
    expect(onChange).toHaveBeenCalledWith(55);
  });

  it('turns up when dragged up or right, and stops at the end', () => {
    const { dial, onChange } = setup();
    fireEvent.pointerDown(dial, { button: 0, clientX: 0, clientY: 0 });
    fireEvent.pointerMove(dial, { clientX: 0, clientY: -22 });
    expect(onChange).toHaveBeenLastCalledWith(60);
    fireEvent.pointerMove(dial, { clientX: 22, clientY: 0 });
    expect(onChange).toHaveBeenLastCalledWith(60);
    fireEvent.pointerMove(dial, { clientX: 0, clientY: 900 });
    expect(onChange).toHaveBeenLastCalledWith(0);
    fireEvent.pointerUp(dial);
    onChange.mockClear();
    fireEvent.pointerMove(dial, { clientX: 0, clientY: 0 });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('nudges a step at a time with the wheel', () => {
    const { dial, onChange } = setup();
    fireEvent.wheel(dial, { deltaY: -100 });
    expect(onChange).toHaveBeenLastCalledWith(51);
    fireEvent.wheel(dial, { deltaY: 100 });
    expect(onChange).toHaveBeenLastCalledWith(49);
  });
});
