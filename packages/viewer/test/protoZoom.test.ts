import { afterEach, describe, expect, it } from 'vitest';

import {
  fitZoom,
  getProtoZoom,
  PROTO_ZOOM,
  resetProtoZoom,
  setProtoZoom,
  STEP_IN,
  STEP_OUT,
  stepZoom,
} from '../src/app/protoZoom';

describe('stepZoom', () => {
  it('steps by a quarter in and a fifth out, like the board', () => {
    expect(stepZoom(0.5, STEP_IN)).toBeCloseTo(0.625);
    expect(stepZoom(2, STEP_OUT)).toBeCloseTo(1.6);
  });

  it('lands on 100% when a step would pass it, in both directions', () => {
    expect(stepZoom(0.9, STEP_IN)).toBe(1);
    expect(stepZoom(1.1, STEP_OUT)).toBe(1);
    // and goes on from there
    expect(stepZoom(1, STEP_IN)).toBe(1.25);
    expect(stepZoom(1, STEP_OUT)).toBe(0.8);
  });

  it('never leaves its range', () => {
    expect(stepZoom(PROTO_ZOOM.max, STEP_IN)).toBe(PROTO_ZOOM.max);
    expect(stepZoom(PROTO_ZOOM.min, STEP_OUT)).toBe(PROTO_ZOOM.min);
    expect(stepZoom(3.9, 1.25)).toBe(PROTO_ZOOM.max);
  });
});

describe('fitZoom', () => {
  it('shows a screen as it was designed when there is room, never larger', () => {
    expect(fitZoom(2000, 1440, 'page')).toBe(1);
    expect(fitZoom(800, 390, 'device')).toBe(1);
  });

  it('scales a wider screen down to the room', () => {
    expect(fitZoom(720, 1440, 'page')).toBe(0.5);
  });

  it('keeps room for the bezel of a phone', () => {
    expect(fitZoom(430, 390, 'device')).toBe(1);
    expect(fitZoom(215, 390, 'device')).toBeCloseTo(0.5, 5);
  });

  it('stops at 40%: below it the stage scrolls instead', () => {
    expect(fitZoom(100, 1440, 'page')).toBe(0.4);
  });
});

describe('the level kept between screens', () => {
  afterEach(resetProtoZoom);

  it('starts at Fit, keeps what was set, and is Fit again after a reset', () => {
    expect(getProtoZoom()).toBeNull();
    setProtoZoom(1.5);
    expect(getProtoZoom()).toBe(1.5);
    resetProtoZoom();
    expect(getProtoZoom()).toBeNull();
  });

  it('keeps a level inside the range', () => {
    setProtoZoom(40);
    expect(getProtoZoom()).toBe(PROTO_ZOOM.max);
    setProtoZoom(0.01);
    expect(getProtoZoom()).toBe(PROTO_ZOOM.min);
  });
});
