import { TOUCH_KEY } from '../config';

/** The on-screen touch buttons: AUTO (shown once a finger touches the screen), or forced ON / OFF. Same key the T key uses in play. */
export type TouchPref = 'auto' | 'on' | 'off';

export function getTouchPref(): TouchPref {
  try {
    const v = localStorage.getItem(TOUCH_KEY);
    return v === '1' ? 'on' : v === '0' ? 'off' : 'auto';
  } catch {
    return 'auto';
  }
}

/** Step AUTO -> ON -> OFF -> AUTO and remember it. */
export function cycleTouchPref(): TouchPref {
  const next: TouchPref = { auto: 'on', on: 'off', off: 'auto' }[getTouchPref()] as TouchPref;
  try {
    if (next === 'auto') localStorage.removeItem(TOUCH_KEY);
    else localStorage.setItem(TOUCH_KEY, next === 'on' ? '1' : '0');
  } catch {
    /* storage unavailable: the choice lasts for nothing, the buttons stay on AUTO */
  }
  return next;
}
